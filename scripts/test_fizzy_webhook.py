"""Offline tests for scripts/fizzy_webhook.py. No network beyond 127.0.0.1 and no real gh:
gh is a fake that records calls, and the map and log files live in a temporary directory.
"""

from __future__ import annotations

import hashlib
import hmac
import json
import tempfile
import threading
import unittest
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone
from http.server import ThreadingHTTPServer
from pathlib import Path

import fizzy_webhook as fw

SECRET = "test-secret"
BOARD = "b0ard"
ACCOUNT = "9990001"
NOW = datetime(2026, 12, 19, 12, 0, tzinfo=timezone.utc)
STAMP = NOW.strftime("%Y-%m-%dT%H:%M:%SZ")


def sign(body: bytes, secret: str = SECRET) -> str:
    return hmac.new(secret.encode(), body, hashlib.sha256).hexdigest()


def card_event(action: str, number: int = 66, event_id: str = "e1", **card) -> dict:
    eventable = {"number": number, "title": f"#4 Synthetic shop dataset", **card}
    return {
        "id": event_id,
        "action": action,
        "created_at": STAMP,
        "eventable": eventable,
        "board": {"id": BOARD, "url": f"https://app.fizzy.do/{ACCOUNT}/boards/{BOARD}"},
        "creator": {"name": "Someone", "email_address": "someone@example.com"},
    }


def comment_event(text: str, card_number: int = 66, event_id: str = "c1") -> dict:
    return {
        "id": event_id,
        "action": "comment_created",
        "created_at": STAMP,
        "eventable": {
            "body": {"plain_text": text, "html": f"<div>{text}</div>"},
            "card": {"id": "x", "url": f"https://app.fizzy.do/{ACCOUNT}/cards/{card_number}"},
        },
        "board": {"id": BOARD, "url": f"https://app.fizzy.do/{ACCOUNT}/boards/{BOARD}"},
        "creator": {"name": "Someone"},
    }


class FakeGh:
    def __init__(self, labels: list[str] | None = None, fail_on: str | None = None) -> None:
        self.labels = labels or []
        self.fail_on = fail_on
        self.calls: list[list[str]] = []

    def __call__(self, args: list[str]) -> str:
        self.calls.append(list(args))
        if self.fail_on and args[:2] == self.fail_on.split():
            raise RuntimeError("gh failed")
        if args[:2] == ["issue", "view"]:
            return json.dumps({"labels": [{"name": n} for n in self.labels]})
        return ""


class Base(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = Path(tempfile.mkdtemp())
        self.map_path = self.tmp / "map.json"
        self.map_path.write_text(json.dumps({"4": {"card_number": 66}, "7": {"card_number": 69}}))
        self.log_path = self.tmp / "log.jsonl"
        self.gh = FakeGh()

    def receiver(self, **kw) -> fw.Receiver:
        return fw.Receiver(SECRET, ACCOUNT, BOARD, gh=kw.pop("gh", self.gh), log_path=self.log_path,
                           map_path=self.map_path, now=lambda: NOW, echo=False, **kw)

    def records(self) -> list[dict]:
        return [json.loads(line) for line in self.log_path.read_text().splitlines()]


class VerifyTests(unittest.TestCase):
    def test_signature_accepts_hex_hmac_of_body(self) -> None:
        body = b'{"a":1}'
        self.assertTrue(fw.signature_ok(SECRET, body, sign(body)))
        self.assertTrue(fw.signature_ok(SECRET, body, sign(body).upper()))

    def test_signature_rejects_tampering_wrong_secret_and_missing(self) -> None:
        body = b'{"a":1}'
        self.assertFalse(fw.signature_ok(SECRET, b'{"a":2}', sign(body)))
        self.assertFalse(fw.signature_ok(SECRET, body, sign(body, "other")))
        self.assertFalse(fw.signature_ok(SECRET, body, None))
        self.assertFalse(fw.signature_ok("", body, sign(body, "")))

    def test_timestamp_window(self) -> None:
        self.assertTrue(fw.timestamp_ok(STAMP, NOW))
        self.assertTrue(fw.timestamp_ok("2026-12-19T12:04:00.123Z", NOW))
        self.assertFalse(fw.timestamp_ok((NOW - timedelta(minutes=6)).isoformat(), NOW))
        self.assertFalse(fw.timestamp_ok(None, NOW))
        self.assertFalse(fw.timestamp_ok("yesterday", NOW))


class MappingTests(unittest.TestCase):
    def test_card_number_from_map_then_title(self) -> None:
        cards = {66: 4}
        self.assertEqual(fw.issue_for_card(card_event("card_closed", 66), cards), 4)
        self.assertEqual(fw.issue_for_card(card_event("card_closed", 99), cards), 4)  # title "#4 …"
        unknown = card_event("card_closed", 99)
        unknown["eventable"]["title"] = "No prefix"
        self.assertIsNone(fw.issue_for_card(unknown, cards))

    def test_comment_card_number_comes_from_the_card_url(self) -> None:
        self.assertEqual(fw.issue_for_card(comment_event("hi", 69), {69: 7}), 7)
        self.assertIsNone(fw.issue_for_card(comment_event("hi", 70), {69: 7}))

    def test_board_must_match(self) -> None:
        self.assertTrue(fw.board_matches(card_event("card_closed"), BOARD))
        other = card_event("card_closed")
        other["board"] = {"id": "zzz", "url": f"https://app.fizzy.do/{ACCOUNT}/boards/zzz"}
        self.assertFalse(fw.board_matches(other, BOARD))


class PlanTests(unittest.TestCase):
    def test_status_actions(self) -> None:
        self.assertEqual(fw.plan(card_event("card_closed"), 4, ACCOUNT), [["issue", "close", "4", "--reason", "completed"]])
        self.assertEqual(fw.plan(card_event("card_reopened"), 4, ACCOUNT), [["issue", "reopen", "4"]])
        self.assertEqual(fw.plan(card_event("card_postponed"), 4, ACCOUNT), [["label", "fizzy:not-now"]])
        self.assertEqual(fw.plan(card_event("card_auto_postponed"), 4, ACCOUNT), [["label", "fizzy:not-now"]])
        self.assertEqual(fw.plan(card_event("card_sent_back_to_triage"), 4, ACCOUNT), [["label", "fizzy:maybe"]])
        triaged = card_event("card_triaged", column={"name": "In Progress!"})
        self.assertEqual(fw.plan(triaged, 4, ACCOUNT), [["label", "fizzy:in-progress"]])

    def test_actions_that_would_leak_names_write_nothing(self) -> None:
        for action in ("card_published", "card_board_changed", "card_assigned", "card_unassigned", "unknown"):
            self.assertEqual(fw.plan(card_event(action), 4, ACCOUNT), [], action)

    def test_comment_is_quoted_and_sanitized(self) -> None:
        text = f"See https://app.fizzy.do/{ACCOUNT}/cards/66 and mail me@example.com about {ACCOUNT}\nThanks"
        [[*cmd, body]] = fw.plan(comment_event(text), 7, ACCOUNT)
        self.assertEqual(cmd, ["issue", "comment", "7", "--body"])
        self.assertTrue(body.startswith("From the Fizzy board:\n\n> "))
        for leak in ("fizzy.do", ACCOUNT, "me@example.com", "Someone"):
            self.assertNotIn(leak, body)
        self.assertIn("> Thanks", body)

    def test_empty_comment_writes_nothing(self) -> None:
        self.assertEqual(fw.plan(comment_event("   "), 7, ACCOUNT), [])


class LabelTests(unittest.TestCase):
    def test_swaps_fizzy_labels_and_keeps_others(self) -> None:
        gh = FakeGh(labels=["fizzy:maybe", "ready-for-agent"])
        calls = fw.expand_label(4, "fizzy:doing", gh)
        self.assertEqual(calls[0][:3], ["label", "create", "fizzy:doing"])
        self.assertEqual(calls[1], ["issue", "edit", "4", "--add-label", "fizzy:doing", "--remove-label", "fizzy:maybe"])

    def test_no_edit_when_label_already_set(self) -> None:
        calls = fw.expand_label(4, "fizzy:doing", FakeGh(labels=["fizzy:doing"]))
        self.assertEqual([c[:2] for c in calls], [["label", "create"]])


class ReceiverTests(Base):
    def test_accept_rejects_bad_signature_and_stale_timestamp(self) -> None:
        r = self.receiver()
        body = json.dumps(card_event("card_closed")).encode()
        self.assertEqual(r.accept(body, "00", STAMP)[0], 401)
        self.assertEqual(r.accept(body, sign(body), "2026-12-18T00:00:00Z")[0], 400)
        self.assertTrue(r.jobs.empty())

    def test_duplicate_delivery_is_applied_once(self) -> None:
        r = self.receiver()
        body = json.dumps(card_event("card_closed")).encode()
        self.assertEqual(r.accept(body, sign(body), STAMP), (202, "queued"))
        self.assertEqual(r.accept(body, sign(body), STAMP), (200, "duplicate"))
        self.assertEqual(r.jobs.qsize(), 1)

    def test_handle_closes_issue_and_logs_without_names(self) -> None:
        r = self.receiver()
        r.handle(card_event("card_closed"))
        self.assertEqual(self.gh.calls, [["issue", "close", "4", "--reason", "completed"]])
        [record] = self.records()
        self.assertEqual((record["outcome"], record["issue"]), ("applied", 4))
        self.assertNotIn("Someone", self.log_path.read_text())

    def test_applied_ids_survive_a_restart(self) -> None:
        self.receiver().handle(card_event("card_closed", event_id="keep"))
        self.assertIn("keep", self.receiver().seen)

    def test_dry_run_writes_nothing(self) -> None:
        r = self.receiver(dry_run=True)
        r.handle(card_event("card_closed"))
        self.assertEqual(self.gh.calls, [])
        self.assertEqual(self.records()[0]["outcome"], "dry-run")

    def test_other_board_and_unknown_card_are_ignored(self) -> None:
        r = self.receiver()
        other = card_event("card_closed")
        other["board"] = {"id": "zzz", "url": "https://app.fizzy.do/1/boards/zzz"}
        r.handle(other)
        stray = card_event("card_closed", number=500)
        stray["eventable"]["title"] = "Not an issue card"
        r.handle(stray)
        self.assertEqual(self.gh.calls, [])
        self.assertEqual([x["reason"] for x in self.records()], ["other board", "no issue for card"])

    def test_failed_write_is_logged_and_can_be_redelivered(self) -> None:
        r = self.receiver(gh=FakeGh(fail_on="issue close"))
        event = card_event("card_closed", event_id="retry")
        r.seen.add("retry")
        r.handle(event)
        self.assertEqual(self.records()[0]["outcome"], "failed")
        self.assertNotIn("retry", r.seen)


class HttpTests(Base):
    def test_round_trip_over_http(self) -> None:
        r = self.receiver()
        server = ThreadingHTTPServer(("127.0.0.1", 0), fw.make_handler(r))
        threading.Thread(target=server.serve_forever, daemon=True).start()
        self.addCleanup(server.server_close)
        self.addCleanup(server.shutdown)
        url = f"http://127.0.0.1:{server.server_port}"
        body = json.dumps(card_event("card_reopened")).encode()

        def post(path: str, signature: str) -> int:
            req = urllib.request.Request(url + path, data=body, method="POST", headers={
                "Content-Type": "application/json", "X-Webhook-Signature": signature, "X-Webhook-Timestamp": STAMP})
            try:
                with urllib.request.urlopen(req, timeout=5) as resp:
                    return resp.status
            except urllib.error.HTTPError as error:
                with error:
                    return error.code

        self.assertEqual(post("/fizzy", "bad"), 401)
        self.assertEqual(post("/elsewhere", sign(body)), 404)
        self.assertEqual(post("/fizzy", sign(body)), 202)
        r.handle(r.jobs.get_nowait())
        self.assertEqual(self.gh.calls, [["issue", "reopen", "4"]])


if __name__ == "__main__":
    unittest.main()
