#!/usr/bin/env python3
"""Turn a client's choice sheet into Fizzy cards. Standard library only.

The sheet is the Project room's choose screen answer: one choice (proceed, not-now, discuss) and an
optional note per initiative. It comes in as the JSON export (src/domain/ChoiceSheet.ts, a
{version: 1, entries: {...}} object), a share link (the v1. code in the URL hash or query), or a bare
v1. code. Nothing is read from the network to parse it.

Configuration comes from the environment (.env.local, loaded by direnv and just). Values are never
printed:
  FIZZY_API_TOKEN  personal access token, sent as a Bearer token
  FIZZY_ACCOUNT    account id: the first path segment of the board URL
  FIZZY_BOARD      board id: the segment after /boards/ in the board URL

Usage:
  python3 scripts/choices_to_fizzy.py --dry-run SOURCE   print the plan; write nothing
  python3 scripts/choices_to_fizzy.py --yes SOURCE       write to the shared board (owner-approved)

Behaviour until the owner decides issue #64 (conservative defaults):
  proceed, discuss  create one card per initiative with no card; otherwise update its title and
                    description, set its tags to exactly one of choice-proceed / choice-discuss plus
                    project-room, and comment the note when it changed since the last sync
  not-now           with a card: rewrite its description to "Client choice: Not now", tag it
                    choice-not-now and comment "Client marked Not now" (once, when the tag is first
                    added); without a card: do nothing and say so
  no choice         nothing
Cards are never moved between columns, never closed, and GitHub is never written to.

The map .fizzy-choices.json holds only {"<initiative-id>": {"card_number": N, "note_sha": "..."}}:
no ids, URLs or account data. It is written after each successful create; if that write fails, the error names the card
to add by hand. --dry-run writes nothing, not even the map.

Fizzy API facts used (basecamp/fizzy docs/api/sections, read 2026-12-20):
  - POST /<acct>/boards/<board>/cards   body {"card": {"title", "description"}}; 201 + Location
  - PUT  /<acct>/cards/<n>              body {"card": {"title", "description"}}
  - GET  /<acct>/cards/<n>              "tags" is a list of titles
  - POST /<acct>/cards/<n>/taggings     body {"tag_title"}; TOGGLES the tag; 204
  - POST /<acct>/cards/<n>/comments     body {"comment": {"body"}}; 201
  - every POST takes an Idempotency-Key. A POST is resent (same key) after a 429, which the server
    refuses before acting; after a 5xx only while responses carry Idempotency-Key-Honored: ?1.
    Otherwise a POST whose answer was lost stops with "the write may have gone through".
Not handled: column placement, attachments, deleting cards.
"""

from __future__ import annotations

import argparse
import base64
import binascii
import hashlib
import html
import http.client
import json
import os
import re
import secrets
import sys
import time
import urllib.error
import urllib.request
import uuid
from pathlib import Path
from urllib.parse import parse_qsl, urlsplit

BASE = "https://app.fizzy.do"
ROOT = Path(__file__).resolve().parent.parent
MAP_PATH = ROOT / ".fizzy-choices.json"
CATALOGUE_PATH = ROOT / "src" / "project" / "initiatives.json"
MAX_INPUT_BYTES = 64 * 1024
NOTE_LIMIT = 500
ID_RE = re.compile(r"[A-Za-z0-9_-]+")
KEBAB_RE = re.compile(r"[a-z0-9]+(?:-[a-z0-9]+)*")  # the key rule of ChoiceSheet.ts
B64URL_RE = re.compile(r"[A-Za-z0-9_-]*")

CHOICES = ("proceed", "not-now", "discuss")
CHOICE_LABEL = {"proceed": "Proceed", "discuss": "Discuss", "not-now": "Not now"}
PROJECT_TAG = "project-room"
CHOICE_TAGS = {"proceed": "choice-proceed", "discuss": "choice-discuss", "not-now": "choice-not-now"}
CHOICE_TAG_SET = frozenset(CHOICE_TAGS.values())
NOT_NOW_HTML = "<p>Client marked Not now</p>"
REFUSAL = (
    "a real run writes to the shared Fizzy board, and board writes are owner-approved. "
    "Run the dry run first (just choices-dry <file>). The real run needs the owner's OK, and "
    "then passes --yes (just choices-sync <file>)."
)

RETRY_WAIT = 2.0
RETRY_WAIT_MAX = 30.0
DETAIL_CHARS = 200

_SECRETS: list[str] = []
# True once a response carried Idempotency-Key-Honored: ?1. Only then may a POST that got a 5xx be sent again.
_KEY_HONORED = [False]


class Fail(Exception):
    """Expected failure. The message is printed without a traceback; exit 1."""


class _Retry(Exception):
    """A 429 or 5xx answer: api() waits once and may send the same request again."""

    def __init__(self, message: str, wait: float, status: int) -> None:
        super().__init__(message)
        self.wait = wait
        self.status = status


class MaybeWritten(Fail):
    """A POST whose answer was lost. The write may have happened, so it is not sent again."""


# --- redaction ---------------------------------------------------------------------


def redact(text: str) -> str:
    """Hide URLs and the configured token, account and board ids from any message."""
    text = re.sub(r"https?://\S+", "<url>", text)
    for secret in sorted(_SECRETS, key=len, reverse=True):
        if secret:
            text = text.replace(secret, "<redacted>")
    return text


# --- configuration -----------------------------------------------------------------


def config() -> tuple[str, str, str]:
    token = os.environ.get("FIZZY_API_TOKEN", "").strip()
    account = os.environ.get("FIZZY_ACCOUNT", "").strip().strip("/")
    board = os.environ.get("FIZZY_BOARD", "").strip().strip("/")
    missing = [
        name
        for name, val in (("FIZZY_API_TOKEN", token), ("FIZZY_ACCOUNT", account), ("FIZZY_BOARD", board))
        if not val
    ]
    if missing:
        noun = "them" if len(missing) > 1 else "it"
        raise Fail(f"missing {', '.join(missing)}: set {noun} in .env.local (see .env.example)")
    for name, val in (("FIZZY_ACCOUNT", account), ("FIZZY_BOARD", board)):
        if not ID_RE.fullmatch(val):
            raise Fail(f"{name} must be the bare id from the board URL, not the URL itself")
    _SECRETS[:] = [token, account, board]
    return token, account, board


# --- HTTP --------------------------------------------------------------------------


def pause(seconds: float) -> None:
    time.sleep(seconds)


def new_key() -> str:
    """A UUIDv7 Idempotency-Key, minted once per logical create (see the Fizzy 'Retrying creates')."""
    millis = time.time_ns() // 1_000_000
    raw = bytearray(millis.to_bytes(6, "big") + secrets.token_bytes(10))
    raw[6] = (raw[6] & 0x0F) | 0x70
    raw[8] = (raw[8] & 0x3F) | 0x80
    return str(uuid.UUID(bytes=bytes(raw)))


def _send(method: str, path: str, token: str, payload: dict | None, key: str | None):
    data = None
    headers = {"Authorization": f"Bearer {token}", "Accept": "application/json"}
    if payload is not None:
        data = json.dumps(payload).encode("utf-8")
        headers["Content-Type"] = "application/json"
    if key:
        headers["Idempotency-Key"] = key
    try:
        req = urllib.request.Request(BASE + path, data=data, method=method, headers=headers)
        with urllib.request.urlopen(req, timeout=30) as resp:
            raw = resp.read()
            # Trust kept keys only while the server keeps saying so: a success without the header ends it.
            _KEY_HONORED[0] = resp.headers.get("Idempotency-Key-Honored") == "?1"
            try:
                body = json.loads(raw) if raw else None
            except ValueError:
                if method == "POST":
                    raise MaybeWritten("Fizzy POST answered with something that is not JSON; the write went through") from None
                raise Fail(f"Fizzy {method} answered with something that is not JSON") from None
            return resp.status, resp.headers, body
    except urllib.error.HTTPError as err:
        detail = err.read(2000).decode("utf-8", "replace")
        raise _http_failure(method, err.code, detail, err.headers) from None
    except (urllib.error.URLError, OSError, ValueError, http.client.HTTPException) as err:
        # The message never repeats the exception text: a client error can echo the header value.
        if method == "POST":
            raise MaybeWritten(f"Fizzy POST could not be completed; the write may have gone through") from None
        reason = f": {err.reason}" if isinstance(err, urllib.error.URLError) else ""
        raise Fail(f"Fizzy {method} request could not be completed{reason}") from None


def _http_failure(method: str, code: int, detail: str, headers) -> Exception:
    if code == 401:
        return Fail(
            "Fizzy rejected the token (HTTP 401). Check FIZZY_API_TOKEN in .env.local; "
            "the token may have expired."
        )
    if code == 403:
        if "insufficient_scope" in detail:
            return Fail(
                "Fizzy refused the write (HTTP 403, insufficient_scope): the token lacks write access "
                "to this board. The owner must issue a token with write scope. Nothing was retried."
            )
        return Fail("Fizzy refused the request (HTTP 403): the token may not do this.")
    if code == 404:
        return Fail(
            "Fizzy could not find the item (HTTP 404): a card in .fizzy-choices.json may have been "
            "deleted on the board. Tell the owner before changing the map."
        )
    if code == 422:
        return Fail(f"Fizzy refused the change (HTTP 422): {_validation_text(detail)}")
    if code == 429 or 500 <= code <= 599:
        wait = RETRY_WAIT
        try:
            wait = min(max(float(headers.get("Retry-After", RETRY_WAIT)), 1.0), RETRY_WAIT_MAX)
        except (TypeError, ValueError):
            wait = RETRY_WAIT
        return _Retry(f"Fizzy {method} failed: HTTP {code}", wait, code)
    tail = detail.strip()[:DETAIL_CHARS]
    return Fail(f"Fizzy {method} failed: HTTP {code}" + (f" {tail}" if tail else ""))


def _validation_text(detail: str) -> str:
    try:
        data = json.loads(detail)
    except ValueError:
        return "the board did not accept a field."
    if not isinstance(data, dict):
        return "the board did not accept a field."
    parts = []
    for field, messages in data.items():
        if isinstance(messages, list):
            parts.append(f"{field} {'; '.join(str(m) for m in messages)}")
    return "; ".join(parts)[:DETAIL_CHARS] or "the board did not accept a field."


def api(method: str, path: str, token: str, payload: dict | None = None, key: str | None = None):
    """Return (status, headers, json-or-None).

    A GET or PUT that gets a 429 or 5xx is retried once. A POST is retried once on a 429, which means
    it was not run. A POST that gets a 5xx may have run, so it is retried only when the server has
    said it keeps keys; otherwise MaybeWritten stops the run.
    """
    try:
        return _send(method, path, token, payload, key)
    except _Retry as first:
        if method == "POST" and first.status != 429 and not _KEY_HONORED[0]:
            raise MaybeWritten(f"{first}; the write may have gone through") from None
        pause(first.wait)
    try:
        return _send(method, path, token, payload, key)
    except _Retry as second:
        if method == "POST" and second.status != 429:
            raise MaybeWritten(f"{second}; the write may have gone through") from None
        raise Fail(f"{second} (after one retry)") from None


class Board:
    """The Fizzy calls this script makes, for one account and board."""

    def __init__(self, token: str, account: str, board: str) -> None:
        self.token = token
        self.account = account
        self.board = board

    def _card(self, number: int, tail: str = "") -> str:
        return f"/{self.account}/cards/{number}{tail}"

    def _write(self, what: str, path: str, payload: dict):
        """A POST. If its answer was lost, the message says what to check before a re-run."""
        try:
            return api("POST", path, self.token, payload, new_key())
        except MaybeWritten:
            raise Fail(f"the write may have gone through: {what}") from None

    def create_card(self, title: str, description: str) -> int:
        _, headers, _ = self._write(
            "the card may already exist; check the board before re-running, or it will be duplicated",
            f"/{self.account}/boards/{self.board}/cards",
            {"card": {"title": title, "description": description}},
        )
        location = (headers.get("Location") if headers is not None else None) or ""
        match = re.search(r"/cards/(\d+)", location)
        if not match:
            raise Fail(
                "the card was created, but the Location header has no card number, so nothing was "
                "recorded. Check the board before re-running, or the card will be duplicated."
            )
        return int(match.group(1))

    def update_card(self, number: int, title: str, description: str) -> None:
        api("PUT", self._card(number), self.token, {"card": {"title": title, "description": description}})

    def card_tags(self, number: int) -> list[str]:
        _, _, body = api("GET", self._card(number), self.token)
        tags = (body or {}).get("tags") or []
        if not isinstance(tags, list) or not all(isinstance(t, str) for t in tags):
            raise Fail(f"card {number} came back with tags in a shape this script does not read")
        return tags

    def toggle_tag(self, number: int, tag: str) -> None:
        self._write(f"check card {number} on the board before re-running", self._card(number, "/taggings"), {"tag_title": tag})

    def add_comment(self, number: int, body_html: str) -> None:
        self._write(
            f"check card {number} on the board before re-running",
            self._card(number, "/comments"),
            {"comment": {"body": body_html}},
        )


# --- reading the sheet -------------------------------------------------------------


# A sheet is {"version", "entries": {id: {"choice", "note"}}}: three levels. Anything much deeper is not
# a sheet. The depth is checked explicitly, because whether json.loads raises RecursionError on deep
# input depends on the Python version (3.14 parses it).
MAX_DEPTH = 8


def _parse_json(text: str):
    try:
        data = json.loads(text, parse_constant=_reject_constant)
    except (ValueError, RecursionError):
        raise Fail("the sheet is not valid JSON") from None
    if _depth(data) > MAX_DEPTH:
        raise Fail("the sheet is nested too deeply to be a choice sheet")
    return data


def _depth(value) -> int:
    """Nesting depth of parsed JSON, without recursion."""
    deepest, stack = 0, [(value, 1)]
    while stack:
        node, level = stack.pop()
        deepest = max(deepest, level)
        if level > MAX_DEPTH:
            return level
        if isinstance(node, dict):
            stack.extend((child, level + 1) for child in node.values())
        elif isinstance(node, list):
            stack.extend((child, level + 1) for child in node)
    return deepest


def _reject_constant(name: str):
    raise ValueError(f"{name} is not allowed in a sheet")


def decode_code(code: str):
    """The JSON inside a v1. code: base64url, padding optional, as src/domain/ChoiceSheet.ts writes it."""
    if not code.startswith("v1."):
        raise Fail("a share code starts with v1.")
    body = code[3:]
    if not B64URL_RE.fullmatch(body) or len(body) % 4 == 1:
        raise Fail("the share code is not valid base64url")
    try:
        raw = base64.urlsafe_b64decode(body + "=" * (-len(body) % 4))
    except (binascii.Error, ValueError):
        raise Fail("the share code is not valid base64url") from None
    try:
        text = raw.decode("utf-8")
    except UnicodeDecodeError:
        raise Fail("the share code does not hold UTF-8 text") from None
    return _parse_json(text)


def code_from_link(url: str) -> str:
    try:
        parts = urlsplit(url)
        parts.port  # noqa: B018  (raises ValueError on a broken port)
    except ValueError:
        raise Fail("the share link is not a valid URL") from None
    if not parts.netloc:
        raise Fail("the share link has no host")
    for text in (parts.fragment, parts.query):
        if text.startswith("v1."):
            return text
        for _, value in parse_qsl(text, keep_blank_values=True):
            if value.startswith("v1."):
                return value
    raise Fail("the share link holds no v1. code")


def read_sheet(source: str):
    """The raw sheet object from a JSON file, a share link, or a bare v1. code. Not yet validated."""
    if os.path.isfile(source):
        if os.path.getsize(source) > MAX_INPUT_BYTES:
            raise Fail("the sheet file is over 64 KB; a real sheet is a few KB")
        try:
            text = Path(source).read_bytes().decode("utf-8").strip()
        except UnicodeDecodeError:
            raise Fail("the sheet file is not UTF-8 text") from None
        if text[:1] in ("{", "["):
            return _parse_json(text)
        if text.startswith("#"):
            raise Fail("that is the Markdown export, which is for reading. Sync needs the JSON export.")
        source = text
    if len(source.encode("utf-8")) > MAX_INPUT_BYTES:
        raise Fail("the input is over 64 KB; a real sheet is a few KB")
    if source.startswith(("http://", "https://")):
        return decode_code(code_from_link(source))
    if source.startswith("v1."):
        return decode_code(source)
    raise Fail("expected the JSON export, a share link, or a v1. code")


# --- validating the sheet ----------------------------------------------------------


def _utf16_length(text: str) -> int:
    return len(text.encode("utf-16-le", "surrogatepass")) // 2


def _label(key) -> str:
    return repr(str(key)[:60])


def check_sheet(raw, catalogue: dict[str, dict]) -> tuple[dict[str, dict], list[str]]:
    """Strict checks on every entry. Returns (answers for known ids, unknown ids to skip)."""
    if not isinstance(raw, dict) or set(raw) != {"version", "entries"}:
        raise Fail("the sheet must be an object with exactly version and entries")
    if isinstance(raw["version"], bool) or raw["version"] != 1:
        raise Fail("the sheet version must be 1")
    entries = raw["entries"]
    if not isinstance(entries, dict):
        raise Fail("the sheet entries must be an object")
    answers: dict[str, dict] = {}
    unknown: list[str] = []
    for key, entry in entries.items():
        if not isinstance(key, str) or not KEBAB_RE.fullmatch(key):
            raise Fail(f"{_label(key)} is not a valid initiative id (kebab-case, as in ChoiceSheet.ts)")
        if not isinstance(entry, dict) or not set(entry) <= {"choice", "note"}:
            raise Fail(f"entry {_label(key)} must be an object with only choice and note")
        choice = entry.get("choice")
        if "choice" in entry and choice not in CHOICES:
            raise Fail(f"choice for {_label(key)} must be proceed, not-now or discuss")
        text = ""
        if "note" in entry:
            note = entry["note"]
            if not isinstance(note, str):
                raise Fail(f"note for {_label(key)} must be text")
            try:
                note.encode("utf-8")
            except UnicodeEncodeError:
                raise Fail(f"note for {_label(key)} is not valid text") from None
            if _utf16_length(note) > NOTE_LIMIT:
                raise Fail(f"note for {_label(key)} is over {NOTE_LIMIT} characters")
            text = note.strip()
        if choice is None and not text:
            continue
        if key not in catalogue:
            unknown.append(key)
            continue
        answers[key] = {"choice": choice, "note": text or None}
    return answers, unknown


# --- catalogue and map -------------------------------------------------------------


def load_catalogue(path: Path | None = None) -> dict[str, dict]:
    try:
        data = json.loads((path or CATALOGUE_PATH).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        raise Fail("src/project/initiatives.json could not be read") from None
    catalogue: dict[str, dict] = {}
    for item in data:
        if not isinstance(item, dict) or not isinstance(item.get("id"), str):
            raise Fail("src/project/initiatives.json: every initiative needs an id")
        catalogue[item["id"]] = item
    return catalogue


def load_map() -> dict:
    if not MAP_PATH.exists():
        return {}
    try:
        data = json.loads(MAP_PATH.read_text(encoding="utf-8"))
    except ValueError:
        raise Fail(".fizzy-choices.json is not valid JSON") from None
    valid = isinstance(data, dict) and all(
        isinstance(entry, dict)
        and set(entry) == {"card_number", "note_sha"}
        and isinstance(entry["card_number"], int)
        and isinstance(entry["note_sha"], str)
        for entry in data.values()
    )
    if not valid:
        raise Fail(".fizzy-choices.json must map each initiative id to card_number and note_sha")
    return data


def save_map(mapping: dict) -> None:
    tmp = MAP_PATH.with_name(MAP_PATH.name + ".tmp")
    tmp.write_text(json.dumps(mapping, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    tmp.replace(MAP_PATH)


def note_digest(note: str) -> str:
    return hashlib.sha256(note.encode("utf-8")).hexdigest() if note else ""


# --- card content and tags ---------------------------------------------------------


def card_description(item: dict, choice: str, note: str) -> str:
    parts = [
        f"<p>{html.escape(item['pitch'])}</p>",
        f"<p>Client choice: {CHOICE_LABEL[choice]}</p>",
    ]
    if note:
        parts.append(f"<p>Client note: {html.escape(note).replace(chr(10), '<br>')}</p>")
    parts.append(f"<p>Source page: /{html.escape(str(item.get('source', '')))}</p>")
    if item.get("issue") is not None:
        parts.append(f"<p>GitHub issue #{int(item['issue'])}</p>")
    return "".join(parts)


def note_comment(note: str) -> str:
    return f"<p>Client note: {html.escape(note).replace(chr(10), '<br>')}</p>"


def tag_changes(current, choice: str | None, want_room: bool) -> tuple[list[str], list[str]]:
    """The toggles that take the card's tags from current to the wanted set. Other tags are left alone."""
    wanted: set[str] = set()
    if want_room:
        wanted.add(PROJECT_TAG)
    if choice is not None:
        wanted.add(CHOICE_TAGS[choice])
    have = set(current)
    add = sorted(wanted - have)
    remove = sorted((have & CHOICE_TAG_SET) - wanted)
    return add, remove


def _tags_text(add: list[str], remove: list[str]) -> str:
    if not add and not remove:
        return "tags: no change"
    return "tags: " + ", ".join([f"+{t}" for t in add] + [f"-{t}" for t in remove])


def _apply_tags(board: Board, number: int, add: list[str], remove: list[str]) -> None:
    for tag in add + remove:
        board.toggle_tag(number, tag)


# --- the sync ----------------------------------------------------------------------


def create_item(item, choice, note, mapping, board, dry_run, say) -> str:
    item_id = item["id"]
    if dry_run:
        add, _ = tag_changes([], choice, True)
        say(f"{item_id}: create card {item['title']!r}; {_tags_text(add, [])}; no comment")
        return "created"
    # Everything that can fail locally is computed before the POST. If the map cannot be written after
    # the card exists, the error names the card, so it can be added to the map by hand before a rerun.
    digest = note_digest(note)
    description = card_description(item, choice, note)
    number = board.create_card(item["title"], description)
    mapping[item_id] = {"card_number": number, "note_sha": digest}
    try:
        save_map(mapping)
    except OSError:
        entry = json.dumps({item_id: mapping[item_id]})
        raise Fail(
            f"{item_id}: created card {number}, but {MAP_PATH.name} could not be written. Before "
            f"re-running, add this entry to it (merge it into the existing object): {entry}"
        ) from None
    add, remove = tag_changes(board.card_tags(number), choice, True)
    _apply_tags(board, number, add, remove)
    say(f"{item_id}: created card {number}")
    return "created"


def update_item(item, choice, note, entry, mapping, board, dry_run, say) -> str:
    item_id = item["id"]
    number = entry["card_number"]
    digest = note_digest(note)
    note_changed = bool(note) and digest != entry.get("note_sha", "")
    comment_text = "comment with the new note" if note_changed else "no comment"
    if dry_run:
        if board is None:
            tags = "tags not checked (no token)"
        else:
            tags = _tags_text(*tag_changes(board.card_tags(number), choice, True))
        say(f"{item_id}: update card {number}; {tags}; {comment_text}")
        return "updated"
    board.update_card(number, item["title"], card_description(item, choice, note))
    add, remove = tag_changes(board.card_tags(number), choice, True)
    _apply_tags(board, number, add, remove)
    if note_changed:
        board.add_comment(number, note_comment(note))
    mapping[item_id] = {"card_number": number, "note_sha": digest}
    save_map(mapping)
    say(f"{item_id}: updated card {number}")
    return "updated"


def not_now_item(item, note, entry, board, dry_run, say) -> str:
    item_id = item["id"]
    number = entry["card_number"]
    if dry_run:
        if board is None:
            tags = "tags not checked (no token)"
            comment = "comment if the tag is new"
        else:
            add, remove = tag_changes(board.card_tags(number), "not-now", False)
            tags = _tags_text(add, remove)
            comment = "comment" if CHOICE_TAGS["not-now"] in add else "no comment"
        say(f"{item_id}: Not now; update card {number}; {tags}; {comment}")
        return "not-now"
    board.update_card(number, item["title"], card_description(item, "not-now", note))
    add, remove = tag_changes(board.card_tags(number), "not-now", False)
    if CHOICE_TAGS["not-now"] in add:
        board.add_comment(number, NOT_NOW_HTML)
    _apply_tags(board, number, add, remove)
    say(f"{item_id}: Not now; card {number} updated")
    return "not-now"


def sync(answers, catalogue, mapping, board, dry_run, say) -> dict[str, int]:
    counts = {"created": 0, "updated": 0, "not-now": 0, "no-card": 0}
    for item_id, item in catalogue.items():
        answer = answers.get(item_id)
        if answer is None or answer["choice"] is None:
            continue
        choice = answer["choice"]
        note = answer["note"] or ""
        entry = mapping.get(item_id)
        if choice == "not-now":
            if entry is None:
                say(f"{item_id}: Not now, and no card yet; nothing to do")
                counts["no-card"] += 1
            else:
                counts[not_now_item(item, note, entry, board, dry_run, say)] += 1
        elif entry is None:
            counts[create_item(item, choice, note, mapping, board, dry_run, say)] += 1
        else:
            counts[update_item(item, choice, note, entry, mapping, board, dry_run, say)] += 1
    return counts


# --- CLI ---------------------------------------------------------------------------


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Turn a client's choice sheet into Fizzy cards.")
    parser.add_argument("source", help="the exported sheet JSON, a share link, or a v1. code")
    parser.add_argument("--dry-run", action="store_true", help="print the plan; write nothing")
    parser.add_argument("--yes", action="store_true", help="required for a real run (owner-approved)")
    args = parser.parse_args(argv)
    try:
        if not args.dry_run and not args.yes:
            raise Fail(REFUSAL)
        catalogue = load_catalogue()
        answers, unknown = check_sheet(read_sheet(args.source), catalogue)
        for item_id in unknown:
            print(f"skipped: unknown initiative id {_label(item_id)}")
        remote = not args.dry_run or bool(os.environ.get("FIZZY_API_TOKEN", ""))
        board = Board(*config()) if remote else None
        mapping = load_map()
        counts = sync(answers, catalogue, mapping, board, args.dry_run, print)
    except Fail as err:
        print(f"error: {redact(str(err))}", file=sys.stderr)
        return 1
    verb = "would be" if args.dry_run else "done"
    print(
        f"{verb}: {counts['created']} created, {counts['updated']} updated, "
        f"{counts['not-now']} not-now, {counts['no-card']} not-now with no card"
    )
    if args.dry_run:
        print("dry-run: nothing was written")
    return 0


if __name__ == "__main__":
    sys.exit(main())
