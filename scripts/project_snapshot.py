#!/usr/bin/env python3
"""Write src/project/snapshot.json, the public projection the Project room reads.

The room shows the decision graph and the GitHub issues and pull requests, and this repo is public, so
the snapshot is a whitelist: node titles, types, statuses, creation times, short commit hashes, edge
types and edge rationales, plus issue and pull request numbers, titles, states and label names. Authors,
prompts, file lists, file hashes, sessions, confidence and descriptions are never read into it, deleted
nodes and edges are skipped, and personal paths (/Users/..., /home/...) and email addresses are scrubbed
from every title and rationale. src/domain/Project.ts decodes the result with closed schemas, so a field
this script does not write cannot reach the site.

Standard library only. The GitHub data comes from `gh`; --github-json reads a saved copy instead, for
tests and offline runs.

Usage:
  python3 scripts/project_snapshot.py --graph <graph.json>    write the snapshot (`just project-data`)
  python3 scripts/project_snapshot.py --dry-run               print it instead of writing
  python3 scripts/project_snapshot.py --github-json <file>    use a saved {"issues": [...], "prs": [...]}

Deterministic: the same inputs always give the same bytes. `generated_at` is the newest timestamp in the
inputs, not today, so a rerun over unchanged inputs changes nothing.
"""

from __future__ import annotations

import argparse
import json
import re
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
GRAPH_PATH = ROOT / ".deciduous" / "graph.json"
OUT_PATH = ROOT / "src" / "project" / "snapshot.json"

REPO = "cchalc/holms-mechanical"
SOURCE = {
    "graph": "decision graph (working copy)",
    "github": "GitHub issues and pull requests",
}
EPOCH = "1970-01-01T00:00:00Z"
GH_LIMIT = 200
GH_ISSUE_FIELDS = "number,title,state,labels,createdAt,closedAt"
GH_PR_FIELDS = "number,title,state,labels,createdAt,closedAt,mergedAt"

WORKSTREAMS = ("research", "marketing", "operations", "platform", "collaboration")
NODE_TYPES = ("goal", "option", "decision", "action", "outcome", "observation", "revisit")
NODE_STATUSES = ("pending", "active", "completed", "rejected", "superseded", "abandoned")
EDGE_TYPES = ("leads_to", "chosen", "rejected", "enables", "blocks", "requires", "took_from")
GITHUB_STATES = {"OPEN": "open", "CLOSED": "closed", "MERGED": "merged"}

# A personal path: an absolute path under a users folder, up to the next space or closing bracket.
PERSONAL_PATH = re.compile(r"/(?:Users|home)/[^\s'\"`)\]>]+")
EMAIL = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}")
SHORT_HASH = re.compile(r"[0-9a-f]{7,64}")

# The lane of an item, from its title. The first lane whose words appear wins. A title with none of
# them falls back to the branch: content/ is marketing, research is research, and anything else is
# platform work (the plumbing, the site, the tests, the agents).
LANE_WORDS = (
    ("collaboration", r"\b(?:fizzy|github|issues?|owner|decisions?)\b"),
    ("research", r"\b(?:research|spike|competitors?|prospects?|switch|survey|tilbury|findings?|evidence|discovery|universe|market)\b"),
    ("marketing", r"\b(?:marketing|social|campaign|brand|content|blog|seo|reels?|posts?|email|newsletter|pomelli|kit|kickstart|voice|copy|calendar)\b"),
    ("operations", r"\b(?:automation|operations?|ops|dispatch|invoices?|margin|shop|fleet|cvse|declined|tires?|use cases?|roadmap|bookings?|warranty|dms|export|tier)\b"),
)


def scrub(text: str) -> str:
    """One line of text with personal paths and email addresses replaced."""
    text = PERSONAL_PATH.sub("<path>", str(text))
    text = EMAIL.sub("<email>", text)
    return " ".join(text.split())


def utc_instant(value: str) -> str:
    """An ISO 8601 time as UTC, whole seconds, Z-suffixed (the form the schema reads)."""
    moment = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
    if moment.tzinfo is None:
        moment = moment.replace(tzinfo=timezone.utc)
    return moment.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def workstream_of(title: str, branch: str) -> str:
    text = title.lower()
    for lane, pattern in LANE_WORDS:
        if re.search(pattern, text):
            return lane
    if branch.startswith("content/"):
        return "marketing"
    if "research" in branch:
        return "research"
    return "platform"


def from_transcript(metadata: dict[str, Any]) -> bool:
    """True for a node `deciduous transcript import` derived: its title is a prompt or a reply, word for word."""
    evidence = metadata.get("evidence")
    return isinstance(evidence, dict) and evidence.get("source") == "transcript"


# A title shorter than this is too short to tell an echo from a coincidence, so it is never skipped.
MIN_ECHO = 8


def echoes_prompt(title: str, metadata: dict[str, Any]) -> bool:
    """True when the title echoes the node's own stored prompt.

    Both sides are scrubbed, case-folded and whitespace-normalised, so a path or a double space in
    either does not hide the echo. The title echoes when it starts with the prompt's first 40
    characters, or when the prompt starts with the whole title.
    """
    text = scrub(title).lower()
    prompt = scrub(str(metadata.get("prompt") or "")).lower()
    if len(text) < MIN_ECHO:
        return False
    return bool(prompt) and (text.startswith(prompt[:40]) or prompt.startswith(text))


def graph_nodes_and_edges(raw: dict[str, Any]) -> tuple[list[dict], list[dict], list[str]]:
    """The live nodes and edges, projected to the whitelist, plus every timestamp they carry.

    Nodes derived from a session transcript are left out, with their edges: their text is what was said.
    """
    live = {cid: node for cid, node in (raw.get("nodes") or {}).items() if not node.get("deleted_at")}
    stamps: list[str] = []
    nodes: list[dict] = []
    for key, node in live.items():
        node_type = node.get("node_type", "")
        status = node.get("status", "")
        if node_type not in NODE_TYPES:
            raise ValueError(f"node {key} has an unknown type: {node_type!r}")
        if status not in NODE_STATUSES:
            raise ValueError(f"node {key} has an unknown status: {status!r}")
        metadata = node.get("metadata") or {}
        if from_transcript(metadata):
            continue
        title = scrub(node.get("title") or "") or "Untitled"
        if echoes_prompt(title, metadata):
            continue
        created = utc_instant(node.get("created_at") or node.get("updated_at") or EPOCH)
        stamps.append(created)
        if node.get("updated_at"):
            stamps.append(utc_instant(node["updated_at"]))
        branch = str(metadata.get("branch") or "")
        projected: dict[str, Any] = {
            "id": str(node.get("change_id") or key),
            "type": node_type,
            "title": title,
            "status": status,
            "created_at": created,
            "workstream": workstream_of(title, branch),
        }
        commit = str(metadata.get("commit") or "").lower()
        if SHORT_HASH.fullmatch(commit):
            projected["commit"] = commit[:7]
        nodes.append(projected)
    nodes.sort(key=lambda item: (item["created_at"], item["id"]))
    ids = {item["id"] for item in nodes}

    edges: list[dict] = []
    for edge in (raw.get("edges") or {}).values():
        if edge.get("deleted_at"):
            continue
        source, target = str(edge.get("from_change_id", "")), str(edge.get("to_change_id", ""))
        if source not in ids or target not in ids:
            continue
        edge_type = edge.get("edge_type", "")
        if edge_type not in EDGE_TYPES:
            print(f"warning: skipped edge {source} -> {target}: unknown type {edge_type!r}", file=sys.stderr)
            continue
        projected = {"from": source, "to": target, "type": edge_type}
        rationale = scrub(edge.get("rationale") or "")
        if rationale:
            projected["rationale"] = rationale
        edges.append(projected)
        if edge.get("created_at"):
            stamps.append(utc_instant(edge["created_at"]))
    edges.sort(key=lambda item: (item["from"], item["to"], item["type"], item.get("rationale", "")))
    return nodes, edges, stamps


def github_items(issues: list[dict], prs: list[dict]) -> tuple[list[dict], list[str]]:
    """Issues and pull requests projected to number, title, state and label names."""
    items: list[dict] = []
    stamps: list[str] = []
    for kind, rows in (("issue", issues), ("pr", prs)):
        for row in rows:
            state = GITHUB_STATES.get(str(row.get("state", "")).upper())
            if state is None:
                raise ValueError(f"{kind} #{row.get('number')} has an unknown state: {row.get('state')!r}")
            if kind == "issue" and state == "merged":
                raise ValueError(f"issue #{row.get('number')} cannot be merged")
            title = scrub(row.get("title") or "") or f"#{row['number']}"
            created = utc_instant(row["createdAt"])
            closed = utc_instant(row["closedAt"]) if row.get("closedAt") else None
            merged = utc_instant(row["mergedAt"]) if row.get("mergedAt") else None
            stamps += [created] + [stamp for stamp in (closed, merged) if stamp]
            items.append(
                {
                    "number": int(row["number"]),
                    "kind": kind,
                    "title": title,
                    "state": state,
                    "labels": sorted({str(label.get("name", "")) for label in row.get("labels") or [] if label.get("name")}),
                    "workstream": workstream_of(title, ""),
                    "created_at": created,
                    "closed_at": closed,
                    "merged_at": merged,
                }
            )
    items.sort(key=lambda item: (item["kind"], item["number"]))
    return items, stamps


def gh_json(args: list[str]) -> list[dict]:
    result = subprocess.run(["gh", *args, "-R", REPO], capture_output=True, text=True, check=True)
    rows = json.loads(result.stdout)
    if len(rows) >= GH_LIMIT:
        raise ValueError(f"gh returned {len(rows)} rows, the limit: the snapshot would be truncated")
    return rows


def load_github(saved: Path | None) -> tuple[list[dict], list[dict]]:
    if saved is not None:
        data = json.loads(saved.read_text(encoding="utf-8"))
        return list(data.get("issues") or []), list(data.get("prs") or [])
    issues = gh_json(["issue", "list", "--state", "all", "--limit", str(GH_LIMIT), "--json", GH_ISSUE_FIELDS])
    prs = gh_json(["pr", "list", "--state", "all", "--limit", str(GH_LIMIT), "--json", GH_PR_FIELDS])
    return issues, prs


def build(graph_raw: dict[str, Any], issues: list[dict], prs: list[dict]) -> dict[str, Any]:
    nodes, edges, graph_stamps = graph_nodes_and_edges(graph_raw)
    items, github_stamps = github_items(issues, prs)
    stamps = graph_stamps + github_stamps
    return {
        "version": 1,
        "generated_at": max(stamps, default=EPOCH),
        "source": SOURCE,
        "graph": {"nodes": nodes, "edges": edges},
        "github": items,
    }


def render(snapshot: dict[str, Any]) -> str:
    return json.dumps(snapshot, indent=2, sort_keys=True, ensure_ascii=False) + "\n"


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--dry-run", action="store_true", help="print the snapshot instead of writing it")
    parser.add_argument("--graph", type=Path, default=GRAPH_PATH, help="the decision graph (graph.json)")
    parser.add_argument("--github-json", type=Path, default=None, help="saved GitHub data instead of gh")
    parser.add_argument("--out", type=Path, default=OUT_PATH)
    args = parser.parse_args(argv)
    if not args.graph.exists():
        print(f"error: no decision graph at {args.graph}", file=sys.stderr)
        return 1
    try:
        issues, prs = load_github(args.github_json)
        snapshot = build(json.loads(args.graph.read_text(encoding="utf-8")), issues, prs)
    except (ValueError, KeyError, subprocess.CalledProcessError) as error:
        print(f"error: {error}", file=sys.stderr)
        return 1
    text = render(snapshot)
    if args.dry_run:
        sys.stdout.write(text)
        return 0
    if args.out.exists() and args.out.read_text(encoding="utf-8") == text:
        print(f"{args.out}: unchanged")
        return 0
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(text, encoding="utf-8")
    print(f"wrote {args.out}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
