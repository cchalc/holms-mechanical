#!/usr/bin/env python3
"""Mirror GitHub issues onto a Fizzy board: one card per issue. Standard library only.

Configuration comes from the environment (.env.local, loaded by direnv and just). Values
are never printed:
  FIZZY_API_TOKEN  personal access token, sent as a Bearer token
  FIZZY_ACCOUNT    account id: the first path segment of the board URL
  FIZZY_BOARD      board id: the segment after /boards/ in the board URL

Commands:
  check       GET /my/identity and the board. Read-only.
  push N      create a card for GitHub issue N, then comment the card URL on the issue
  sync        push every open issue that has no entry in .fizzy-map.json

--no-comment (push, sync) skips that GitHub comment. The justfile always passes it: this script
never writes to GitHub, because card URLs carry the Fizzy account id. Card status and comments
come back through scripts/fizzy_webhook.py instead, with ids and URLs stripped.

--dry-run (push, sync) prints the plan, writes nothing, and needs no token.

Fizzy API facts used (basecamp/fizzy docs/api/sections, read 2026-12-02):
  - GET  https://app.fizzy.do/my/identity        accounts[].slug is "/<account>" (leading slash)
  - GET  https://app.fizzy.do/<acct>/boards/<board>
  - POST https://app.fizzy.do/<acct>/boards/<board>/cards    body {"card": {"title", "description"}}
    Answers 201 with a Location header. The docs say it points at the new card but give no
    example, so we parse /cards/<number> from it. UNVERIFIED against a live server: if the
    header changes shape, push stops and records nothing (see the error text).
  - description is rich text. The server sanitizes HTML and plain newlines collapse, so we
    send escaped <p> blocks.
  - a card with no column sits in triage. We don't place it in a column.
  - No idempotency key. .fizzy-map.json is the only duplicate guard, so it is written
    before the GitHub comment. If the comment fails, the card is still recorded.
Not handled: 429 rate limiting, attachments, deleting or closing cards.
gh runs as whichever account is active. Pin one per repo with GH_TOKEN in .envrc.local.
"""

from __future__ import annotations

import argparse
import html
import json
import os
import re
import subprocess
import sys
import urllib.error
import urllib.request
from pathlib import Path

BASE = "https://app.fizzy.do"
MAP_PATH = Path(__file__).resolve().parent.parent / ".fizzy-map.json"
EXCERPT_CHARS = 1500
ID_RE = re.compile(r"[A-Za-z0-9_-]+")


class Fail(Exception):
    """Expected failure. The message is printed without a traceback; exit 1."""


# --- configuration -----------------------------------------------------------------


def config(need_token: bool) -> tuple[str, str, str]:
    token = os.environ.get("FIZZY_API_TOKEN", "")
    account = os.environ.get("FIZZY_ACCOUNT", "").strip().strip("/")
    board = os.environ.get("FIZZY_BOARD", "").strip().strip("/")
    missing = [
        name for name, val in (("FIZZY_ACCOUNT", account), ("FIZZY_BOARD", board)) if not val
    ]
    if need_token and not token:
        missing.insert(0, "FIZZY_API_TOKEN")
    if missing:
        noun = "them" if len(missing) > 1 else "it"
        raise Fail(
            f"missing {', '.join(missing)}: set {noun} in .env.local (see .env.example)"
        )
    for name, val in (("FIZZY_ACCOUNT", account), ("FIZZY_BOARD", board)):
        if not ID_RE.fullmatch(val):
            raise Fail(f"{name} must be the bare id from the board URL, not the URL itself")
    return token, account, board


# --- HTTP --------------------------------------------------------------------------


def api(method: str, path: str, token: str, payload: dict | None = None):
    """Return (status, headers, json-or-None). Errors become Fail with the API's own text."""
    data = None
    headers = {"Authorization": f"Bearer {token}", "Accept": "application/json"}
    if payload is not None:
        data = json.dumps(payload).encode("utf-8")
        headers["Content-Type"] = "application/json"
    req = urllib.request.Request(BASE + path, data=data, method=method, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            raw = resp.read()
            return resp.status, resp.headers, (json.loads(raw) if raw else None)
    except urllib.error.HTTPError as err:
        detail = err.read(300).decode("utf-8", "replace").strip()
        raise Fail(f"Fizzy {method} {path} failed: HTTP {err.code} {detail}") from None
    except urllib.error.URLError as err:
        raise Fail(f"Fizzy {method} {path} unreachable: {err.reason}") from None


# --- GitHub (via gh, so the active gh account is used) -----------------------------


def gh(args: list[str]) -> str:
    try:
        proc = subprocess.run(["gh", *args], check=False, capture_output=True, text=True)
    except FileNotFoundError:
        raise Fail("gh is not on PATH") from None
    if proc.returncode != 0:
        raise Fail(f"gh {' '.join(args[:2])} failed: {proc.stderr.strip()}")
    return proc.stdout


def gh_issue(number: int) -> dict:
    return json.loads(gh(["issue", "view", str(number), "--json", "number,title,body,url"]))


def gh_open_numbers() -> list[int]:
    items = json.loads(
        gh(["issue", "list", "--state", "open", "--limit", "500", "--json", "number"])
    )
    return sorted(item["number"] for item in items)


# --- mapping and card content ------------------------------------------------------


def load_map() -> dict:
    if MAP_PATH.exists():
        return json.loads(MAP_PATH.read_text(encoding="utf-8"))
    return {}


def save_map(mapping: dict) -> None:
    tmp = MAP_PATH.with_name(MAP_PATH.name + ".tmp")
    tmp.write_text(json.dumps(mapping, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    tmp.replace(MAP_PATH)


def card_description(issue_url: str, body: str | None) -> str:
    text = (body or "").strip()
    truncated = len(text) > EXCERPT_CHARS
    text = text[:EXCERPT_CHARS]
    parts = [f'<p><a href="{html.escape(issue_url, quote=True)}">{html.escape(issue_url)}</a></p>']
    for para in re.split(r"\n\s*\n", text):
        if para.strip():
            lines = [html.escape(line) for line in para.strip("\n").split("\n")]
            parts.append("<p>" + "<br>".join(lines) + "</p>")
    if truncated:
        parts.append("<p><em>Excerpt truncated. Read the full issue on GitHub.</em></p>")
    return "".join(parts)


# --- commands ----------------------------------------------------------------------


def check(token: str, account: str, board: str) -> None:
    _, _, ident = api("GET", "/my/identity", token)
    slugs = {a.get("slug", "").strip("/") for a in (ident or {}).get("accounts", [])}
    if account not in slugs:
        raise Fail(f"the token cannot see account {account}; it sees {len(slugs)} account(s)")
    _, _, board_json = api("GET", f"/{account}/boards/{board}", token)
    name = (board_json or {}).get("name", "?")
    print(f"ok: token valid, account {account} visible, board {name!r} readable")


def push_one(
    number: int,
    mapping: dict,
    token: str,
    account: str,
    board: str,
    dry_run: bool,
    comment: bool,
) -> None:
    key = str(number)
    if key in mapping:
        print(f"#{number}: already mirrored as card {mapping[key]['card_number']}; skipped")
        return
    issue = gh_issue(number)
    title = f"#{number} {issue['title']}"
    if dry_run:
        tail = f", then a comment on #{number}" if comment else " (no GitHub comment)"
        print(f"dry-run: #{number} -> card {title!r} on the board{tail}")
        return
    description = card_description(issue["url"], issue.get("body"))
    _, headers, _ = api(
        "POST",
        f"/{account}/boards/{board}/cards",
        token,
        {"card": {"title": title, "description": description}},
    )
    location = headers.get("Location", "")
    match = re.search(r"/cards/(\d+)", location)
    if not match:
        raise Fail(
            f"card for #{number} was created, but the Location header {location!r} has no card "
            "number, so nothing was recorded. Check the board before re-running, or the card "
            "will be duplicated."
        )
    card_number = int(match.group(1))
    mapping[key] = {"card_number": card_number}
    save_map(mapping)
    if not comment:
        print(f"#{number}: card {card_number} created (no GitHub comment)")
        return
    card_url = f"{BASE}/{account}/cards/{card_number}"
    try:
        gh(["issue", "comment", str(number), "--body", f"Mirrored to Fizzy: {card_url}"])
    except Fail as err:
        print(
            f"warning: card {card_number} recorded, but the GitHub comment failed: {err}",
            file=sys.stderr,
        )
        return
    print(f"#{number}: card {card_number} created, comment added")


def sync(
    mapping: dict, token: str, account: str, board: str, dry_run: bool, comment: bool
) -> None:
    pending = [n for n in gh_open_numbers() if str(n) not in mapping]
    print(f"{len(pending)} open issue(s) without a card")
    for number in pending:
        push_one(number, mapping, token, account, board, dry_run, comment)


# --- CLI ---------------------------------------------------------------------------


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Mirror GitHub issues to a Fizzy board.")
    sub = parser.add_subparsers(dest="command", required=True)
    sub.add_parser("check", help="verify token, account and board (read-only)")
    push = sub.add_parser("push", help="create a card for one GitHub issue")
    push.add_argument("number", type=int, help="GitHub issue number")
    push.add_argument("--dry-run", action="store_true", help="print the plan; write nothing")
    push.add_argument(
        "--no-comment", action="store_true", help="do not comment the card URL on the issue"
    )
    sync_p = sub.add_parser("sync", help="create cards for open issues that have none")
    sync_p.add_argument("--dry-run", action="store_true", help="print the plan; write nothing")
    sync_p.add_argument(
        "--no-comment", action="store_true", help="do not comment the card URL on each issue"
    )
    args = parser.parse_args(argv)

    try:
        dry_run = getattr(args, "dry_run", False)
        comment = not getattr(args, "no_comment", False)
        token, account, board = config(need_token=not dry_run)
        if args.command == "check":
            check(token, account, board)
        elif args.command == "push":
            push_one(args.number, load_map(), token, account, board, dry_run, comment)
        else:
            sync(load_map(), token, account, board, dry_run, comment)
    except Fail as err:
        print(f"error: {err}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
