import { Schema } from "effect"
import type { Page } from "#domain/Page"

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

// The seven sections of the room, in the order the sub-nav shows them.
export const ProjectSections = ["overview", "timeline", "workstreams", "decisions", "choose"] as const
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

export const EdgeType = Schema.Literals(["leads_to", "chosen", "rejected", "enables"])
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
  effort: Schema.Literals(["S", "M", "L"]),
  // The content page (slug) that proposes the idea.
  source: Kebab,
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
