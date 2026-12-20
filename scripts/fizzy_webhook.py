#!/usr/bin/env python3
"""Receive Fizzy webhooks and carry card status and comments back to GitHub issues. Stdlib only.

The other direction to scripts/fizzy_sync.py: that script makes a card per issue, and this one
turns card events into issue changes. Run it locally with `just fizzy-webhook` and expose it with
`just fizzy-tunnel`. Starting it is the owner's call (see .agents/behaviors/human-only-gates):
while it runs, it comments on public issues and creates labels.

Configuration (from .env.local; values are never printed or logged):
  FIZZY_WEBHOOK_SECRET  signing secret from the webhook's page on the board
  FIZZY_ACCOUNT         account id, used only to strip it out of mirrored comments
  FIZZY_BOARD           board id; deliveries for any other board are ignored
  HM_WEBHOOK_PORT       local port, default 8787 (binds 127.0.0.1 only)

What a delivery does (action strings from basecamp/fizzy app/models/webhook.rb):
  card_closed                               close the issue as completed
  card_reopened                             reopen the issue
  card_triaged                              label fizzy:<column>, dropping other fizzy:* labels
  card_postponed, card_auto_postponed       label fizzy:not-now
  card_sent_back_to_triage                  label fizzy:maybe
  comment_created                           comment on the issue (plain text, sanitized)
  card_published, card_board_changed,
  card_assigned, card_unassigned            logged, nothing written (names stay off GitHub)

Delivery facts (basecamp/fizzy app/models/webhook/delivery.rb, read 2026-12-19):
  - POST, JSON body. X-Webhook-Signature is the lowercase hex HMAC-SHA256 of the raw body.
  - X-Webhook-Timestamp is ISO 8601 UTC and is NOT signed, so a stale delivery is refused here.
  - One attempt, 7 s timeout, no retries. We answer 202 at once and apply changes on a worker
    thread. Each event id is recorded so a duplicate delivery is never applied twice.
  - Comment events carry no card number, only the card URL, so the number is parsed from it.
  - The webhook URL cannot be edited in Fizzy. A new tunnel URL means a new webhook.

Public repo: a mirrored comment keeps only the comment's plain text. Fizzy URLs, the account id
and email addresses are removed, and the author's name is not included. The local event log
(.fizzy-webhook.jsonl, gitignored) records only ids, actions, numbers and outcomes.
"""

from __future__ import annotations

import argparse
import hashlib
import hmac
import json
import os
import queue
import re
import subprocess
import sys
import threading
from datetime import datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MAP_PATH = ROOT / ".fizzy-map.json"
LOG_PATH = ROOT / ".fizzy-webhook.jsonl"
MAX_BODY = 1_000_000
MAX_SKEW = timedelta(minutes=5)
MAX_COMMENT = 4000
LABEL_PREFIX = "fizzy:"

CARD_URL_RE = re.compile(r"/cards/(\d+)(?:[/?#]|$)")
TITLE_RE = re.compile(r"^#(\d+)\b")
FIZZY_URL_RE = re.compile(r"https?://(?:[\w-]+\.)*fizzy\.do\S*", re.IGNORECASE)
EMAIL_RE = re.compile(r"[\w.+-]+@[\w-]+(?:\.[\w-]+)+")


# --- verification ------------------------------------------------------------------


def signature_ok(secret: str, body: bytes, signature: str | None) -> bool:
    if not secret or not signature:
        return False
    expected = hmac.new(secret.encode(), body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, signature.strip().lower())


def timestamp_ok(value: str | None, now: datetime) -> bool:
    if not value:
        return False
    try:
        stamp = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError:
        return False
    if stamp.tzinfo is None:
        stamp = stamp.replace(tzinfo=timezone.utc)
    return abs(now - stamp) <= MAX_SKEW


# --- mapping a card to an issue ----------------------------------------------------


def issue_for_card(event: dict, card_to_issue: dict[int, int]) -> int | None:
    """The issue a card mirrors: by .fizzy-map.json, then by the '#N ' title prefix."""
    card = event.get("eventable") or {}
    number = card.get("number") if event.get("action") != "comment_created" else None
    if number is None:
        url = (card.get("card") or {}).get("url") or ""
        match = CARD_URL_RE.search(url)
        number = int(match.group(1)) if match else None
    if isinstance(number, int) and number in card_to_issue:
        return card_to_issue[number]
    title = card.get("title") or ""
    match = TITLE_RE.match(title)
    return int(match.group(1)) if match else None


def load_card_map(path: Path = MAP_PATH) -> dict[int, int]:
    if not path.exists():
        return {}
    raw = json.loads(path.read_text(encoding="utf-8"))
    return {int(v["card_number"]): int(k) for k, v in raw.items()}


def board_matches(event: dict, board: str) -> bool:
    url = (event.get("board") or {}).get("url") or ""
    return bool(board) and (url.rstrip("/").endswith(f"/boards/{board}") or (event.get("board") or {}).get("id") == board)


# --- planning: event -> gh calls -----------------------------------------------------


def slug(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-") or "column"


def sanitize_comment(text: str, account: str) -> str:
    text = FIZZY_URL_RE.sub("[Fizzy link removed]", text)
    text = EMAIL_RE.sub("[email removed]", text)
    if account:
        text = re.sub(re.escape(account), "[id removed]", text)
    text = text.strip()
    if len(text) > MAX_COMMENT:
        text = text[:MAX_COMMENT].rstrip() + " …"
    return text


def plan(event: dict, issue: int, account: str) -> list[list[str]]:
    """The gh calls for one event. Label calls are resolved later against current labels."""
    action = event.get("action")
    n = str(issue)
    if action == "card_closed":
        return [["issue", "close", n, "--reason", "completed"]]
    if action == "card_reopened":
        return [["issue", "reopen", n]]
    if action == "card_triaged":
        column = ((event.get("eventable") or {}).get("column") or {}).get("name") or "triaged"
        return [["label", LABEL_PREFIX + slug(column)]]
    if action in ("card_postponed", "card_auto_postponed"):
        return [["label", LABEL_PREFIX + "not-now"]]
    if action == "card_sent_back_to_triage":
        return [["label", LABEL_PREFIX + "maybe"]]
    if action == "comment_created":
        body = ((event.get("eventable") or {}).get("body") or {}).get("plain_text") or ""
        text = sanitize_comment(body, account)
        if not text:
            return []
        quoted = "\n".join("> " + line if line else ">" for line in text.splitlines())
        return [["issue", "comment", n, "--body", f"From the Fizzy board:\n\n{quoted}"]]
    return []


# --- applying ----------------------------------------------------------------------


def run_gh(args: list[str]) -> str:
    proc = subprocess.run(["gh", *args], check=False, capture_output=True, text=True, cwd=ROOT)
    if proc.returncode != 0:
        raise RuntimeError(f"gh {' '.join(args[:2])} failed: {proc.stderr.strip()[:300]}")
    return proc.stdout


def expand_label(issue: int, label: str, gh=run_gh) -> list[list[str]]:
    """Set one fizzy:* label: create it if needed, add it, drop the other fizzy:* labels."""
    current = json.loads(gh(["issue", "view", str(issue), "--json", "labels"]))["labels"]
    names = [item["name"] for item in current]
    stale = [name for name in names if name.startswith(LABEL_PREFIX) and name != label]
    calls = [["label", "create", label, "--force", "--color", "c5def5",
              "--description", "Column of the issue's card on the Fizzy board"]]
    edit = ["issue", "edit", str(issue)]
    if label not in names:
        edit += ["--add-label", label]
    if stale:
        edit += ["--remove-label", ",".join(stale)]
    if len(edit) > 3:
        calls.append(edit)
    return calls


class Receiver:
    """Holds settings, the seen-id set and the worker queue. Shared by every request."""

    def __init__(self, secret: str, account: str, board: str, *, dry_run: bool = False,
                 gh=run_gh, log_path: Path = LOG_PATH, map_path: Path = MAP_PATH,
                 now=lambda: datetime.now(timezone.utc), echo: bool = True) -> None:
        self.secret, self.account, self.board, self.echo = secret, account, board, echo
        self.dry_run, self.gh, self.log_path, self.map_path, self.now = dry_run, gh, log_path, map_path, now
        self.seen: set[str] = self._load_seen()
        self.lock = threading.Lock()
        self.jobs: queue.Queue = queue.Queue()

    def _load_seen(self) -> set[str]:
        if not self.log_path.exists():
            return set()
        seen = set()
        for line in self.log_path.read_text(encoding="utf-8").splitlines():
            try:
                record = json.loads(line)
            except ValueError:
                continue
            if record.get("outcome") == "applied":
                seen.add(record.get("id", ""))
        return seen

    def log(self, **record) -> None:
        record = {"at": self.now().isoformat(timespec="seconds"), **record}
        with self.lock, self.log_path.open("a", encoding="utf-8") as handle:
            handle.write(json.dumps(record, sort_keys=True) + "\n")
        if self.echo:
            print(json.dumps(record, sort_keys=True), flush=True)

    def accept(self, body: bytes, signature: str | None, timestamp: str | None) -> tuple[int, str]:
        """Check one delivery. Valid ones are queued; the status code is the answer to Fizzy."""
        if not signature_ok(self.secret, body, signature):
            return 401, "bad signature"
        if not timestamp_ok(timestamp, self.now()):
            return 400, "stale or missing timestamp"
        try:
            event = json.loads(body)
        except ValueError:
            return 400, "not json"
        if not isinstance(event, dict) or not event.get("id") or not event.get("action"):
            return 400, "not a fizzy event"
        with self.lock:
            if event["id"] in self.seen:
                return 200, "duplicate"
            self.seen.add(event["id"])
        self.jobs.put(event)
        return 202, "queued"

    def handle(self, event: dict) -> None:
        base = {"id": event.get("id"), "action": event.get("action")}
        if not board_matches(event, self.board):
            self.log(**base, outcome="ignored", reason="other board")
            return
        issue = issue_for_card(event, load_card_map(self.map_path))
        if issue is None:
            self.log(**base, outcome="ignored", reason="no issue for card")
            return
        calls = []
        for call in plan(event, issue, self.account):
            calls += expand_label(issue, call[1], self.gh) if call[0] == "label" else [call]
        if not calls:
            self.log(**base, issue=issue, outcome="ignored", reason="no change for this action")
            return
        if self.dry_run:
            self.log(**base, issue=issue, outcome="dry-run", calls=[c[:3] for c in calls])
            return
        try:
            for call in calls:
                self.gh(call)
        except RuntimeError as error:
            with self.lock:
                self.seen.discard(event.get("id"))
            self.log(**base, issue=issue, outcome="failed", error=str(error))
            return
        self.log(**base, issue=issue, outcome="applied", calls=[c[:3] for c in calls])

    def work(self) -> None:
        while True:
            event = self.jobs.get()
            try:
                self.handle(event)
            except Exception as error:  # keep the worker alive; the log says what broke
                self.log(id=event.get("id"), action=event.get("action"), outcome="failed", error=repr(error)[:300])
            finally:
                self.jobs.task_done()


def make_handler(receiver: Receiver):
    class Handler(BaseHTTPRequestHandler):
        def do_POST(self) -> None:  # noqa: N802 (http.server naming)
            if self.path.split("?")[0] != "/fizzy":
                return self.reply(404, "not found")
            length = int(self.headers.get("Content-Length") or 0)
            if length <= 0 or length > MAX_BODY:
                return self.reply(413 if length > MAX_BODY else 400, "bad length")
            body = self.rfile.read(length)
            status, message = receiver.accept(
                body, self.headers.get("X-Webhook-Signature"), self.headers.get("X-Webhook-Timestamp")
            )
            self.reply(status, message)

        def do_GET(self) -> None:  # noqa: N802
            self.reply(200 if self.path == "/health" else 404, "ok" if self.path == "/health" else "not found")

        def reply(self, status: int, message: str) -> None:
            data = message.encode()
            self.send_response(status)
            self.send_header("Content-Type", "text/plain; charset=utf-8")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)

        def log_message(self, fmt: str, *args) -> None:  # request lines only, never headers
            if receiver.echo:
                sys.stderr.write(fmt % args + "\n")

    return Handler


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--dry-run", action="store_true", help="verify and log, write nothing to GitHub")
    args = parser.parse_args(argv)
    secret = os.environ.get("FIZZY_WEBHOOK_SECRET", "")
    board = os.environ.get("FIZZY_BOARD", "").strip().strip("/")
    if not secret or not board:
        print("error: set FIZZY_WEBHOOK_SECRET and FIZZY_BOARD in .env.local (see .env.example)", file=sys.stderr)
        return 1
    port = int(os.environ.get("HM_WEBHOOK_PORT") or 8787)
    receiver = Receiver(secret, os.environ.get("FIZZY_ACCOUNT", "").strip().strip("/"), board, dry_run=args.dry_run)
    threading.Thread(target=receiver.work, daemon=True).start()
    server = ThreadingHTTPServer(("127.0.0.1", port), make_handler(receiver))
    mode = "dry run: nothing is written to GitHub" if args.dry_run else "live: writes to GitHub issues"
    print(f"fizzy webhook receiver on http://127.0.0.1:{port}/fizzy ({mode})", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
