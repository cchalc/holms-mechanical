import { describe, expect, it } from "vitest"
import { Option, Schema } from "effect"
import {
  decisionChains,
  filterTimeline,
  kpisOf,
  openIssuesOf,
  Snapshot,
  StrictDecode,
  timelineOf,
  workstreamOfTags,
  workstreamsOf
} from "#domain/Project"
import { fixturePages, fixtureSnapshot } from "./project-fixture.ts"

const snapshot = fixtureSnapshot()
const pages = fixturePages()

type Node = Snapshot["graph"]["nodes"][number]
type Edge = Snapshot["graph"]["edges"][number]
type Item = Snapshot["github"][number]

// The fixture with extra nodes and edges added, for the cases the fixture does not hold.
const extended = (nodes: ReadonlyArray<Node>, edges: ReadonlyArray<Edge>): Snapshot => ({
  ...snapshot,
  graph: { nodes: [...snapshot.graph.nodes, ...nodes], edges: [...snapshot.graph.edges, ...edges] }
})
const optionNode = (id: string, status: Node["status"]): Node => ({
  id,
  type: "option",
  title: `Option ${id}`,
  status,
  created_at: "2026-12-19T22:30:00Z",
  workstream: "marketing"
})
const mergedPr = (number: number, title: string, workstream: Item["workstream"]): Item => ({
  number,
  kind: "pr",
  title,
  state: "merged",
  labels: [],
  workstream,
  created_at: "2026-12-19T09:00:00Z",
  closed_at: "2026-12-19T10:00:00Z",
  merged_at: "2026-12-19T10:00:00Z"
})

describe("Snapshot schema", () => {
  it("refuses a private field at any level of the snapshot", () => {
    const raw = JSON.parse(JSON.stringify(snapshot)) as Record<string, unknown>
    const nodes = (raw.graph as { nodes: Array<Record<string, unknown>> }).nodes
    const privateFields = ["author", "prompt", "files", "session", "file_hashes", "confidence", "description"]
    for (const field of privateFields) {
      expect(Option.isNone(Schema.decodeUnknownOption(Snapshot)({ ...raw, [field]: "x" }, StrictDecode)), field).toBe(true)
      nodes[0] = { ...nodes[0], [field]: "x" }
      expect(Option.isNone(Schema.decodeUnknownOption(Snapshot)(raw, StrictDecode)), `node ${field}`).toBe(true)
      delete nodes[0]![field]
    }
  })

  it("refuses an edge that points at a node the snapshot does not hold", () => {
    const raw = JSON.parse(JSON.stringify(snapshot)) as { graph: { edges: Array<Record<string, unknown>> } }
    raw.graph.edges.push({ from: "g1", to: "missing", type: "leads_to" })
    expect(Option.isNone(Schema.decodeUnknownOption(Snapshot)(raw, StrictDecode))).toBe(true)
  })
})

describe("timelineOf", () => {
  it("lists routable pages, goals, decisions, outcomes, merged pull requests and closed issues, newest first", () => {
    const events = timelineOf(snapshot, pages).map((event) => [event.date, event.kind, event.title])
    expect(events).toEqual([
      ["2026-12-20", "goal", "Fizzy sync"],
      ["2026-12-20", "issue", "Marketing kickstart: plan"],
      ["2026-12-20", "outcome", "Buffer connected"],
      ["2026-12-19", "decision", "Choose free tools"],
      ["2026-12-19", "goal", "Marketing kickstart"],
      ["2026-12-19", "page", "Marketing plan"],
      ["2026-12-19", "pr", "Add marketing plan"]
    ])
  })

  it("links a page to its own URL and a pull request to GitHub", () => {
    const events = timelineOf(snapshot, pages)
    expect(events.find((event) => event.kind === "page")?.href).toBe("/marketing-plan")
    expect(events.find((event) => event.kind === "pr")?.href).toBe("https://github.com/cchalc/holms-mechanical/pull/20")
  })
})

describe("filterTimeline", () => {
  it("keeps only the events in the chosen lanes, in their order", () => {
    const events = timelineOf(snapshot, pages)
    const marketing = filterTimeline(events, ["marketing"])
    expect(marketing.map((event) => event.title)).toEqual([
      "Marketing kickstart: plan",
      "Buffer connected",
      "Choose free tools",
      "Marketing kickstart",
      "Marketing plan",
      "Add marketing plan"
    ])
    expect(filterTimeline(events, [])).toEqual([])
  })
})

describe("workstreamsOf", () => {
  it("gives every lane, in lane order, with its pages, open issues, decisions and done count", () => {
    const lanes = workstreamsOf(snapshot, pages)
    expect(lanes.map((lane) => lane.workstream)).toEqual(["research", "marketing", "operations", "platform", "collaboration"])
    const marketing = lanes.find((lane) => lane.workstream === "marketing")!
    expect(marketing.pages.map((page) => page.slug)).toEqual(["marketing-plan"])
    expect(marketing.issues).toEqual([])
    expect(marketing.decisions.map((node) => node.id)).toEqual(["d1"])
    expect([marketing.done, marketing.total]).toEqual([1, 2])
    const operations = lanes.find((lane) => lane.workstream === "operations")!
    expect(operations.issues.map((issue) => issue.number)).toEqual([5])
  })
})

describe("decisionChains", () => {
  it("gives each goal, newest first, with its options and what was chosen or rejected", () => {
    const chains = decisionChains(snapshot)
    expect(chains.map((chain) => chain.goal.id)).toEqual(["g2", "g1"])
    const kickstart = chains[1]!
    expect(kickstart.options.map((choice) => [choice.option.title, choice.verdict, choice.rationale])).toEqual([
      ["Use free tools", "chosen", "free and enough"],
      ["Hire a marketer", "rejected", "paid"]
    ])
    expect(kickstart.decisions.map((node) => node.id)).toEqual(["d1"])
    expect(kickstart.actions.map((node) => node.commit)).toEqual(["abc1234"])
    expect(kickstart.outcomes.map((node) => node.title)).toEqual(["Buffer connected"])
    expect(chains[0]!.observations.map((node) => node.title)).toEqual(["Fizzy ignores comments"])
  })
})

describe("decision chains (edge cases)", () => {
  it("stops at another goal and keeps only the decisions the goal reaches", () => {
    // a1 leads to goal g2, and o1 is rejected by an outcome, not by a decision.
    const tangled = extended([], [
      { from: "a1", to: "g2", type: "leads_to" },
      { from: "o1", to: "out1", type: "rejected" }
    ])
    const kickstart = decisionChains(tangled).find((chain) => chain.goal.id === "g1")!
    expect(kickstart.observations).toEqual([])
    expect(kickstart.options.map((choice) => choice.option.title)).toEqual(["Use free tools", "Hire a marketer"])
  })

  it("takes an option's verdict from its own status when no decision edge says it", () => {
    const withOptions = extended(
      [
        optionNode("o3", "rejected"),
        optionNode("o4", "completed"),
        optionNode("o5", "pending"),
        optionNode("o6", "abandoned"),
        optionNode("o7", "superseded")
      ],
      [
        { from: "g1", to: "o3", type: "leads_to" },
        { from: "g1", to: "o4", type: "leads_to" },
        { from: "g1", to: "o5", type: "leads_to" },
        { from: "o4", to: "d1", type: "leads_to" },
        { from: "g1", to: "o6", type: "leads_to" },
        { from: "g1", to: "o7", type: "leads_to" }
      ]
    )
    const verdicts = Object.fromEntries(
      decisionChains(withOptions)
        .find((chain) => chain.goal.id === "g1")!
        .options.map((choice) => [choice.option.id, choice.verdict])
    )
    expect(verdicts).toEqual({ o1: "chosen", o2: "rejected", o3: "rejected", o4: "chosen", o5: "open", o6: "rejected", o7: "rejected" })
  })

  it("accepts the blocks, requires and took_from edge types", () => {
    const linked = extended([], [
      { from: "g1", to: "g2", type: "blocks" },
      { from: "g2", to: "g1", type: "requires" },
      { from: "a1", to: "ob1", type: "took_from" }
    ])
    expect(Option.isSome(Schema.decodeUnknownOption(Snapshot)(linked, StrictDecode))).toBe(true)
  })
})

describe("timeline order (edge cases)", () => {
  it("orders two merged pull requests that share a title and a day by link, whatever the input order", () => {
    const first = mergedPr(30, "Same title", "marketing")
    const second = mergedPr(31, "Same title", "operations")
    const forward = timelineOf({ ...snapshot, github: [first, second] }, [])
    const backward = timelineOf({ ...snapshot, github: [second, first] }, [])
    expect(forward.filter((event) => event.kind === "pr").map((event) => event.href)).toEqual([
      "https://github.com/cchalc/holms-mechanical/pull/30",
      "https://github.com/cchalc/holms-mechanical/pull/31"
    ])
    expect(backward).toStrictEqual(forward)
  })
})

describe("timeline lane tie-break", () => {
  it("orders two goals that share a title, a day and a time by lane, whatever the input order", () => {
    const twin = (id: string, workstream: Node["workstream"]): Node => ({
      id,
      type: "goal",
      title: "Twin goal",
      status: "pending",
      created_at: "2026-12-19T22:40:00Z",
      workstream
    })
    const marketing = twin("twin-a", "marketing")
    const operations = twin("twin-b", "operations")
    const forward = timelineOf({ ...snapshot, graph: { nodes: [marketing, operations], edges: [] }, github: [] }, [])
    const backward = timelineOf({ ...snapshot, graph: { nodes: [operations, marketing], edges: [] }, github: [] }, [])
    expect(forward.map((event) => event.workstream)).toEqual(["marketing", "operations"])
    expect(backward).toStrictEqual(forward)
  })
})

describe("kpisOf and openIssuesOf", () => {
  it("counts the room's headline numbers from the same data", () => {
    expect(kpisOf(snapshot, pages)).toEqual({
      pages: 1,
      goals: 2,
      goalsCompleted: 0,
      decisions: 1,
      chosen: 1,
      rejected: 1,
      actionsCompleted: 1,
      outcomes: 1,
      issuesOpen: 1,
      issuesClosed: 1,
      prsMerged: 1
    })
  })

  it("lists open issues by number", () => {
    expect(openIssuesOf(snapshot).map((issue) => issue.number)).toEqual([5])
  })
})

describe("workstreamOfTags", () => {
  it("maps a page's tags to its lane, first matching tag wins", () => {
    expect(workstreamOfTags(["marketing", "plan"])).toBe("marketing")
    expect(workstreamOfTags(["deep-research", "operations"])).toBe("research")
    expect(workstreamOfTags(["automation", "roadmap"])).toBe("operations")
    expect(workstreamOfTags(["decisions", "roadmap", "how-we-work"])).toBe("collaboration")
    expect(workstreamOfTags(["data-model", "databricks"])).toBe("platform")
    expect(workstreamOfTags([])).toBe("platform")
  })
})
