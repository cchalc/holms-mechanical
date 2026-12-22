import { Schema } from "effect"
import { isRoutable, type Page } from "#domain/Page"

// The Project room's data contract: the public snapshot of the decision graph and GitHub
// (src/project/snapshot.json, written by scripts/project_snapshot.py), the client-choosable
// initiatives (src/project/initiatives.json), and the pure functions the room's screens read.
// Decoding is strict: a key the schema does not name is an error, so a private field (an author,
// a prompt, a file list, a session) cannot reach the site even if the generator adds one.

// Decode with this to refuse unknown keys. Every schema below is closed.
export const StrictDecode = { onExcessProperty: "error" } as const

const Text = Schema.Trim.check(Schema.isNonEmpty())
// A slug or initiative id: lower-case words joined by hyphens.
const Kebab = Schema.String.check(Schema.isPattern(/^[a-z0-9]+(?:-[a-z0-9]+)*$/))
// A graph node id: the change_id the decision graph assigns, URL-safe.
const NodeId = Schema.String.check(Schema.isPattern(/^[A-Za-z0-9][A-Za-z0-9-]*$/))

const isCalendarDate = (text: string): boolean => {
  const [year = 0, month = 0, day = 0] = text.split("-").map(Number)
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)
  const daysInMonth = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1] ?? 0
  return month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth
}
// YYYY-MM-DD, a real day.
export const Day = Schema.String.check(
  Schema.isPattern(/^\d{4}-\d{2}-\d{2}$/),
  Schema.makeFilter((text: string) => isCalendarDate(text))
)
// An instant in UTC, whole seconds, Z-suffixed. The script converts every source time to this form,
// so string order is time order and two runs over the same inputs write the same bytes.
const Instant = Schema.String.check(Schema.isPattern(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/))
const Positive = Schema.Int.check(Schema.isGreaterThanOrEqualTo(1))

// ---------------------------------------------------------------------------------------------------
// Vocabulary
// ---------------------------------------------------------------------------------------------------

// The five sections of the room, in the order the sub-nav shows them. The overview is the room's own path;
// the four others are sub-paths, and the route table takes exactly these four names after `/project`.
export const RoomSections = ["timeline", "workstreams", "decisions", "choose"] as const
export const ProjectSections = ["overview", ...RoomSections] as const
export const ProjectSection = Schema.Literals(ProjectSections)
export type ProjectSection = typeof ProjectSection.Type

// The five lanes. Every item in the room belongs to exactly one lane.
export const Workstreams = ["research", "marketing", "operations", "platform", "collaboration"] as const
export const Workstream = Schema.Literals(Workstreams)
export type Workstream = typeof Workstream.Type

export const NodeType = Schema.Literals(["goal", "option", "decision", "action", "outcome", "observation", "revisit"])
export type NodeType = typeof NodeType.Type

export const NodeStatus = Schema.Literals(["pending", "active", "completed", "rejected", "superseded", "abandoned"])
export type NodeStatus = typeof NodeStatus.Type

export const EdgeType = Schema.Literals(["leads_to", "chosen", "rejected", "enables", "blocks", "requires", "took_from"])
export type EdgeType = typeof EdgeType.Type

// ---------------------------------------------------------------------------------------------------
// Snapshot: what scripts/project_snapshot.py may publish
// ---------------------------------------------------------------------------------------------------

// A decision-graph node. Only these fields: no author, prompt, files, file hashes, session, confidence
// or description. `commit` is the short hash of the commit that landed the work, when there is one.
export const GraphNode = Schema.Struct({
  id: NodeId,
  type: NodeType,
  title: Text,
  status: NodeStatus,
  created_at: Instant,
  commit: Schema.optionalKey(Schema.String.check(Schema.isPattern(/^[0-9a-f]{7}$/))),
  workstream: Workstream
})
export type GraphNode = typeof GraphNode.Type

export const GraphEdge = Schema.Struct({
  from: NodeId,
  to: NodeId,
  type: EdgeType,
  rationale: Schema.optionalKey(Text)
})
export type GraphEdge = typeof GraphEdge.Type

// An issue or a pull request. Labels are names only, never colours or descriptions.
export const GithubItem = Schema.Struct({
  number: Positive,
  kind: Schema.Literals(["issue", "pr"]),
  title: Text,
  state: Schema.Literals(["open", "closed", "merged"]),
  labels: Schema.Array(Text),
  workstream: Workstream,
  created_at: Instant,
  closed_at: Schema.NullOr(Instant),
  merged_at: Schema.NullOr(Instant)
})
export type GithubItem = typeof GithubItem.Type

// Every edge must join two nodes in the snapshot: a dangling edge is a broken export.
const Graph = Schema.Struct({
  nodes: Schema.Array(GraphNode),
  edges: Schema.Array(GraphEdge)
}).check(
  Schema.makeFilter((graph: { readonly nodes: ReadonlyArray<GraphNode>; readonly edges: ReadonlyArray<GraphEdge> }) => {
    const ids = new Set(graph.nodes.map((node) => node.id))
    return graph.edges.every((edge) => ids.has(edge.from) && ids.has(edge.to))
  })
)

export const Snapshot = Schema.Struct({
  version: Schema.Literal(1),
  // The newest input timestamp, so a rerun over unchanged inputs writes the same file.
  generated_at: Instant,
  // Where the data came from, by name only (no paths), so the room can say what it is "as of".
  source: Schema.Struct({ graph: Text, github: Text }),
  graph: Graph,
  github: Schema.Array(GithubItem)
})
export type Snapshot = typeof Snapshot.Type

// ---------------------------------------------------------------------------------------------------
// Initiatives: the ideas a client can choose to go ahead with
// ---------------------------------------------------------------------------------------------------

export const Areas = ["marketing", "operations"] as const

export const Initiative = Schema.Struct({
  id: Kebab,
  area: Schema.Literals(Areas),
  title: Text,
  // One line, in the brand voice, that says what the initiative does for the shop.
  pitch: Text,
  // The content page (slug) that proposes the idea.
  source: Kebab,
  // The automation roadmap's tier, for the items it ranks. Only a page that ranks an item sets it.
  tier: Schema.optionalKey(Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 3 }))),
  // The GitHub issue that tracks it, when there is one.
  issue: Schema.optionalKey(Positive)
})
export type Initiative = typeof Initiative.Type

// Initiative ids are the keys of the choice sheet, so each one appears once.
export const Initiatives = Schema.Array(Initiative).check(
  Schema.makeFilter((items: ReadonlyArray<Initiative>) => new Set(items.map((item) => item.id)).size === items.length)
)

// ---------------------------------------------------------------------------------------------------
// Derived shapes the screens read
// ---------------------------------------------------------------------------------------------------

export const EventKinds = ["page", "goal", "decision", "outcome", "pr", "issue"] as const
export type EventKind = (typeof EventKinds)[number]

// One dated entry on the timeline. `href` is set for a page (its own URL) and for a pull request.
export interface TimelineEvent {
  readonly date: string
  readonly kind: EventKind
  readonly title: string
  readonly workstream: Workstream
  readonly href?: string | undefined
}

export interface WorkstreamSummary {
  readonly workstream: Workstream
  readonly pages: ReadonlyArray<Page>
  readonly issues: ReadonlyArray<GithubItem>
  readonly decisions: ReadonlyArray<GraphNode>
  // Goals and actions in the lane, and how many are completed.
  readonly done: number
  readonly total: number
}

export interface OptionChoice {
  readonly option: GraphNode
  readonly verdict: "chosen" | "rejected" | "open"
  readonly decision: GraphNode | undefined
  readonly rationale: string | undefined
}

export interface DecisionChain {
  readonly goal: GraphNode
  readonly options: ReadonlyArray<OptionChoice>
  readonly decisions: ReadonlyArray<GraphNode>
  readonly actions: ReadonlyArray<GraphNode>
  readonly outcomes: ReadonlyArray<GraphNode>
  readonly observations: ReadonlyArray<GraphNode>
}

export interface Kpis {
  readonly pages: number
  readonly goals: number
  readonly goalsCompleted: number
  readonly decisions: number
  readonly chosen: number
  readonly rejected: number
  readonly actionsCompleted: number
  readonly outcomes: number
  readonly issuesOpen: number
  readonly issuesClosed: number
  readonly prsMerged: number
}

// ---------------------------------------------------------------------------------------------------
// Pure functions
// ---------------------------------------------------------------------------------------------------

// Three-way comparison in UTF-16 code-unit order, as the page listing does: no locale takes part.
const compareText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0)

const REPO = "https://github.com/cchalc/holms-mechanical"

// The lane of a content page, from its tags. The first tag that names a lane decides; a page with no
// such tag is platform work.
const TagLanes: ReadonlyMap<string, Workstream> = new Map<string, Workstream>([
  ["why-tilbury", "research"],
  ["deep-research", "research"],
  ["research", "research"],
  ["industry", "research"],
  ["user-research", "research"],
  ["competitors", "research"],
  ["competitive-analysis", "research"],
  ["prospects", "research"],
  ["switch-signals", "research"],
  ["personas", "research"],
  ["segments", "research"],
  ["baseline", "research"],
  ["summary", "research"],
  ["marketing", "marketing"],
  ["social", "marketing"],
  ["social-media", "marketing"],
  ["campaign", "marketing"],
  ["brand", "marketing"],
  ["positioning", "marketing"],
  ["voice", "marketing"],
  ["seo", "marketing"],
  ["content", "marketing"],
  ["blog", "marketing"],
  ["copy", "marketing"],
  ["email", "marketing"],
  ["calendar", "marketing"],
  ["drafts", "marketing"],
  ["pomelli", "marketing"],
  ["operations", "operations"],
  ["automation", "operations"],
  ["roadmap", "operations"],
  ["use-cases", "operations"],
  ["shop-ops", "operations"],
  ["cvse", "operations"],
  ["invoices", "operations"],
  ["documents", "operations"],
  ["tires", "operations"],
  ["scheduling", "operations"],
  ["declined-work", "operations"],
  ["kpis", "operations"],
  ["customer-journey", "operations"],
  ["decisions", "collaboration"],
  ["how-we-work", "collaboration"],
  ["owner", "collaboration"],
  ["github", "collaboration"],
  ["fizzy", "collaboration"]
])

export const workstreamOfTags = (tags: ReadonlyArray<string>): Workstream => {
  for (const tag of tags) {
    const lane = TagLanes.get(tag)
    if (lane !== undefined) return lane
  }
  return "platform"
}

const dayOf = (instant: string): string => instant.slice(0, 10)

// Newest date first; then kind; then title; then the link; then the lane, so the order is total.
const byTimeline = (a: TimelineEvent, b: TimelineEvent): number =>
  compareText(b.date, a.date) ||
  compareText(a.kind, b.kind) ||
  compareText(a.title, b.title) ||
  compareText(a.href ?? "", b.href ?? "") ||
  compareText(a.workstream, b.workstream)

// Every dated thing the room shows: routable pages, goals, decisions and outcomes from the graph, merged
// pull requests, and closed issues. Undated pages are left out. Returns a new, sorted array.
export const timelineOf = (snapshot: Snapshot, pages: ReadonlyArray<Page>): ReadonlyArray<TimelineEvent> => {
  const events: Array<TimelineEvent> = []
  for (const page of pages) {
    if (!isRoutable(page) || page.date === undefined) continue
    events.push({ date: page.date, kind: "page", title: page.title, workstream: workstreamOfTags(page.tags), href: `/${page.slug}` })
  }
  for (const node of snapshot.graph.nodes) {
    if (node.type !== "goal" && node.type !== "decision" && node.type !== "outcome") continue
    events.push({ date: dayOf(node.created_at), kind: node.type, title: node.title, workstream: node.workstream })
  }
  for (const item of snapshot.github) {
    if (item.kind === "pr" && item.state === "merged" && item.merged_at !== null) {
      events.push({ date: dayOf(item.merged_at), kind: "pr", title: item.title, workstream: item.workstream, href: `${REPO}/pull/${item.number}` })
    }
    if (item.kind === "issue" && item.state === "closed" && item.closed_at !== null) {
      events.push({ date: dayOf(item.closed_at), kind: "issue", title: item.title, workstream: item.workstream, href: `${REPO}/issues/${item.number}` })
    }
  }
  return events.sort(byTimeline)
}

// The events in the chosen lanes, in their order. All five lanes give back the whole timeline.
export const filterTimeline = (events: ReadonlyArray<TimelineEvent>, lanes: ReadonlyArray<Workstream>): ReadonlyArray<TimelineEvent> => {
  const keep = new Set<Workstream>(lanes)
  return events.filter((event) => keep.has(event.workstream))
}

export const openIssuesOf = (snapshot: Snapshot): ReadonlyArray<GithubItem> =>
  snapshot.github
    .filter((item) => item.kind === "issue" && item.state === "open")
    .sort((a, b) => a.number - b.number)

// One summary per lane, in lane order. `done` and `total` count the goals and actions in the lane.
export const workstreamsOf = (snapshot: Snapshot, pages: ReadonlyArray<Page>): ReadonlyArray<WorkstreamSummary> => {
  const open = openIssuesOf(snapshot)
  return Workstreams.map((lane): WorkstreamSummary => {
    const nodes = snapshot.graph.nodes.filter((node) => node.workstream === lane)
    const workItems = nodes.filter((node) => node.type === "goal" || node.type === "action")
    return {
      workstream: lane,
      pages: pages.filter((page) => isRoutable(page) && workstreamOfTags(page.tags) === lane),
      issues: open.filter((issue) => issue.workstream === lane),
      decisions: nodes.filter((node) => node.type === "decision"),
      done: workItems.filter((node) => node.status === "completed").length,
      total: workItems.length
    }
  })
}

const byCreated = (a: GraphNode, b: GraphNode): number => compareText(a.created_at, b.created_at) || compareText(a.id, b.id)

// One chain per goal, newest goal first. A chain holds what the goal reaches on the way, without passing
// through another goal: its options (with the verdict and reason from the option's edge to a decision),
// decisions, actions, outcomes and observations, oldest first.
export const decisionChains = (snapshot: Snapshot): ReadonlyArray<DecisionChain> => {
  const nodes = new Map(snapshot.graph.nodes.map((node) => [node.id, node] as const))
  const outgoing = new Map<string, Array<GraphEdge>>()
  for (const edge of snapshot.graph.edges) {
    outgoing.set(edge.from, [...(outgoing.get(edge.from) ?? []), edge])
  }
  const reach = (start: string): ReadonlyArray<GraphNode> => {
    const seen = new Set<string>([start])
    const stack = [start]
    while (stack.length > 0) {
      for (const edge of outgoing.get(stack.pop()!) ?? []) {
        if (seen.has(edge.to) || nodes.get(edge.to)?.type === "goal") continue
        seen.add(edge.to)
        stack.push(edge.to)
      }
    }
    seen.delete(start)
    return [...seen].flatMap((id) => nodes.get(id) ?? []).sort(byCreated)
  }
  const goals = snapshot.graph.nodes.filter((node) => node.type === "goal").sort((a, b) => byCreated(b, a))
  return goals.map((goal): DecisionChain => {
    const members = reach(goal.id)
    const ofTypes = (...types: ReadonlyArray<NodeType>) => members.filter((node) => types.includes(node.type))
    const decisions = ofTypes("decision")
    const decisionIds = new Set(decisions.map((node) => node.id))
    const options = ofTypes("option").flatMap((option): ReadonlyArray<OptionChoice> => {
      const verdicts = (outgoing.get(option.id) ?? []).filter(
        (edge) => (edge.type === "chosen" || edge.type === "rejected") && decisionIds.has(edge.to)
      )
      if (verdicts.length > 0) {
        return verdicts.map((edge): OptionChoice => ({
          option,
          verdict: edge.type === "chosen" ? "chosen" : "rejected",
          decision: nodes.get(edge.to),
          rationale: edge.rationale
        }))
      }
      // No decision edge says it, so the option's own status decides. A rejected, abandoned or superseded
      // option is rejected. A completed one was chosen only when it leads into a decision. Anything else
      // is still open.
      if (option.status === "rejected" || option.status === "abandoned" || option.status === "superseded") {
        return [{ option, verdict: "rejected", decision: undefined, rationale: undefined }]
      }
      const leadsTo = (outgoing.get(option.id) ?? []).find((edge) => edge.type === "leads_to" && decisionIds.has(edge.to))
      if (option.status === "completed" && leadsTo !== undefined) {
        return [{ option, verdict: "chosen", decision: nodes.get(leadsTo.to), rationale: undefined }]
      }
      return [{ option, verdict: "open", decision: undefined, rationale: undefined }]
    })
    return {
      goal,
      options,
      decisions,
      actions: ofTypes("action"),
      outcomes: ofTypes("outcome"),
      observations: ofTypes("observation", "revisit")
    }
  })
}

// The numbers the overview's cards show. Pages are the routable ones.
export const kpisOf = (snapshot: Snapshot, pages: ReadonlyArray<Page>): Kpis => {
  const nodes = snapshot.graph.nodes
  const count = (type: NodeType) => nodes.filter((node) => node.type === type).length
  const edges = (type: EdgeType) => snapshot.graph.edges.filter((edge) => edge.type === type).length
  const issues = snapshot.github.filter((item) => item.kind === "issue")
  return {
    pages: pages.filter(isRoutable).length,
    goals: count("goal"),
    goalsCompleted: nodes.filter((node) => node.type === "goal" && node.status === "completed").length,
    decisions: count("decision"),
    chosen: edges("chosen"),
    rejected: edges("rejected"),
    actionsCompleted: nodes.filter((node) => node.type === "action" && node.status === "completed").length,
    outcomes: count("outcome"),
    issuesOpen: issues.filter((item) => item.state === "open").length,
    issuesClosed: issues.filter((item) => item.state === "closed").length,
    prsMerged: snapshot.github.filter((item) => item.kind === "pr" && item.state === "merged").length
  }
}
