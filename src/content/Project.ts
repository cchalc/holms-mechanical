import { Schema } from "effect"
import { findEntry, listed, pages } from "#content/Content"
import {
  decisionChains,
  type DecisionChain,
  Initiatives,
  type Initiative,
  kpisOf,
  type Kpis,
  openIssuesOf,
  type GithubItem,
  Snapshot,
  StrictDecode,
  timelineOf,
  type TimelineEvent,
  workstreamsOf,
  type WorkstreamSummary
} from "#domain/Project"

// The two committed data files of the Project room. src/project/snapshot.json is written by
// `just project-data` from the decision graph and GitHub; src/project/initiatives.json is hand-written.
// Both are read at build time, like the Markdown in content/, and decoded here with closed schemas: a
// broken or private field fails the load, so the site never starts with data it cannot vouch for.
const files: Record<string, unknown> = import.meta.glob("/src/project/*.json", { eager: true, import: "default" })

const file = (name: string): unknown => {
  const value = files[`/src/project/${name}`]
  if (value === undefined) throw new Error(`src/project/${name} is missing: run \`just project-data\` or restore the file`)
  return value
}

export const snapshot: Snapshot = Schema.decodeUnknownSync(Snapshot)(file("snapshot.json"), StrictDecode)

export const initiatives: ReadonlyArray<Initiative> = Schema.decodeUnknownSync(Initiatives)(file("initiatives.json"), StrictDecode)

// An initiative cites the page that proposes it. A citation to a missing or draft page is a broken link.
for (const item of initiatives) {
  if (findEntry(item.source) === undefined) {
    throw new Error(`src/project/initiatives.json: ${item.id} cites "${item.source}", which is not a routable page`)
  }
}

export interface ProjectData {
  readonly asOf: string
  readonly source: Snapshot["source"]
  readonly initiatives: ReadonlyArray<Initiative>
  readonly timeline: ReadonlyArray<TimelineEvent>
  readonly workstreams: ReadonlyArray<WorkstreamSummary>
  readonly chains: ReadonlyArray<DecisionChain>
  readonly kpis: Kpis
  readonly openIssues: ReadonlyArray<GithubItem>
  readonly pages: typeof listed
}

// Everything the room's screens read, computed once from the snapshot and the page listing.
export const projectData: ProjectData = {
  asOf: snapshot.generated_at,
  source: snapshot.source,
  initiatives,
  timeline: timelineOf(snapshot, pages),
  workstreams: workstreamsOf(snapshot, pages),
  chains: decisionChains(snapshot),
  kpis: kpisOf(snapshot, pages),
  openIssues: openIssuesOf(snapshot),
  pages: listed
}
