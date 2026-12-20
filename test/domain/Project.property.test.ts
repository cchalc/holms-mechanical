import { describe, expect } from "vitest"
import { gen, property } from "@anomaly/tear/pbt"
import { propTest } from "@anomaly/tear/pbt/vitest"
import { Option, Schema } from "effect"
import type { Page } from "#domain/Page"
import {
  filterTimeline,
  type GraphNode,
  type GithubItem,
  Snapshot,
  StrictDecode,
  timelineOf,
  Workstreams,
  type Workstream
} from "#domain/Project"

// Property tests over generated snapshots. The alphabets are small on purpose: ids collide, dates
// repeat and titles tie, so the ordering rules meet their edge cases often.

const ids = ["g1", "g2", "n3", "n4", "n5"]
const instants = ["2026-01-01T00:00:00Z", "2026-01-01T00:00:00Z", "2026-06-15T12:30:00Z", "2026-12-31T23:59:59Z"]
const titles = ["Alpha", "alpha", "Beta", "gamma delta", "Alpha"]
const workstream = gen.constantFrom<Workstream>(...Workstreams)

const node = gen
  .tuple(
    gen.constantFrom(...ids),
    gen.constantFrom("goal", "option", "decision", "action", "outcome", "observation", "revisit"),
    gen.constantFrom(...titles),
    gen.constantFrom(...instants),
    workstream
  )
  .map(([id, type, title, created_at, lane]) => ({
    id,
    type,
    title,
    status: "completed",
    created_at,
    workstream: lane
  }) as GraphNode)

const item = gen
  .tuple(gen.int(1, 9), gen.constantFrom("issue", "pr"), gen.constantFrom("open", "closed", "merged"), gen.constantFrom(...titles), workstream, gen.constantFrom(...instants))
  .map(([number, kind, state, title, lane, created_at]) => {
    const closed = state === "open" ? null : "2026-06-16T08:00:00Z"
    return {
      number,
      kind,
      title,
      state,
      labels: [],
      workstream: lane,
      created_at,
      closed_at: closed,
      merged_at: state === "merged" ? closed : null
    } as GithubItem
  })

const snapshotGen = gen
  .tuple(gen.array(node, { maxLength: 6 }), gen.array(item, { maxLength: 5 }))
  .map(([nodes, github]) => {
    const seen = new Map<string, GraphNode>()
    for (const n of nodes) if (!seen.has(n.id)) seen.set(n.id, n)
    const live = [...seen.values()]
    const edges = live.slice(1).map((n, i) => ({ from: live[i]!.id, to: n.id, type: "leads_to" as const }))
    return {
      version: 1 as const,
      generated_at: "2026-12-31T23:59:59Z",
      source: { graph: "graph", github: "github" },
      graph: { nodes: live, edges },
      github
    }
  })

const pageGen = gen
  .tuple(
    gen.constantFrom("alpha", "beta", "index"),
    gen.constantFrom<string | undefined>(undefined, "2026-02-01", "2026-12-01"),
    gen.constantFrom(["marketing"], ["automation"], []),
    gen.bool()
  )
  .map(([slug, date, tags, draft]) => ({ slug, title: slug, summary: "s", date, tags, draft }) as Page)

describe("snapshot schema (properties)", () => {
  propTest(
    "decodes a generated snapshot, and refuses any extra key it is given at any level",
    property(snapshotGen, gen.constantFrom("author", "prompt", "files", "session", "file_hashes"), (snapshot, field, cx) => {
      const decoded = Schema.decodeUnknownOption(Snapshot)(snapshot, StrictDecode)
      expect(Option.isSome(decoded), "generated-snapshot-valid").toBe(true)
      const withTop = { ...snapshot, [field]: "x" }
      expect(Option.isNone(Schema.decodeUnknownOption(Snapshot)(withTop, StrictDecode)), "top-level-extra-refused").toBe(true)
      const withNode = { ...snapshot, graph: { ...snapshot.graph, nodes: snapshot.graph.nodes.map((n) => ({ ...n, [field]: "x" })) } }
      if (snapshot.graph.nodes.length > 0) {
        cx.collect("node-with-extra-key")
        expect(Option.isNone(Schema.decodeUnknownOption(Snapshot)(withNode, StrictDecode)), "node-extra-refused").toBe(true)
      }
    })
  )
})

describe("timelineOf (properties)", () => {
  propTest(
    "is sorted newest date first, then by kind, then by title",
    property(snapshotGen, gen.array(pageGen, { maxLength: 4 }), (snapshot, pages) => {
      const events = timelineOf(Schema.decodeUnknownSync(Snapshot)(snapshot), pages)
      for (let i = 1; i < events.length; i++) {
        const before = events[i - 1]!
        const after = events[i]!
        const ordered =
          before.date > after.date ||
          (before.date === after.date && (before.kind < after.kind || (before.kind === after.kind && before.title <= after.title)))
        expect(ordered, "timeline-sorted").toBe(true)
      }
    })
  )
})

describe("filterTimeline (properties)", () => {
  propTest(
    "keeps a subset in order, and every lane gives back the whole timeline",
    property(snapshotGen, gen.array(workstream, { maxLength: 5 }), (snapshot, lanes) => {
      const events = timelineOf(Schema.decodeUnknownSync(Snapshot)(snapshot), [])
      const kept = filterTimeline(events, lanes)
      expect(kept.every((event) => lanes.includes(event.workstream)), "only-chosen-lanes").toBe(true)
      let cursor = 0
      for (const event of kept) {
        const at = events.indexOf(event, cursor)
        expect(at >= cursor, "subset-in-order").toBe(true)
        cursor = at + 1
      }
      expect(filterTimeline(events, Workstreams)).toStrictEqual(events)
    })
  )
})
