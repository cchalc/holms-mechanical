"""Offline tests for scripts/decisions_page.py, run by `just test-scripts`. A small synthetic graph
stands in for .deciduous/graph.json; files go to a temporary directory.
"""

from __future__ import annotations

import io
import json
import re
import tempfile
import unittest
from contextlib import redirect_stdout
from pathlib import Path

import decisions_page as dp

PROMPT = "SECRET-PROMPT verbatim owner words"
AUTHOR = "Pat Example"


def node(cid: str, kind: str, title: str, status: str = "completed", at: str = "2026-12-01T10:00:00Z",
         **extra) -> dict:
    return {"change_id": cid, "node_type": kind, "title": title, "status": status, "created_at": at,
            "updated_at": at, "author": AUTHOR, "metadata": {"prompt": PROMPT, "branch": "main",
            "files": "src/secret.ts", **extra.pop("metadata", {})}, **extra}


def edge(eid: str, src: str, dst: str, kind: str = "leads_to", why: str = "", at: str = "2026-12-01T10:00:00Z",
         **extra) -> dict:
    return {"edge_id": eid, "from_change_id": src, "to_change_id": dst, "edge_type": kind, "rationale": why,
            "created_at": at, "author": AUTHOR, "weight": 1.0, **extra}


def graph() -> dict:
    nodes = [
        node("g1", "goal", "Older goal", "active", "2026-12-01T09:00:00Z"),
        node("o1", "option", "Use plain tables"),
        node("o2", "option", "Use the ontology"),
        node("o3", "option", "An option nobody decided on", "pending"),
        node("d1", "decision", "Model in tables first"),
        node("a1", "action", "Write the data model page", metadata={"commit": "21cb560aebf0036e6d361939dbee95"}),
        node("r1", "outcome", "Pages render", at="2026-12-02T10:00:00Z"),
        node("ob", "observation", "Booking runs on TireConnect"),
        node("x1", "outcome", "A deleted outcome", deleted_at="2026-12-03T00:00:00Z"),
        node("g2", "goal", "Newer goal with *stars* and [brackets]", "pending", "2026-12-05T09:00:00Z"),
        node("a2", "action", "Bad commit value", "pending", metadata={"commit": "not-a-hash; rm -rf"}),
    ]
    edges = [
        edge("e1", "g1", "o1"), edge("e2", "g1", "o2"), edge("e3", "g1", "o3"),
        edge("e4", "o1", "d1", "chosen", "simplest"), edge("e5", "o2", "d1", "rejected", "not documented"),
        edge("e6", "d1", "a1"), edge("e7", "a1", "r1"), edge("e8", "g1", "ob"),
        edge("e9", "a1", "x1"),
        edge("e10", "g1", "r1", deleted_at="2026-12-03T00:00:00Z"),
        edge("e11", "g2", "a2"),
    ]
    return {"version": 1, "nodes": {n["change_id"]: n for n in nodes},
            "edges": {e["edge_id"]: e for e in edges}, "tags": {}, "themes": {}}


FRONT_RE = re.compile(r"\A---\n(.*?)\n---\n", re.S)
ALLOWED_KEYS = {"title", "summary", "date", "tags", "draft"}


class RenderTests(unittest.TestCase):
    def setUp(self) -> None:
        self.page = dp.render(graph())

    def test_frontmatter_matches_the_site_contract(self) -> None:
        front = FRONT_RE.match(self.page)
        self.assertIsNotNone(front)
        keys = {line.split(":", 1)[0] for line in front.group(1).splitlines()}
        self.assertEqual(keys - ALLOWED_KEYS, set())
        self.assertIn("title: ", front.group(1))
        self.assertRegex(front.group(1), r"summary: \"\S")
        self.assertRegex(front.group(1), r"\ndate: 2026-12-05\n")  # newest update, not today
        self.assertIn("draft: false", front.group(1))

    def test_goals_newest_first(self) -> None:
        self.assertLess(self.page.index("## Newer goal"), self.page.index("## Older goal"))

    def test_decision_lists_chosen_and_rejected_options_with_reasons(self) -> None:
        self.assertIn("- **Model in tables first** (done)", self.page)
        self.assertIn("  - ✓ Use plain tables *Why:* simplest", self.page)
        self.assertIn("  - ✗ Use the ontology *Why:* not documented", self.page)

    def test_undecided_options_are_listed_separately(self) -> None:
        section = self.page.split("**Options considered**")[1].split("**")[0]
        self.assertIn("An option nobody decided on (planned)", section)
        self.assertNotIn("Use plain tables", section)

    def test_actions_outcomes_and_observations(self) -> None:
        self.assertIn("- Write the data model page (done) ([21cb560](https://github.com/cchalc/holms-mechanical/commit/21cb560))", self.page)
        self.assertIn("**What happened**\n\n- Pages render", self.page)
        self.assertIn("**What we learned**\n\n- Booking runs on TireConnect", self.page)

    def test_deleted_nodes_and_edges_are_skipped(self) -> None:
        self.assertNotIn("A deleted outcome", self.page)
        # r1 is still reached through the live a1 -> r1 edge, once.
        self.assertEqual(self.page.count("Pages render"), 1)

    def test_private_fields_never_appear(self) -> None:
        for leak in (PROMPT, AUTHOR, "src/secret.ts", "branch", "rm -rf"):
            self.assertNotIn(leak, self.page)

    def test_markdown_is_escaped(self) -> None:
        self.assertIn(r"## Newer goal with \*stars\* and \[brackets\]", self.page)

    def test_same_graph_same_page(self) -> None:
        self.assertEqual(dp.render(graph()), self.page)

    def test_empty_graph_still_renders_valid_page(self) -> None:
        page = dp.render({"nodes": {}, "edges": {}})
        self.assertIn("0 goals, 0 decisions.", page)
        self.assertNotIn("\ndate:", FRONT_RE.match(page).group(1))


class CliTests(unittest.TestCase):
    def test_write_then_unchanged(self) -> None:
        tmp = Path(tempfile.mkdtemp())
        g, out = tmp / "graph.json", tmp / "decisions.md"
        g.write_text(json.dumps(graph()))
        with redirect_stdout(io.StringIO()) as first:
            self.assertEqual(dp.main(["--graph", str(g), "--out", str(out)]), 0)
        self.assertIn("wrote", first.getvalue())
        with redirect_stdout(io.StringIO()) as second:
            dp.main(["--graph", str(g), "--out", str(out)])
        self.assertIn("unchanged", second.getvalue())

    def test_dry_run_prints_and_writes_nothing(self) -> None:
        tmp = Path(tempfile.mkdtemp())
        g, out = tmp / "graph.json", tmp / "decisions.md"
        g.write_text(json.dumps(graph()))
        with redirect_stdout(io.StringIO()) as printed:
            dp.main(["--dry-run", "--graph", str(g), "--out", str(out)])
        self.assertTrue(printed.getvalue().startswith("---\n"))
        self.assertFalse(out.exists())


if __name__ == "__main__":
    unittest.main()
