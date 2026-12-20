"""Offline tests for scripts/choices_to_fizzy.py: a fake Fizzy API, a temporary map, no network.

Run with `python3 -m unittest discover -s scripts -p 'test_*.py'` (wired into `just test-scripts`).
The fake answers the calls the script makes the way the Fizzy docs describe them: card create
returns 201 with a Location header, tags toggle, comments are created. Nothing reaches the network.
"""

from __future__ import annotations

import base64
import hashlib
import http.client
import io
import json
import os
import re
import tempfile
import unittest
import urllib.error
import uuid
from contextlib import redirect_stderr, redirect_stdout
from pathlib import Path
from unittest import mock

import choices_to_fizzy as cf

ACCOUNT = "acct-test-1"
BOARD = "board-test-1"
TOKEN = "tok-test-secret"

PROCEED_ID = "mkt-gbp-weekly-posts"  # has a GitHub issue (#12) and source marketing-plan
DISCUSS_ID = "mkt-reels"  # has a GitHub issue (#13)
NOT_NOW_ID = "ops-cvse-board"  # has a GitHub issue (#5)
PLAIN_ID = "mkt-review-requests"  # no GitHub issue


def share_code(sheet: dict) -> str:
    """The v1. share code, built the way src/domain/ChoiceSheet.ts encode() does, without padding."""
    raw = json.dumps(sheet, sort_keys=True, separators=(",", ":")).encode("utf-8")
    return "v1." + base64.urlsafe_b64encode(raw).decode("ascii").rstrip("=")


def digest(note: str) -> str:
    return hashlib.sha256(note.encode("utf-8")).hexdigest()


# The real api(), captured before any test patches cf.api with the fake.
REAL_API = cf.api


class FakeFizzy:
    """Stands in for choices_to_fizzy.api. Keeps card state; answers like the Fizzy docs say."""

    def __init__(self, first_number: int = 100) -> None:
        self.cards: dict[int, dict] = {}
        self.next_number = first_number
        self.calls: list[tuple] = []  # (method, path, payload, key)
        self.fail_on: str | None = None  # a call path tail to fail on, for crash tests
        self.omit_location = False  # a create answer with no Location header

    def seed(self, number: int, title: str, tags: tuple[str, ...] = ()) -> None:
        self.cards[number] = {"title": title, "description": "", "tags": set(tags), "comments": []}

    def writes(self) -> list[tuple]:
        return [call for call in self.calls if call[0] != "GET"]

    def __call__(self, method, path, token, payload=None, key=None):
        self.calls.append((method, path, payload, key))
        base = f"/{ACCOUNT}"
        if method == "POST" and path == f"{base}/boards/{BOARD}/cards":
            number = self.next_number
            self.next_number += 1
            card = payload["card"]
            self.cards[number] = {
                "title": card["title"],
                "description": card["description"],
                "tags": set(),
                "comments": [],
            }
            headers = {} if self.omit_location else {"Location": f"{base}/cards/{number}"}
            return 201, headers, None
        match = re.fullmatch(rf"{re.escape(base)}/cards/(\d+)(/taggings|/comments)?", path)
        if match is None:
            raise AssertionError(f"unexpected call {method} {path}")
        number = int(match.group(1))
        tail = match.group(2) or ""
        if self.fail_on is not None and tail == self.fail_on:
            raise cf.Fail(f"Fizzy {method} failed: HTTP 500")
        card = self.cards.get(number)
        if card is None:
            raise cf.Fail(f"Fizzy {method} failed: HTTP 404")
        if method == "GET" and not tail:
            return 200, {}, {"number": number, "title": card["title"], "tags": sorted(card["tags"])}
        if method == "PUT" and not tail:
            card["title"] = payload["card"]["title"]
            card["description"] = payload["card"]["description"]
            return 200, {}, {"number": number}
        if method == "POST" and tail == "/taggings":
            tag = payload["tag_title"]
            if tag in card["tags"]:
                card["tags"].remove(tag)
            else:
                card["tags"].add(tag)
            return 204, {}, None
        if method == "POST" and tail == "/comments":
            card["comments"].append(payload["comment"]["body"])
            return 201, {}, {"id": "c"}
        raise AssertionError(f"unexpected call {method} {path}")


class ChoicesTestCase(unittest.TestCase):
    def setUp(self) -> None:
        self._tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self._tmp.cleanup)
        self.dir = Path(self._tmp.name)
        self.map_path = self.dir / ".fizzy-choices.json"
        self.map_path.write_text("{}\n", encoding="utf-8")
        self.out = io.StringIO()
        self.err = io.StringIO()
        self.fizzy = FakeFizzy()
        patches = [
            mock.patch.dict(
                os.environ,
                {"FIZZY_API_TOKEN": TOKEN, "FIZZY_ACCOUNT": ACCOUNT, "FIZZY_BOARD": BOARD},
            ),
            mock.patch.object(cf, "MAP_PATH", self.map_path),
            mock.patch.object(cf, "pause", lambda seconds: None),
            mock.patch.object(cf, "api", self.fizzy),
        ]
        for patch in patches:
            patch.start()
            self.addCleanup(patch.stop)

    def sheet_file(self, entries: dict, name: str = "choices.json") -> str:
        path = self.dir / name
        path.write_text(json.dumps({"version": 1, "entries": entries}), encoding="utf-8")
        return str(path)

    def write_map(self, mapping: dict) -> None:
        self.map_path.write_text(json.dumps(mapping), encoding="utf-8")

    def run_main(self, argv: list[str]) -> int:
        with redirect_stdout(self.out), redirect_stderr(self.err):
            return cf.main(argv)

    def sync_main(self, argv: list[str]) -> int:
        """A real run: the owner's OK, given as --yes."""
        return self.run_main(["--yes", *argv])


# --- pure helpers ------------------------------------------------------------------


class TagDiffTests(unittest.TestCase):
    def test_proceed_adds_choice_and_room_and_drops_other_choices(self) -> None:
        add, remove = cf.tag_changes(["choice-discuss", "project-room", "other"], "proceed", True)
        self.assertEqual(add, ["choice-proceed"])
        self.assertEqual(remove, ["choice-discuss"])

    def test_not_now_replaces_choice_and_leaves_room_alone(self) -> None:
        add, remove = cf.tag_changes(["choice-proceed", "project-room"], "not-now", False)
        self.assertEqual(add, ["choice-not-now"])
        self.assertEqual(remove, ["choice-proceed"])

    def test_no_difference_means_no_toggles(self) -> None:
        self.assertEqual(
            cf.tag_changes(["choice-proceed", "project-room", "x"], "proceed", True), ([], [])
        )

    def test_tags_outside_the_choice_set_are_never_touched(self) -> None:
        add, remove = cf.tag_changes(["urgent", "choice-proceed"], "discuss", True)
        self.assertNotIn("urgent", remove)
        self.assertEqual(sorted(add), ["choice-discuss", "project-room"])
        self.assertEqual(remove, ["choice-proceed"])


class KeyTests(unittest.TestCase):
    def test_idempotency_keys_are_uuid_v7(self) -> None:
        key = cf.new_key()
        parsed = uuid.UUID(key)
        self.assertEqual(parsed.version, 7)
        self.assertNotEqual(key, cf.new_key())


class DescriptionTests(unittest.TestCase):
    def test_description_escapes_and_lists_the_parts(self) -> None:
        item = cf.load_catalogue()[PROCEED_ID]
        html = cf.card_description(item, "proceed", '<script>alert("x")</script> & more')
        self.assertIn("Client choice: Proceed", html)
        self.assertIn("Source page: /marketing-plan", html)
        self.assertIn("GitHub issue #12", html)
        self.assertIn("&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; more", html)
        self.assertNotIn("<script>", html)

    def test_not_now_says_not_now_in_the_description(self) -> None:
        item = cf.load_catalogue()[NOT_NOW_ID]
        self.assertIn("Client choice: Not now", cf.card_description(item, "not-now", ""))

    def test_discuss_and_no_issue(self) -> None:
        item = cf.load_catalogue()[PLAIN_ID]
        html = cf.card_description(item, "discuss", "")
        self.assertIn("Client choice: Discuss", html)
        self.assertNotIn("GitHub issue", html)
        self.assertNotIn("Client note", html)


# --- reading and validating the sheet ----------------------------------------------


class ReadSheetTests(ChoicesTestCase):
    def sheet(self, note: str = "") -> dict:
        entry: dict = {"choice": "discuss"}
        if note:
            entry["note"] = note
        return {"version": 1, "entries": {DISCUSS_ID: entry}}

    def test_json_file(self) -> None:
        self.assertEqual(cf.read_sheet(self.sheet_file(self.sheet()["entries"])), self.sheet())

    def test_share_link_in_the_hash(self) -> None:
        link = f"https://example.com/project/choose#{share_code(self.sheet())}"
        self.assertEqual(cf.read_sheet(link), self.sheet())

    def test_share_link_in_the_query(self) -> None:
        link = f"https://example.com/project/choose?sheet={share_code(self.sheet())}"
        self.assertEqual(cf.read_sheet(link), self.sheet())

    def test_bare_code(self) -> None:
        self.assertEqual(cf.read_sheet(share_code(self.sheet())), self.sheet())

    def test_unpadded_base64url_for_every_length_residue(self) -> None:
        # Four note lengths in a row cover every length modulo 4, so every padding case is hit.
        for size in range(4):
            sheet = self.sheet("n" * size)
            code = share_code(sheet)
            self.assertEqual(cf.read_sheet(code), sheet, msg=f"note length {size}")

    def test_non_link_and_non_code_is_refused(self) -> None:
        with self.assertRaises(cf.Fail):
            cf.read_sheet("hello there")

    def test_link_without_a_code_is_refused(self) -> None:
        with self.assertRaises(cf.Fail):
            cf.read_sheet("https://example.com/project/choose#nothing-here")

    def test_file_over_64_kb_is_refused_before_it_is_read(self) -> None:
        path = self.dir / "big.json"
        path.write_bytes(b" " * (64 * 1024 + 1))
        with self.assertRaisesRegex(cf.Fail, "64 KB"):
            cf.read_sheet(str(path))

    def test_link_over_64_kb_is_refused(self) -> None:
        with self.assertRaisesRegex(cf.Fail, "64 KB"):
            cf.read_sheet("https://example.com/#v1." + "A" * (70 * 1024))

    def test_bad_base64_is_refused(self) -> None:
        with self.assertRaisesRegex(cf.Fail, "base64url"):
            cf.read_sheet("v1.@@@@")

    def test_padding_characters_are_refused(self) -> None:
        with self.assertRaisesRegex(cf.Fail, "base64url"):
            cf.read_sheet("v1.YQ==")

    def test_length_one_modulo_four_is_refused(self) -> None:
        with self.assertRaisesRegex(cf.Fail, "base64url"):
            cf.read_sheet("v1.A")

    def test_decoded_non_json_is_refused(self) -> None:
        code = "v1." + base64.urlsafe_b64encode(b"not json").decode().rstrip("=")
        with self.assertRaises(cf.Fail):
            cf.read_sheet(code)

    def test_decoded_non_utf8_is_refused(self) -> None:
        code = "v1." + base64.urlsafe_b64encode(b"\xff\xfe\xfd").decode().rstrip("=")
        with self.assertRaises(cf.Fail):
            cf.read_sheet(code)

    def test_nan_is_refused(self) -> None:
        path = self.dir / "nan.json"
        path.write_text('{"version": 1, "entries": {}, "x": NaN}', encoding="utf-8")
        with self.assertRaises(cf.Fail):
            cf.read_sheet(str(path))

    def test_deep_nesting_is_refused_not_a_crash(self) -> None:
        path = self.dir / "deep.json"
        path.write_bytes(b"[" * 30000 + b"]" * 30000)
        with self.assertRaises(cf.Fail):
            cf.read_sheet(str(path))

    def test_nesting_past_the_limit_is_refused_on_every_python(self) -> None:
        # Shallow enough that json.loads parses it on every version, deeper than any sheet.
        path = self.dir / "nested.json"
        path.write_text('{"version": 1, "entries": {}, "x": ' + "[" * 20 + "]" * 20 + "}", encoding="utf-8")
        with self.assertRaises(cf.Fail):
            cf.read_sheet(str(path))

    def test_markdown_export_is_refused_with_a_hint(self) -> None:
        path = self.dir / "choices.md"
        path.write_text("# Project room choices\n\n- **Reels**: Go ahead\n", encoding="utf-8")
        with self.assertRaisesRegex(cf.Fail, "JSON"):
            cf.read_sheet(str(path))


class CheckSheetTests(ChoicesTestCase):
    def catalogue(self) -> dict:
        return cf.load_catalogue()

    def test_known_ids_kept_unknown_reported(self) -> None:
        raw = {
            "version": 1,
            "entries": {PROCEED_ID: {"choice": "proceed"}, "not-a-real-id": {"choice": "discuss"}},
        }
        answers, unknown = cf.check_sheet(raw, self.catalogue())
        self.assertEqual(answers, {PROCEED_ID: {"choice": "proceed", "note": None}})
        self.assertEqual(unknown, ["not-a-real-id"])

    def test_proto_key_refuses_the_sheet(self) -> None:
        raw = json.loads('{"version": 1, "entries": {"__proto__": {"choice": "proceed"}}}')
        with self.assertRaisesRegex(cf.Fail, "initiative id"):
            cf.check_sheet(raw, self.catalogue())

    def test_non_kebab_ids_refuse_the_sheet(self) -> None:
        for key in ("Mkt_Reels", "mkt reels", "mkt--reels", "-mkt", "mkt-"):
            raw = {"version": 1, "entries": {key: {"choice": "discuss"}}}
            with self.subTest(key=key), self.assertRaises(cf.Fail):
                cf.check_sheet(raw, self.catalogue())

    def test_lone_surrogate_note_is_refused(self) -> None:
        raw = {"version": 1, "entries": {PLAIN_ID: {"choice": "proceed", "note": "bad \ud800 text"}}}
        with self.assertRaises(cf.Fail):
            cf.check_sheet(raw, self.catalogue())

    def test_unknown_choice_is_refused_even_for_an_unknown_id(self) -> None:
        raw = {"version": 1, "entries": {"not-a-real-id": {"choice": "maybe"}}}
        with self.assertRaisesRegex(cf.Fail, "proceed, not-now or discuss"):
            cf.check_sheet(raw, self.catalogue())

    def test_note_of_501_characters_is_refused(self) -> None:
        raw = {"version": 1, "entries": {PLAIN_ID: {"choice": "proceed", "note": "x" * 501}}}
        with self.assertRaisesRegex(cf.Fail, "500"):
            cf.check_sheet(raw, self.catalogue())

    def test_note_of_500_characters_is_kept(self) -> None:
        raw = {"version": 1, "entries": {PLAIN_ID: {"choice": "proceed", "note": "x" * 500}}}
        answers, _ = cf.check_sheet(raw, self.catalogue())
        self.assertEqual(len(answers[PLAIN_ID]["note"]), 500)

    def test_note_limit_counts_utf16_units_like_the_schema(self) -> None:
        emoji = "\U0001F600"  # two UTF-16 units each
        ok = {"version": 1, "entries": {PLAIN_ID: {"choice": "proceed", "note": emoji * 250}}}
        too_long = {"version": 1, "entries": {PLAIN_ID: {"choice": "proceed", "note": emoji * 251}}}
        cf.check_sheet(ok, self.catalogue())
        with self.assertRaises(cf.Fail):
            cf.check_sheet(too_long, self.catalogue())

    def test_wrong_version_and_extra_keys_are_refused(self) -> None:
        for raw in (
            {"version": 2, "entries": {}},
            {"version": 1, "entries": {}, "extra": 1},
            {"version": 1, "entries": {PLAIN_ID: {"choice": "proceed", "extra": 1}}},
            {"version": 1, "entries": {PLAIN_ID: {"choice": None}}},
            {"version": 1, "entries": {PLAIN_ID: {"note": 5}}},
            {"version": 1, "entries": []},
        ):
            with self.subTest(raw=raw), self.assertRaises(cf.Fail):
                cf.check_sheet(raw, self.catalogue())

    def test_entry_with_neither_choice_nor_note_is_dropped(self) -> None:
        raw = {"version": 1, "entries": {PLAIN_ID: {"note": "   "}}}
        answers, _ = cf.check_sheet(raw, self.catalogue())
        self.assertEqual(answers, {})


# --- the map -----------------------------------------------------------------------


class MapTests(ChoicesTestCase):
    def test_missing_map_reads_as_empty(self) -> None:
        self.map_path.unlink()
        self.assertEqual(cf.load_map(), {})

    def test_malformed_map_is_refused(self) -> None:
        self.write_map({PROCEED_ID: 5})
        with self.assertRaises(cf.Fail):
            cf.load_map()

    def test_map_is_id_only_after_create_and_update(self) -> None:
        self.sync_main([self.sheet_file({PROCEED_ID: {"choice": "proceed", "note": "yes please"}})])
        self.fizzy.seed(7, "Old title", ("choice-discuss",))
        self.write_map({**json.loads(self.map_path.read_text()), DISCUSS_ID: {"card_number": 7, "note_sha": ""}})
        self.sync_main([self.sheet_file({DISCUSS_ID: {"choice": "discuss", "note": "a note"}}, "b.json")])

        saved = json.loads(self.map_path.read_text(encoding="utf-8"))
        self.assertEqual(set(saved), {PROCEED_ID, DISCUSS_ID})
        for entry in saved.values():
            self.assertEqual(set(entry), {"card_number", "note_sha"})
        text = self.map_path.read_text(encoding="utf-8")
        for secret in (ACCOUNT, BOARD, TOKEN, "http"):
            self.assertNotIn(secret, text)

    def test_map_is_written_after_create_before_tags(self) -> None:
        self.fizzy.fail_on = "/taggings"
        code = self.sync_main([self.sheet_file({PROCEED_ID: {"choice": "proceed"}})])
        self.assertEqual(code, 1)
        saved = json.loads(self.map_path.read_text(encoding="utf-8"))
        self.assertEqual(saved, {PROCEED_ID: {"card_number": 100, "note_sha": ""}})


# --- create, update, skip ----------------------------------------------------------


class SyncTests(ChoicesTestCase):
    def test_create_card_for_proceed(self) -> None:
        code = self.sync_main([self.sheet_file({PROCEED_ID: {"choice": "proceed"}})])
        self.assertEqual(code, 0)
        posts = [c for c in self.fizzy.writes() if c[0] == "POST" and c[1].endswith("/cards")]
        self.assertEqual(len(posts), 1)
        card = self.fizzy.cards[100]
        self.assertEqual(card["title"], "Three Google posts a week")
        self.assertIn("Client choice: Proceed", card["description"])
        self.assertIn("Source page: /marketing-plan", card["description"])
        self.assertIn("GitHub issue #12", card["description"])
        self.assertEqual(card["tags"], {"choice-proceed", "project-room"})
        self.assertEqual(card["comments"], [])
        self.assertTrue(posts[0][3])  # an Idempotency-Key was sent

    def test_create_card_for_discuss(self) -> None:
        self.sync_main([self.sheet_file({DISCUSS_ID: {"choice": "discuss", "note": "Ask me first"}})])
        card = self.fizzy.cards[100]
        self.assertIn("Client choice: Discuss", card["description"])
        self.assertIn("Client note: Ask me first", card["description"])
        self.assertEqual(card["tags"], {"choice-discuss", "project-room"})

    def test_update_existing_card_replaces_title_and_description_and_tags(self) -> None:
        self.fizzy.seed(42, "Old title", ("choice-proceed", "project-room", "urgent"))
        self.write_map({DISCUSS_ID: {"card_number": 42, "note_sha": ""}})
        self.sync_main([self.sheet_file({DISCUSS_ID: {"choice": "discuss"}})])
        card = self.fizzy.cards[42]
        self.assertEqual(card["title"], cf.load_catalogue()[DISCUSS_ID]["title"])
        self.assertIn("Client choice: Discuss", card["description"])
        self.assertEqual(card["tags"], {"choice-discuss", "project-room", "urgent"})
        self.assertEqual(self.fizzy.next_number, 100)  # no new card

    def test_correct_tags_are_not_toggled(self) -> None:
        self.fizzy.seed(42, "x", ("choice-proceed", "project-room"))
        self.write_map({PROCEED_ID: {"card_number": 42, "note_sha": ""}})
        self.sync_main([self.sheet_file({PROCEED_ID: {"choice": "proceed"}})])
        taggings = [c for c in self.fizzy.writes() if c[1].endswith("/taggings")]
        self.assertEqual(taggings, [])

    def test_no_choice_does_nothing(self) -> None:
        self.write_map({PLAIN_ID: {"card_number": 42, "note_sha": ""}})
        self.fizzy.seed(42, "x")
        self.sync_main([self.sheet_file({PLAIN_ID: {"note": "only a note"}, DISCUSS_ID: {}})])
        self.assertEqual(self.fizzy.calls, [])

    def test_note_change_adds_one_comment(self) -> None:
        self.fizzy.seed(42, "x", ("choice-proceed", "project-room"))
        self.write_map({PROCEED_ID: {"card_number": 42, "note_sha": digest("old")}})
        self.sync_main([self.sheet_file({PROCEED_ID: {"choice": "proceed", "note": "new"}})])
        comments = self.fizzy.cards[42]["comments"]
        self.assertEqual(len(comments), 1)
        self.assertIn("new", comments[0])
        saved = json.loads(self.map_path.read_text(encoding="utf-8"))
        self.assertEqual(saved[PROCEED_ID]["note_sha"], digest("new"))

    def test_same_note_again_adds_no_comment(self) -> None:
        self.fizzy.seed(42, "x", ("choice-proceed", "project-room"))
        self.write_map({PROCEED_ID: {"card_number": 42, "note_sha": digest("same")}})
        self.sync_main([self.sheet_file({PROCEED_ID: {"choice": "proceed", "note": "same"}})])
        self.assertEqual(self.fizzy.cards[42]["comments"], [])

    def test_new_card_with_a_note_gets_no_comment(self) -> None:
        self.sync_main([self.sheet_file({PROCEED_ID: {"choice": "proceed", "note": "hello"}})])
        self.assertEqual(self.fizzy.cards[100]["comments"], [])
        self.assertIn("hello", self.fizzy.cards[100]["description"])


class NotNowTests(ChoicesTestCase):
    def test_not_now_with_card_tags_it_and_comments_once(self) -> None:
        self.fizzy.seed(42, "x", ("choice-proceed", "project-room"))
        self.write_map({NOT_NOW_ID: {"card_number": 42, "note_sha": ""}})
        sheet = self.sheet_file({NOT_NOW_ID: {"choice": "not-now"}})
        self.assertEqual(self.sync_main([sheet]), 0)
        card = self.fizzy.cards[42]
        self.assertEqual(card["tags"], {"choice-not-now", "project-room"})
        self.assertEqual(card["comments"], ["<p>Client marked Not now</p>"])
        self.assertEqual(self.fizzy.cards[42]["title"], cf.load_catalogue()[NOT_NOW_ID]["title"])
        self.assertIn("Client choice: Not now", self.fizzy.cards[42]["description"])

        self.sync_main([sheet])  # a second sync adds no second comment
        self.assertEqual(len(self.fizzy.cards[42]["comments"]), 1)

    def test_not_now_without_card_does_nothing_and_says_so(self) -> None:
        code = self.sync_main([self.sheet_file({NOT_NOW_ID: {"choice": "not-now"}})])
        self.assertEqual(code, 0)
        self.assertEqual(self.fizzy.calls, [])
        self.assertIn("no card", self.out.getvalue())
        self.assertEqual(json.loads(self.map_path.read_text(encoding="utf-8")), {})


class DryRunTests(ChoicesTestCase):
    def test_dry_run_writes_nothing_not_even_the_map(self) -> None:
        self.fizzy.seed(42, "x", ("choice-proceed",))
        self.write_map({PROCEED_ID: {"card_number": 42, "note_sha": ""}})
        before = self.map_path.read_text(encoding="utf-8")
        sheet = self.sheet_file(
            {
                PROCEED_ID: {"choice": "discuss", "note": "changed"},
                DISCUSS_ID: {"choice": "discuss"},
                NOT_NOW_ID: {"choice": "not-now"},
            }
        )
        self.assertEqual(self.run_main(["--dry-run", sheet]), 0)
        self.assertEqual(self.fizzy.writes(), [])  # only GET reads, and none for the new cards
        self.assertEqual(self.map_path.read_text(encoding="utf-8"), before)
        self.assertIn("update card 42", self.out.getvalue())
        self.assertIn("create", self.out.getvalue())

    def test_dry_run_without_a_token_is_fully_offline(self) -> None:
        self.write_map({PROCEED_ID: {"card_number": 42, "note_sha": ""}})
        before = self.map_path.read_text(encoding="utf-8")
        cleared = {"FIZZY_API_TOKEN": "", "FIZZY_ACCOUNT": "", "FIZZY_BOARD": ""}
        with mock.patch.dict(os.environ, cleared), mock.patch.object(
            cf, "api", mock.Mock(side_effect=AssertionError("no network in offline dry-run"))
        ):
            code = self.run_main(
                ["--dry-run", self.sheet_file({PROCEED_ID: {"choice": "proceed"}, DISCUSS_ID: {"choice": "discuss"}})]
            )
        self.assertEqual(code, 0)
        self.assertEqual(self.map_path.read_text(encoding="utf-8"), before)
        self.assertIn("card 42", self.out.getvalue())
        self.assertIn("no token", self.out.getvalue())

    def test_refuses_a_real_run_without_yes(self) -> None:
        code = self.run_main([self.sheet_file({PROCEED_ID: {"choice": "proceed"}})])
        self.assertEqual(code, 1)
        self.assertIn("owner-approved", self.err.getvalue())
        self.assertIn("--yes", self.err.getvalue())
        self.assertEqual(self.fizzy.calls, [])


class SkipReportTests(ChoicesTestCase):
    def test_unknown_ids_are_reported_and_skipped(self) -> None:
        code = self.sync_main(
            [self.sheet_file({"not-a-real-id": {"choice": "proceed"}, PLAIN_ID: {"choice": "proceed"}})]
        )
        self.assertEqual(code, 0)
        self.assertIn("unknown initiative id", self.out.getvalue())
        self.assertIn("not-a-real-id", self.out.getvalue())
        self.assertEqual(list(json.loads(self.map_path.read_text(encoding="utf-8"))), [PLAIN_ID])

    def test_hostile_proto_key_refuses_and_creates_nothing(self) -> None:
        path = self.dir / "proto.json"
        path.write_text('{"version": 1, "entries": {"__proto__": {"choice": "proceed"}}}', encoding="utf-8")
        self.assertEqual(self.run_main(["--dry-run", str(path)]), 1)
        self.assertIn("initiative id", self.err.getvalue())
        self.assertEqual(self.fizzy.calls, [])

    def test_lone_surrogate_note_makes_no_post_on_a_real_run(self) -> None:
        path = self.sheet_file({PROCEED_ID: {"choice": "proceed", "note": "bad \ud800 text"}})
        self.assertEqual(self.sync_main([path]), 1)
        self.assertEqual(self.fizzy.calls, [])
        self.assertEqual(json.loads(self.map_path.read_text(encoding="utf-8")), {})

    def test_unknown_choice_refuses_the_whole_sheet(self) -> None:
        code = self.sync_main([self.sheet_file({PROCEED_ID: {"choice": "proceed"}, PLAIN_ID: {"choice": "maybe"}})])
        self.assertEqual(code, 1)
        self.assertEqual(self.fizzy.calls, [])


# --- errors and redaction ----------------------------------------------------------


class FakeResponse:
    def __init__(self, status: int, headers: dict | None = None, body: bytes = b"") -> None:
        self.status = status
        self.headers = headers or {}
        self._body = body

    def read(self) -> bytes:
        return self._body

    def __enter__(self) -> "FakeResponse":
        return self

    def __exit__(self, *exc) -> None:
        return None


def http_error(code: int, body: bytes = b"") -> urllib.error.HTTPError:
    return urllib.error.HTTPError("https://unused.example/", code, "msg", {}, io.BytesIO(body))


class ApiTests(ChoicesTestCase):
    def setUp(self) -> None:
        super().setUp()
        patch = mock.patch.object(cf, "api", REAL_API)
        patch.start()
        self.addCleanup(patch.stop)

    def test_429_is_retried_once_with_the_same_idempotency_key(self) -> None:
        responses = [http_error(429), FakeResponse(201, {"Location": "/x/cards/9"})]
        seen: list = []

        def fake_urlopen(req, timeout=None):
            seen.append((req.get_method(), req.get_header("Idempotency-key")))
            item = responses.pop(0)
            if isinstance(item, Exception):
                raise item
            return item

        with mock.patch("urllib.request.urlopen", fake_urlopen):
            status, _, _ = REAL_API("POST", f"/{ACCOUNT}/cards/9/comments", TOKEN, {}, "key-1")
        self.assertEqual(status, 201)
        self.assertEqual(seen, [("POST", "key-1"), ("POST", "key-1")])

    def test_second_5xx_fails_cleanly(self) -> None:
        calls = []

        def fake_urlopen(req, timeout=None):
            calls.append(1)
            raise http_error(503)

        with mock.patch("urllib.request.urlopen", fake_urlopen):
            with self.assertRaisesRegex(cf.Fail, "HTTP 503"):
                REAL_API("GET", f"/{ACCOUNT}/cards/9", TOKEN)
        self.assertEqual(len(calls), 2)

    def run_with_status(self, code: int, body: bytes = b"") -> str:
        def refuse(req, timeout=None):
            raise http_error(code, body)

        with mock.patch("urllib.request.urlopen", refuse):
            self.assertEqual(self.sync_main([self.sheet_file({PROCEED_ID: {"choice": "proceed"}})]), 1)
        return self.err.getvalue()

    def test_401_says_the_token_was_rejected(self) -> None:
        message = self.run_with_status(401, b'{"error":"invalid_token"}')
        self.assertIn("401", message)
        self.assertIn("FIZZY_API_TOKEN", message)

    def test_403_insufficient_scope_says_the_token_needs_write_access(self) -> None:
        message = self.run_with_status(403, b'{"error":"insufficient_scope"}')
        self.assertIn("insufficient_scope", message)
        self.assertIn("write", message)

    def test_422_names_the_fields(self) -> None:
        message = self.run_with_status(422, b'{"title":["can\'t be blank"]}')
        self.assertIn("title", message)
        self.assertIn("can't be blank", message)

    def test_errors_never_print_token_account_board_or_urls(self) -> None:
        body = f'{{"error":"{ACCOUNT} {BOARD} {TOKEN} https://app.fizzy.do/{ACCOUNT}/boards/{BOARD}"}}'.encode()
        message = self.run_with_status(500, body)
        for secret in (TOKEN, ACCOUNT, BOARD, "https://", "app.fizzy.do"):
            self.assertNotIn(secret, message)
        self.assertIn("error:", message)

    def test_network_errors_are_redacted_too(self) -> None:
        err = urllib.error.URLError(f"host for {ACCOUNT} with {TOKEN}")
        with mock.patch("urllib.request.urlopen", side_effect=err):
            self.assertEqual(self.sync_main([self.sheet_file({PROCEED_ID: {"choice": "proceed"}})]), 1)
        message = self.err.getvalue()
        self.assertNotIn(ACCOUNT, message)
        self.assertNotIn(TOKEN, message)


# --- items from the review: delivery, redaction, tokens, and the mutants that must die ----


class RealApiTestCase(ChoicesTestCase):
    """Runs the real api() against a urlopen stand-in, with the honoured-key state reset."""

    def setUp(self) -> None:
        super().setUp()
        patch = mock.patch.object(cf, "api", REAL_API)
        patch.start()
        self.addCleanup(patch.stop)
        cf._KEY_HONORED[:] = [False]


class Router:
    """A urlopen stand-in. GET and PUT answer from the card's tags; POSTs follow a script.

    A script step is a status code (raised as an HTTP error), an exception to raise, a FakeResponse
    to return, or None for the normal success answer.
    """

    def __init__(self, post_script=(), tags=(), honored: bool = False) -> None:
        self.post_script = list(post_script)
        self.tags = list(tags)
        self.honored = honored
        self.calls: list[tuple[str, str]] = []
        self.post_keys: list[str | None] = []
        self.auth: str | None = None

    def posts(self, tail: str = "") -> list[tuple[str, str]]:
        return [c for c in self.calls if c[0] == "POST" and c[1].endswith(tail)]

    def __call__(self, req, timeout=None):
        method = req.get_method()
        path = req.full_url[len(cf.BASE):]
        self.calls.append((method, path))
        self.auth = req.get_header("Authorization")
        if method == "GET":
            headers = {"Idempotency-Key-Honored": "?1"} if self.honored else {}
            return FakeResponse(200, headers, json.dumps({"number": 42, "tags": self.tags}).encode())
        if method == "PUT":
            return FakeResponse(200, {}, b"{}")
        self.post_keys.append(req.get_header("Idempotency-key"))
        step = self.post_script.pop(0) if self.post_script else None
        if isinstance(step, int):
            raise http_error(step)
        if isinstance(step, BaseException):
            raise step
        if isinstance(step, FakeResponse):
            return step
        return FakeResponse(201, {"Location": f"/{ACCOUNT}/cards/101"}, b"{}")


class DeliveryTests(RealApiTestCase):
    """Item 1 and 4: a write whose answer was lost is not sent again unless the server keeps keys."""

    def test_502_on_create_makes_one_post_and_fails_clearly(self) -> None:
        router = Router(post_script=[502])
        with mock.patch("urllib.request.urlopen", router):
            code = self.sync_main([self.sheet_file({PROCEED_ID: {"choice": "proceed"}})])
        self.assertEqual(code, 1)
        self.assertEqual(len(router.posts("/cards")), 1)
        self.assertIn("may have gone through", self.err.getvalue())

    def test_502_on_toggle_makes_one_post_and_names_the_card(self) -> None:
        self.write_map({DISCUSS_ID: {"card_number": 42, "note_sha": ""}})
        router = Router(post_script=[502], tags=())
        with mock.patch("urllib.request.urlopen", router):
            code = self.sync_main([self.sheet_file({DISCUSS_ID: {"choice": "discuss"}})])
        self.assertEqual(code, 1)
        self.assertEqual(len(router.posts("/taggings")), 1)
        self.assertIn("check card 42", self.err.getvalue())

    def test_502_on_comment_makes_one_post_and_names_the_card(self) -> None:
        self.write_map({PROCEED_ID: {"card_number": 42, "note_sha": digest("old")}})
        router = Router(post_script=[502], tags=("choice-proceed", "project-room"))
        with mock.patch("urllib.request.urlopen", router):
            code = self.sync_main([self.sheet_file({PROCEED_ID: {"choice": "proceed", "note": "new"}})])
        self.assertEqual(code, 1)
        self.assertEqual(len(router.posts("/comments")), 1)
        self.assertIn("check card 42", self.err.getvalue())

    def test_502_is_retried_only_when_the_server_said_it_keeps_keys(self) -> None:
        self.write_map({DISCUSS_ID: {"card_number": 42, "note_sha": ""}})
        router = Router(post_script=[502], tags=(), honored=True)
        with mock.patch("urllib.request.urlopen", router):
            code = self.sync_main([self.sheet_file({DISCUSS_ID: {"choice": "discuss"}})])
        self.assertEqual(code, 0)
        self.assertEqual(len(router.posts("/taggings")), 3)  # one failed, its retry, and the second toggle
        self.assertEqual(router.post_keys[0], router.post_keys[1])

    def test_429_is_still_retried_without_the_header(self) -> None:
        self.write_map({DISCUSS_ID: {"card_number": 42, "note_sha": ""}})
        router = Router(post_script=[429], tags=())
        with mock.patch("urllib.request.urlopen", router):
            code = self.sync_main([self.sheet_file({DISCUSS_ID: {"choice": "discuss"}})])
        self.assertEqual(code, 0)
        self.assertEqual(len(router.posts("/taggings")), 3)

    def test_non_json_success_on_create_says_the_card_may_already_exist(self) -> None:
        router = Router(post_script=[FakeResponse(201, {"Location": f"/{ACCOUNT}/cards/101"}, b"<html>ok</html>")])
        with mock.patch("urllib.request.urlopen", router):
            code = self.sync_main([self.sheet_file({PROCEED_ID: {"choice": "proceed"}})])
        self.assertEqual(code, 1)
        self.assertEqual(len(router.posts("/cards")), 1)
        self.assertIn("may already exist", self.err.getvalue())

    def test_a_success_without_the_header_stops_trusting_kept_keys(self) -> None:
        # The GET says keys are kept; the first toggle succeeds without the header, so the second
        # toggle's 502 must not be resent.
        self.write_map({DISCUSS_ID: {"card_number": 42, "note_sha": ""}})
        router = Router(post_script=[None, 502], tags=(), honored=True)
        with mock.patch("urllib.request.urlopen", router):
            code = self.sync_main([self.sheet_file({DISCUSS_ID: {"choice": "discuss"}})])
        self.assertEqual(code, 1)
        self.assertEqual(len(router.posts("/taggings")), 2)
        self.assertIn("check card 42", self.err.getvalue())

    def test_a_map_write_failure_after_create_names_the_card(self) -> None:
        router = Router()
        with mock.patch("urllib.request.urlopen", router), \
                mock.patch.object(cf, "save_map", side_effect=OSError("disk full")):
            code = self.sync_main([self.sheet_file({PROCEED_ID: {"choice": "proceed"}})])
        self.assertEqual(code, 1)
        self.assertIn("card 101", self.err.getvalue())
        # The entry it prints is one the next run accepts: pasted into the map, it loads and maps the card.
        printed = re.search(r'(\{"[^"]+": \{[^{}]*\}\})', self.err.getvalue())
        self.assertIsNotNone(printed, self.err.getvalue())
        self.map_path.write_text(printed.group(1), encoding="utf-8")
        self.assertEqual(cf.load_map()[PROCEED_ID]["card_number"], 101)

    def test_timeout_on_create_says_the_card_may_already_exist(self) -> None:
        router = Router(post_script=[urllib.error.URLError("timed out")])
        with mock.patch("urllib.request.urlopen", router):
            code = self.sync_main([self.sheet_file({PROCEED_ID: {"choice": "proceed"}})])
        self.assertEqual(code, 1)
        self.assertEqual(len(router.posts("/cards")), 1)
        self.assertIn("may already exist", self.err.getvalue())
        self.assertIn("check the board before re-running", self.err.getvalue())


class TokenTests(RealApiTestCase):
    """Item 3: a token with a stray carriage return is stripped, and never printed in a failure."""

    def test_a_token_with_a_trailing_return_is_stripped(self) -> None:
        router = Router()
        with mock.patch.dict(os.environ, {"FIZZY_API_TOKEN": TOKEN + "\r"}), mock.patch(
            "urllib.request.urlopen", router
        ):
            code = self.sync_main([self.sheet_file({PROCEED_ID: {"choice": "proceed"}})])
        self.assertEqual(code, 0)
        self.assertEqual(router.auth, f"Bearer {TOKEN}")

    def test_a_bad_header_error_never_prints_the_token(self) -> None:
        def bad_header(req, timeout=None):
            raise ValueError(f"Invalid header value b'Bearer {TOKEN}\\r'")

        with mock.patch("urllib.request.urlopen", bad_header):
            with self.assertRaises(cf.Fail) as caught:
                REAL_API("GET", f"/{ACCOUNT}/cards/9", TOKEN + "\r")
        self.assertNotIn(TOKEN, str(caught.exception))

    def test_a_dropped_connection_is_a_clean_failure(self) -> None:
        def dropped(req, timeout=None):
            raise http.client.RemoteDisconnected("gone")

        with mock.patch("urllib.request.urlopen", dropped):
            with self.assertRaises(cf.Fail):
                REAL_API("GET", f"/{ACCOUNT}/cards/9", TOKEN)


class MutantKillerTests(RealApiTestCase):
    """Item 6: each test fails when one named piece of the code is removed or moved."""

    def test_urls_in_error_bodies_are_redacted(self) -> None:  # (A) redact() without its URL rule
        def refuse(req, timeout=None):
            raise http_error(400, b"see https://example.com/private/path for details")

        with mock.patch("urllib.request.urlopen", refuse):
            self.assertEqual(self.sync_main([self.sheet_file({PROCEED_ID: {"choice": "proceed"}})]), 1)
        self.assertNotIn("https://", self.err.getvalue())
        self.assertIn("<url>", self.err.getvalue())

    def test_a_failed_comment_keeps_the_old_note_digest(self) -> None:  # (B) map saved before the comment
        self.write_map({PROCEED_ID: {"card_number": 42, "note_sha": digest("old")}})
        router = Router(post_script=[502], tags=("choice-proceed", "project-room"))
        with mock.patch("urllib.request.urlopen", router):
            self.assertEqual(self.sync_main([self.sheet_file({PROCEED_ID: {"choice": "proceed", "note": "new"}})]), 1)
        saved = json.loads(self.map_path.read_text(encoding="utf-8"))
        self.assertEqual(saved[PROCEED_ID]["note_sha"], digest("old"))

    def test_not_now_comments_before_the_tag_toggles(self) -> None:  # (C) comment moved after the toggles
        self.fizzy_fake_for_mutants()
        self.fizzy.fail_on = "/taggings"
        self.fizzy.seed(42, "x", ("choice-proceed", "project-room"))
        self.write_map({NOT_NOW_ID: {"card_number": 42, "note_sha": ""}})
        self.sync_main([self.sheet_file({NOT_NOW_ID: {"choice": "not-now"}})])
        self.assertEqual(self.fizzy.cards[42]["comments"], ["<p>Client marked Not now</p>"])

    def test_a_cleared_note_adds_no_comment(self) -> None:  # (D) note_changed without the bool(note) guard
        self.fizzy_fake_for_mutants()
        self.fizzy.seed(42, "x", ("choice-proceed", "project-room"))
        self.write_map({PROCEED_ID: {"card_number": 42, "note_sha": digest("old")}})
        self.assertEqual(self.sync_main([self.sheet_file({PROCEED_ID: {"choice": "proceed"}})]), 0)
        self.assertEqual(self.fizzy.cards[42]["comments"], [])

    def test_a_boolean_version_is_refused(self) -> None:  # (E) version: true accepted
        with self.assertRaises(cf.Fail):
            cf.check_sheet({"version": True, "entries": {}}, cf.load_catalogue())

    def test_a_create_without_a_location_is_refused_and_recorded_nowhere(self) -> None:  # (F)
        self.fizzy_fake_for_mutants()
        self.fizzy.omit_location = True
        self.assertEqual(self.sync_main([self.sheet_file({PROCEED_ID: {"choice": "proceed"}})]), 1)
        self.assertIn("Location", self.err.getvalue())
        self.assertEqual(json.loads(self.map_path.read_text(encoding="utf-8")), {})

    def fizzy_fake_for_mutants(self) -> None:
        patch = mock.patch.object(cf, "api", self.fake_api)
        patch.start()
        self.addCleanup(patch.stop)

    def setUp(self) -> None:
        super().setUp()
        self.fake_api = FakeFizzy()
        self.fizzy = self.fake_api


if __name__ == "__main__":
    unittest.main()
