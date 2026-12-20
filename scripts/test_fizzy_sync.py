"""Offline tests for scripts/fizzy_sync.py, focused on the --no-comment path.

Run with `python3 -m unittest discover -s scripts -p 'test_*.py'` (wired into `just check`).
No network and no gh: Fizzy's api(), gh() and the issue lookups are replaced with fakes, and the
map file is redirected to a temporary directory.
"""

from __future__ import annotations

import io
import json
import os
import tempfile
import unittest
from contextlib import redirect_stderr, redirect_stdout
from pathlib import Path
from unittest import mock

import fizzy_sync


class FakeGh:
    """Records every gh call; answers the issue lookups the script makes."""

    def __init__(self, open_numbers: list[int]) -> None:
        self.open_numbers = open_numbers
        self.calls: list[list[str]] = []

    def __call__(self, args: list[str]) -> str:
        self.calls.append(list(args))
        if args[:2] == ["issue", "list"]:
            return json.dumps([{"number": n} for n in self.open_numbers])
        if args[:2] == ["issue", "view"]:
            number = int(args[2])
            return json.dumps(
                {
                    "number": number,
                    "title": f"Issue {number}",
                    "body": "body",
                    "url": f"https://github.com/example/example/issues/{number}",
                }
            )
        return ""

    def comment_calls(self) -> list[list[str]]:
        return [c for c in self.calls if c[:2] == ["issue", "comment"]]


class FakeFizzy:
    """Answers the card-create POST with a Location header carrying an incrementing card number."""

    def __init__(self, first_card: int = 100) -> None:
        self.next_card = first_card
        self.posts: list[str] = []

    def __call__(self, method, path, token, payload=None):
        self.posts.append(f"{method} {path}")
        card = self.next_card
        self.next_card += 1
        return 201, {"Location": f"/acct/cards/{card}"}, None


class NoCommentTests(unittest.TestCase):
    def setUp(self) -> None:
        self._tmp = tempfile.TemporaryDirectory()
        self.map_path = Path(self._tmp.name) / ".fizzy-map.json"
        patches = [mock.patch.object(fizzy_sync, "MAP_PATH", self.map_path)]
        for p in patches:
            p.start()
            self.addCleanup(p.stop)
        self.out = io.StringIO()

    def tearDown(self) -> None:
        self._tmp.cleanup()

    def _run(self, fn, *args):
        with redirect_stdout(self.out), redirect_stderr(io.StringIO()):
            return fn(*args)

    def test_push_no_comment_creates_card_and_skips_github_comment(self) -> None:
        gh = FakeGh(open_numbers=[])
        fizzy = FakeFizzy(first_card=42)
        with mock.patch.object(fizzy_sync, "gh", gh), mock.patch.object(fizzy_sync, "api", fizzy):
            self._run(fizzy_sync.push_one, 7, {}, "tok", "acct", "board", False, False)

        self.assertEqual(gh.comment_calls(), [])
        self.assertEqual(fizzy.posts, ["POST /acct/boards/board/cards"])
        self.assertEqual(json.loads(self.map_path.read_text()), {"7": {"card_number": 42}})
        self.assertIn("card 42 created (no GitHub comment)", self.out.getvalue())

    def test_push_with_comment_still_comments_on_the_issue(self) -> None:
        gh = FakeGh(open_numbers=[])
        fizzy = FakeFizzy(first_card=43)
        with mock.patch.object(fizzy_sync, "gh", gh), mock.patch.object(fizzy_sync, "api", fizzy):
            self._run(fizzy_sync.push_one, 8, {}, "tok", "acct", "board", False, True)

        self.assertEqual(len(gh.comment_calls()), 1)
        self.assertEqual(gh.comment_calls()[0][2], "8")

    def test_sync_no_comment_mirrors_every_open_issue_without_commenting(self) -> None:
        gh = FakeGh(open_numbers=[1, 2, 3])
        fizzy = FakeFizzy(first_card=10)
        mapping = {"2": {"card_number": 5}}  # already mirrored: must be skipped
        with mock.patch.object(fizzy_sync, "gh", gh), mock.patch.object(fizzy_sync, "api", fizzy):
            self._run(fizzy_sync.sync, mapping, "tok", "acct", "board", False, False)

        self.assertEqual(gh.comment_calls(), [])
        self.assertEqual(len(fizzy.posts), 2)  # issues 1 and 3
        self.assertEqual(
            json.loads(self.map_path.read_text()),
            {"1": {"card_number": 10}, "2": {"card_number": 5}, "3": {"card_number": 11}},
        )

    def test_dry_run_no_comment_writes_nothing_and_calls_no_fizzy_api(self) -> None:
        gh = FakeGh(open_numbers=[4])
        fizzy = mock.Mock(side_effect=AssertionError("dry-run must not call Fizzy"))
        with mock.patch.object(fizzy_sync, "gh", gh), mock.patch.object(fizzy_sync, "api", fizzy):
            self._run(fizzy_sync.sync, {}, "", "acct", "board", True, False)

        fizzy.assert_not_called()
        self.assertEqual(gh.comment_calls(), [])
        self.assertFalse(self.map_path.exists())
        self.assertIn("(no GitHub comment)", self.out.getvalue())

    def test_main_sync_no_comment_dry_run_needs_no_token(self) -> None:
        gh = FakeGh(open_numbers=[])
        env = {"FIZZY_ACCOUNT": "acct", "FIZZY_BOARD": "board"}
        with mock.patch.dict(os.environ, env, clear=False), mock.patch.object(
            fizzy_sync, "gh", gh
        ):
            os.environ.pop("FIZZY_API_TOKEN", None)
            with redirect_stdout(self.out):
                rc = fizzy_sync.main(["sync", "--no-comment", "--dry-run"])
        self.assertEqual(rc, 0)

    def test_main_sync_no_comment_without_token_fails_cleanly(self) -> None:
        env = {"FIZZY_ACCOUNT": "acct", "FIZZY_BOARD": "board", "FIZZY_API_TOKEN": ""}
        err = io.StringIO()
        with mock.patch.dict(os.environ, env, clear=False), redirect_stderr(err):
            rc = fizzy_sync.main(["sync", "--no-comment"])
        self.assertEqual(rc, 1)
        self.assertIn("missing FIZZY_API_TOKEN", err.getvalue())
        self.assertNotIn("Traceback", err.getvalue())


if __name__ == "__main__":
    unittest.main()
