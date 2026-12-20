"""Tests for scripts/project_snapshot.py: the public projection must hold no private field."""

from __future__ import annotations

import json
import tempfile
import unittest
from io import StringIO
from pathlib import Path
from contextlib import redirect_stderr, redirect_stdout

import project_snapshot as ps

# Built from parts so this file never contains a personal path or an address for the leak scan to find.
SEP = "/"
USERS_ROOT = SEP + "Users" + SEP + "someone" + SEP + "code"
HOME_ROOT = SEP + "home" + SEP + "someone" + SEP + "work"
MAIL = "someone" + "@" + "example.com"

PRIVATE_KEYS = ("author", "prompt", "files", "session", "file_hashes", "confidence", "description", "edits")


def graph_fixture() -> dict:
    """A graph with private metadata on every node, a deleted node and a deleted edge."""
    return {
        "version": "0.1",
        "tags": [],
        "themes": [],
        "nodes": {
            "aaa": {
                "change_id": "aaa",
                "node_type": "goal",
                "title": f"Marketing kickstart for {USERS_ROOT}{SEP}holms ({MAIL})",
                "status": "active",
                "created_at": "2026-12-19T22:00:00.123456-07:00",
                "updated_at": "2026-12-20T01:00:00-07:00",
                "author": "Christopher Chalcraft",
                "description": "private description",
                "metadata": {
                    "branch": "content/market-research",
                    "prompt": "my private prompt",
                    "files": ["secret/file.md"],
                    "file_hashes": {"x": "y"},
                    "session": "sess-123",
                    "confidence": 90,
                },
            },
            "bbb": {
                "change_id": "bbb",
                "node_type": "option",
                "title": "Use free tools",
                "status": "completed",
                "created_at": "2026-12-19T22:01:00Z",
                "author": "Christopher Chalcraft",
                "metadata": {"commit": "21cb560aebf0036e6d361939dbee9524346d25f906300e2c56a2fabeee5dda5d"},
            },
            "ccc": {
                "change_id": "ccc",
                "node_type": "decision",
                "title": "Choose free tools",
                "status": "completed",
                "created_at": "2026-12-19T22:02:00Z",
                "metadata": {"commit": "816b684", "session": "s"},
            },
            "ddd": {
                "change_id": "ddd",
                "node_type": "action",
                "title": "Deleted node",
                "status": "completed",
                "created_at": "2026-12-19T22:03:00Z",
                "deleted_at": "2026-12-19T23:00:00Z",
            },
            "eee": {
                "change_id": "eee",
                "node_type": "outcome",
                "title": "Commit not hex",
                "status": "completed",
                "created_at": "2026-12-19T22:04:00Z",
                "metadata": {"commit": "not-a-hash"},
            },
        },
        "edges": {
            "e1": {
                "edge_id": "e1",
                "from_change_id": "aaa",
                "to_change_id": "bbb",
                "edge_type": "leads_to",
                "rationale": f"Reads {HOME_ROOT}{SEP}notes.txt and {MAIL}",
                "created_at": "2026-12-19T22:05:00Z",
                "author": "Christopher Chalcraft",
            },
            "e2": {
                "edge_id": "e2",
                "from_change_id": "bbb",
                "to_change_id": "ccc",
                "edge_type": "chosen",
                "rationale": "free and enough",
                "created_at": "2026-12-19T22:06:00Z",
            },
            "e3": {
                "edge_id": "e3",
                "from_change_id": "ccc",
                "to_change_id": "ddd",
                "edge_type": "leads_to",
                "created_at": "2026-12-19T22:07:00Z",
            },
            "e4": {
                "edge_id": "e4",
                "from_change_id": "ccc",
                "to_change_id": "eee",
                "edge_type": "leads_to",
                "deleted_at": "2026-12-19T23:30:00Z",
                "created_at": "2026-12-19T22:08:00Z",
            },
        },
    }


def github_fixture() -> dict:
    return {
        "issues": [
            {
                "number": 5,
                "title": f"Prototype: CVSE board, see {USERS_ROOT}{SEP}notes",
                "state": "OPEN",
                "labels": [{"id": "LA_1", "name": "enhancement", "description": "New feature", "color": "a2eeef"}],
                "createdAt": "2026-12-18T10:00:00Z",
                "closedAt": None,
            },
            {
                "number": 9,
                "title": "Marketing kickstart: plan",
                "state": "CLOSED",
                "labels": [],
                "createdAt": "2026-12-18T11:00:00Z",
                "closedAt": "2026-12-20T10:00:00-07:00",
            },
        ],
        "prs": [
            {
                "number": 20,
                "title": f"Add plan for {HOME_ROOT}{SEP}x",
                "state": "MERGED",
                "labels": [],
                "createdAt": "2026-12-19T11:00:00Z",
                "closedAt": "2026-12-19T12:00:00Z",
                "mergedAt": "2026-12-19T12:00:00Z",
            },
        ],
    }


class SnapshotTest(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = Path(tempfile.mkdtemp(prefix="project-snapshot-test-"))
        self.graph = self.tmp / "graph.json"
        self.github = self.tmp / "github.json"
        self.out = self.tmp / "snapshot.json"
        self.graph.write_text(json.dumps(graph_fixture()), encoding="utf-8")
        self.github.write_text(json.dumps(github_fixture()), encoding="utf-8")

    def run_script(self, *extra: str) -> int:
        args = ["--graph", str(self.graph), "--github-json", str(self.github), "--out", str(self.out), *extra]
        with redirect_stdout(StringIO()):
            return ps.main(args)

    def snapshot(self) -> dict:
        return json.loads(self.out.read_text(encoding="utf-8"))

    def test_no_private_field_or_personal_path_survives(self) -> None:
        self.assertEqual(self.run_script(), 0)
        text = self.out.read_text(encoding="utf-8")
        for key in PRIVATE_KEYS:
            self.assertNotIn(f'"{key}"', text)
        self.assertNotIn("Christopher", text)
        self.assertNotIn("secret/file.md", text)
        self.assertNotIn("sess-123", text)
        self.assertNotIn(MAIL, text)
        self.assertNotIn(SEP + "Users" + SEP, text)
        self.assertNotIn(SEP + "home" + SEP, text)

    def test_top_level_keys_are_the_contract(self) -> None:
        self.run_script()
        self.assertEqual(sorted(self.snapshot()), ["generated_at", "github", "graph", "source", "version"])
        self.assertEqual(self.snapshot()["version"], 1)
        self.assertEqual(sorted(self.snapshot()["graph"]), ["edges", "nodes"])

    def test_deleted_nodes_and_edges_are_skipped(self) -> None:
        self.run_script()
        graph = self.snapshot()["graph"]
        ids = [node["id"] for node in graph["nodes"]]
        self.assertNotIn("ddd", ids)
        self.assertIn("eee", ids)
        self.assertNotIn(("ccc", "ddd"), [(e["from"], e["to"]) for e in graph["edges"]])
        self.assertNotIn(("ccc", "eee"), [(e["from"], e["to"]) for e in graph["edges"]])
        self.assertEqual(len(graph["edges"]), 2)

    def test_commit_is_kept_only_as_a_short_hash(self) -> None:
        self.run_script()
        nodes = {node["id"]: node for node in self.snapshot()["graph"]["nodes"]}
        self.assertEqual(nodes["bbb"]["commit"], "21cb560")
        self.assertEqual(nodes["ccc"]["commit"], "816b684")
        self.assertNotIn("commit", nodes["eee"])

    def test_every_node_has_a_lane_and_a_utc_time(self) -> None:
        self.run_script()
        nodes = {node["id"]: node for node in self.snapshot()["graph"]["nodes"]}
        self.assertEqual(nodes["aaa"]["created_at"], "2026-12-20T05:00:00Z")
        self.assertEqual(nodes["aaa"]["workstream"], "marketing")
        self.assertIn(nodes["ccc"]["workstream"], ps.WORKSTREAMS)

    def test_github_items_are_projected_to_name_and_state(self) -> None:
        self.run_script()
        items = self.snapshot()["github"]
        self.assertEqual([(i["number"], i["kind"], i["state"]) for i in items], [(5, "issue", "open"), (9, "issue", "closed"), (20, "pr", "merged")])
        self.assertEqual(items[0]["labels"], ["enhancement"])
        self.assertEqual(items[1]["closed_at"], "2026-12-20T17:00:00Z")
        self.assertIsNone(items[0]["closed_at"])
        self.assertEqual(items[2]["merged_at"], "2026-12-19T12:00:00Z")
        self.assertEqual(items[0]["workstream"], "operations")

    def test_rerun_over_the_same_inputs_is_byte_identical(self) -> None:
        self.run_script()
        first = self.out.read_bytes()
        self.run_script()
        self.assertEqual(self.out.read_bytes(), first)

    def test_dry_run_writes_nothing(self) -> None:
        buffer = StringIO()
        with redirect_stdout(buffer):
            code = ps.main(["--graph", str(self.graph), "--github-json", str(self.github), "--out", str(self.out), "--dry-run"])
        self.assertEqual(code, 0)
        self.assertFalse(self.out.exists())
        self.assertIn('"version": 1', buffer.getvalue())

    def test_missing_graph_is_an_error(self) -> None:
        self.graph.unlink()
        with redirect_stdout(StringIO()), redirect_stderr(StringIO()):
            code = ps.main(["--graph", str(self.graph), "--github-json", str(self.github), "--out", str(self.out)])
        self.assertEqual(code, 1)
        self.assertFalse(self.out.exists())


class TranscriptAndEdgeTest(unittest.TestCase):
    """Prompts and replies the transcript import derived must never reach the snapshot."""

    def setUp(self) -> None:
        self.tmp = Path(tempfile.mkdtemp(prefix="project-snapshot-transcript-"))
        self.graph = self.tmp / "graph.json"
        self.github = self.tmp / "github.json"
        self.out = self.tmp / "snapshot.json"
        self.github.write_text(json.dumps(github_fixture()), encoding="utf-8")
        self.raw = graph_fixture()

    def run_script(self) -> tuple[int, str]:
        self.graph.write_text(json.dumps(self.raw), encoding="utf-8")
        errors = StringIO()
        with redirect_stdout(StringIO()), redirect_stderr(errors):
            code = ps.main(["--graph", str(self.graph), "--github-json", str(self.github), "--out", str(self.out)])
        return code, errors.getvalue()

    def snapshot(self) -> dict:
        return json.loads(self.out.read_text(encoding="utf-8"))

    def test_transcript_derived_node_is_skipped_with_its_edges(self) -> None:
        self.raw["nodes"]["tr1"] = {
            "change_id": "tr1",
            "node_type": "goal",
            "title": "1. yes",
            "status": "completed",
            "created_at": "2026-12-19T22:10:00Z",
            "metadata": {"evidence": {"source": "transcript"}},
        }
        self.raw["edges"]["etr"] = {"edge_id": "etr", "from_change_id": "aaa", "to_change_id": "tr1", "edge_type": "leads_to", "created_at": "2026-12-19T22:11:00Z"}
        code, _ = self.run_script()
        self.assertEqual(code, 0)
        ids = [node["id"] for node in self.snapshot()["graph"]["nodes"]]
        self.assertNotIn("tr1", ids)
        self.assertNotIn("1. yes", self.out.read_text(encoding="utf-8"))
        self.assertNotIn("tr1", [edge["to"] for edge in self.snapshot()["graph"]["edges"]])

    def test_node_titled_with_its_own_prompt_is_skipped(self) -> None:
        prompt = "Commit early and often. Commit push PR always, then keep going on the next item"
        self.raw["nodes"]["pr1"] = {
            "change_id": "pr1",
            "node_type": "goal",
            "title": "Commit early and often. Commit push PR always.",
            "status": "completed",
            "created_at": "2026-12-19T22:12:00Z",
            "metadata": {"prompt": prompt},
        }
        self.raw["nodes"]["keep"] = {
            "change_id": "keep",
            "node_type": "goal",
            "title": "Own words about the market",
            "status": "completed",
            "created_at": "2026-12-19T22:13:00Z",
            "metadata": {"prompt": prompt},
        }
        self.run_script()
        ids = [node["id"] for node in self.snapshot()["graph"]["nodes"]]
        self.assertNotIn("pr1", ids)
        self.assertIn("keep", ids)

    def add_goal(self, key: str, title: str, prompt: str) -> None:
        self.raw["nodes"][key] = {
            "change_id": key,
            "node_type": "goal",
            "title": title,
            "status": "completed",
            "created_at": "2026-12-19T22:30:00Z",
            "metadata": {"prompt": prompt},
        }

    def test_short_title_that_prefixes_a_longer_prompt_is_skipped(self) -> None:
        self.add_goal("short", "Commit early and often", "Commit early and often. Commit push PR always, then keep going")
        self.run_script()
        self.assertNotIn("short", [node["id"] for node in self.snapshot()["graph"]["nodes"]])

    def test_double_spaces_do_not_hide_an_echo(self) -> None:
        self.add_goal("spaced", "Commit early  and often. Commit push PR always.", "Commit early and often. Commit push PR always, then keep going")
        self.run_script()
        self.assertNotIn("spaced", [node["id"] for node in self.snapshot()["graph"]["nodes"]])

    def test_a_path_inside_the_prompt_still_matches_the_scrubbed_title(self) -> None:
        self.add_goal("path", f"Read {USERS_ROOT}{SEP}notes and write the summary now", f"Read {USERS_ROOT}{SEP}notes and write the summary now, please")
        self.run_script()
        self.assertNotIn("path", [node["id"] for node in self.snapshot()["graph"]["nodes"]])
        self.assertNotIn(SEP + "Users" + SEP, self.out.read_text(encoding="utf-8"))

    def test_a_tiny_title_is_never_taken_for_an_echo(self) -> None:
        self.add_goal("tiny", "Commit", "Commit early and often, then push the branch and open the pull request")
        self.run_script()
        self.assertIn("tiny", [node["id"] for node in self.snapshot()["graph"]["nodes"]])

    def test_unknown_edge_type_is_skipped_with_a_warning(self) -> None:
        self.raw["edges"]["emy"] = {"edge_id": "emy", "from_change_id": "aaa", "to_change_id": "bbb", "edge_type": "mystery", "created_at": "2026-12-19T22:14:00Z"}
        code, errors = self.run_script()
        self.assertEqual(code, 0)
        self.assertIn("mystery", errors)
        self.assertNotIn("mystery", self.out.read_text(encoding="utf-8"))

    def test_blocks_requires_and_took_from_edges_are_kept(self) -> None:
        for number, edge_type in enumerate(("blocks", "requires", "took_from"), start=1):
            self.raw["edges"][f"x{number}"] = {"edge_id": f"x{number}", "from_change_id": "bbb", "to_change_id": "ccc", "edge_type": edge_type, "created_at": "2026-12-19T22:20:00Z"}
        code, _ = self.run_script()
        self.assertEqual(code, 0)
        types = {edge["type"] for edge in self.snapshot()["graph"]["edges"]}
        self.assertTrue({"blocks", "requires", "took_from"} <= types)

    def test_projected_items_carry_only_whitelisted_keys(self) -> None:
        self.run_script()
        snapshot = self.snapshot()
        for node in snapshot["graph"]["nodes"]:
            self.assertLessEqual(set(node), {"id", "type", "title", "status", "created_at", "workstream", "commit"})
        for edge in snapshot["graph"]["edges"]:
            self.assertLessEqual(set(edge), {"from", "to", "type", "rationale"})
        for item in snapshot["github"]:
            self.assertLessEqual(set(item), {"number", "kind", "title", "state", "labels", "workstream", "created_at", "closed_at", "merged_at"})


class ScrubTest(unittest.TestCase):
    def test_scrub_removes_personal_paths_and_addresses(self) -> None:
        text = ps.scrub(f"see {USERS_ROOT}{SEP}a.md and {HOME_ROOT} then {MAIL}")
        self.assertNotIn(SEP + "Users" + SEP, text)
        self.assertNotIn(SEP + "home" + SEP, text)
        self.assertNotIn(MAIL, text)

    def test_workstream_follows_the_branch_then_the_title(self) -> None:
        self.assertEqual(ps.workstream_of("Anything", "content/market-research"), "marketing")
        self.assertEqual(ps.workstream_of("Competitor spike", ""), "research")
        self.assertEqual(ps.workstream_of("Fizzy sync", ""), "collaboration")
        self.assertEqual(ps.workstream_of("Automation roadmap", ""), "operations")
        self.assertEqual(ps.workstream_of("Test harness", ""), "platform")


if __name__ == "__main__":
    unittest.main()
