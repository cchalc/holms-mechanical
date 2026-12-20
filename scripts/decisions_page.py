#!/usr/bin/env python3
"""Write content/decisions.md, a plain-language decision log, from .deciduous/graph.json.

The decision graph records each piece of work as goal -> options -> decision -> actions ->
outcomes, plus observations. This script turns it into one site page for readers who don't use
deciduous: one section per goal, its decisions with the options chosen (✓) and rejected (✗) and
the reason given, what happened, and what we learned. Standard library only.

Usage:
  python3 scripts/decisions_page.py            write content/decisions.md (`just decisions`)
  python3 scripts/decisions_page.py --dry-run  print it instead (`just decisions-dry`)

Public repo: only node titles, statuses, edge rationales and short commit links are used. Node
metadata (stored prompts, file lists, branches, confidence) and author names are never read into
the page, and deleted nodes and edges are skipped. The leak scan still gates the output.

Deterministic: the same graph always gives the same page. The frontmatter date is the newest
update in the graph, not today, so re-running on an unchanged graph changes nothing.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
GRAPH_PATH = ROOT / ".deciduous" / "graph.json"
PAGE_PATH = ROOT / "content" / "decisions.md"
COMMIT_URL = "https://github.com/cchalc/holms-mechanical/commit/"

STATUS_WORDS = {
    "pending": "planned",
    "active": "in progress",
    "completed": "done",
    "rejected": "not chosen",
    "superseded": "replaced",
    "abandoned": "dropped",
}
MD_SPECIAL = re.compile(r"([\\`*_\[\]<>|])")
HEX_RE = re.compile(r"[0-9a-f]{7,64}")


def esc(text: str) -> str:
    """One line of plain text, safe inside Markdown."""
    text = " ".join(str(text).split())
    return MD_SPECIAL.sub(r"\\\1", text)


def status(node: dict) -> str:
    return STATUS_WORDS.get(node.get("status", ""), node.get("status", "") or "unknown")


def commit_link(node: dict) -> str:
    commit = str((node.get("metadata") or {}).get("commit") or "").lower()
    if not HEX_RE.fullmatch(commit):
        return ""
    short = commit[:7]
    return f" ([{short}]({COMMIT_URL}{short}))"


class Graph:
    """The live (not deleted) nodes and edges, with lookups used to build the page."""

    def __init__(self, raw: dict) -> None:
        nodes = raw.get("nodes") or {}
        edges = raw.get("edges") or {}
        self.nodes = {cid: n for cid, n in nodes.items() if not n.get("deleted_at")}
        self.edges = sorted(
            (
                e
                for e in edges.values()
                if not e.get("deleted_at")
                and e.get("from_change_id") in self.nodes
                and e.get("to_change_id") in self.nodes
            ),
            key=lambda e: (e.get("created_at", ""), e.get("edge_id", "")),
        )
        self.out: dict[str, list[dict]] = {}
        self.inc: dict[str, list[dict]] = {}
        for e in self.edges:
            self.out.setdefault(e["from_change_id"], []).append(e)
            self.inc.setdefault(e["to_change_id"], []).append(e)

    def order(self, cid: str) -> tuple[str, str]:
        node = self.nodes[cid]
        return (node.get("created_at", ""), cid)

    def roots(self) -> list[str]:
        """Goals nothing points to, newest first."""
        goals = [cid for cid, n in self.nodes.items() if n.get("node_type") == "goal" and cid not in self.inc]
        return sorted(goals, key=self.order, reverse=True)

    def reach(self, start: str) -> list[str]:
        """Every node reachable from start (start excluded), oldest first. Stops at other goals."""
        seen, stack = {start}, [start]
        while stack:
            for e in self.out.get(stack.pop(), []):
                nxt = e["to_change_id"]
                if nxt in seen or self.nodes[nxt].get("node_type") == "goal":
                    continue
                seen.add(nxt)
                stack.append(nxt)
        seen.discard(start)
        return sorted(seen, key=self.order)

    def newest_update(self) -> str:
        stamps = [n.get("updated_at") or n.get("created_at") or "" for n in self.nodes.values()]
        stamps += [e.get("created_at") or "" for e in self.edges]
        newest = max((s for s in stamps if s), default="")
        return newest[:10] if re.fullmatch(r"\d{4}-\d{2}-\d{2}", newest[:10]) else ""


def goal_section(graph: Graph, gid: str) -> list[str]:
    goal = graph.nodes[gid]
    lines = [f"## {esc(goal.get('title', 'Untitled goal'))}", "", f"*Status: {status(goal)}.*", ""]
    members = graph.reach(gid)
    by_type: dict[str, list[str]] = {}
    for cid in members:
        by_type.setdefault(graph.nodes[cid].get("node_type", ""), []).append(cid)

    decided_options: set[str] = set()
    decisions = by_type.get("decision", [])
    if decisions:
        lines += ["**Decisions**", ""]
        for did in decisions:
            node = graph.nodes[did]
            lines.append(f"- **{esc(node.get('title', ''))}** ({status(node)}){commit_link(node)}")
            for e in graph.inc.get(did, []):
                mark = {"chosen": "✓", "rejected": "✗"}.get(e.get("edge_type", ""))
                src = graph.nodes[e["from_change_id"]]
                if mark is None or src.get("node_type") != "option":
                    continue
                decided_options.add(e["from_change_id"])
                why = esc(e.get("rationale") or "")
                lines.append(f"  - {mark} {esc(src.get('title', ''))}" + (f" *Why:* {why}" if why else ""))
        lines.append("")

    open_options = [cid for cid in by_type.get("option", []) if cid not in decided_options]
    if open_options:
        lines += ["**Options considered**", ""]
        lines += [f"- {esc(graph.nodes[c].get('title', ''))} ({status(graph.nodes[c])})" for c in open_options]
        lines.append("")

    for label, kinds in (("What we did", ("action",)), ("What happened", ("outcome",)),
                         ("What we learned", ("observation", "revisit"))):
        items = [cid for kind in kinds for cid in by_type.get(kind, [])]
        items.sort(key=graph.order)
        if items:
            lines += [f"**{label}**", ""]
            for cid in items:
                node = graph.nodes[cid]
                prefix = "Reconsidered: " if node.get("node_type") == "revisit" else ""
                state = f" ({status(node)})" if node.get("node_type") == "action" else ""
                lines.append(f"- {prefix}{esc(node.get('title', ''))}{state}{commit_link(node)}")
            lines.append("")
    return lines


def render(raw: dict) -> str:
    graph = Graph(raw)
    roots = graph.roots()
    date = graph.newest_update()
    front = [
        "---",
        "title: \"Decisions: what we chose and why\"",
        "summary: \"Every piece of work on this project, the options we weighed, what we chose or"
        " turned down and why, and what happened. Generated from the project's decision graph.\"",
    ]
    if date:
        front.append(f"date: {date}")
    front += ["tags: decisions, roadmap, how-we-work", "draft: false", "---", ""]
    intro = [
        "# Decisions: what we chose and why",
        "",
        "We record decisions as we make them: the **goal**, the **options** we weighed, the",
        "**decision** (✓ chosen, ✗ turned down, with the reason), what we **did**, and what",
        "**happened**. This page is generated from that record, so it is complete and current as",
        "of the date above. Newest goals come first. Linked commits show the exact change.",
        "",
        f"{len(roots)} goals, {sum(1 for n in graph.nodes.values() if n.get('node_type') == 'decision')}"
        " decisions.",
        "",
    ]
    body = []
    for gid in roots:
        body += goal_section(graph, gid)
    return "\n".join(front + intro + body).rstrip() + "\n"


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--dry-run", action="store_true", help="print the page instead of writing it")
    parser.add_argument("--graph", type=Path, default=GRAPH_PATH)
    parser.add_argument("--out", type=Path, default=PAGE_PATH)
    args = parser.parse_args(argv)
    if not args.graph.exists():
        print(f"error: no decision graph at {args.graph}", file=sys.stderr)
        return 1
    page = render(json.loads(args.graph.read_text(encoding="utf-8")))
    if args.dry_run:
        sys.stdout.write(page)
        return 0
    if args.out.exists() and args.out.read_text(encoding="utf-8") == page:
        print(f"{args.out.relative_to(ROOT) if args.out.is_relative_to(ROOT) else args.out}: unchanged")
        return 0
    args.out.write_text(page, encoding="utf-8")
    print(f"wrote {args.out.relative_to(ROOT) if args.out.is_relative_to(ROOT) else args.out}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
