// Words and formats shared by the room's timeline, workstreams and decisions screens. Dates are written
// by hand, not with Intl: a server and a browser format a locale differently, and a hydration mismatch
// would follow.
import type { EventKind, NodeStatus, NodeType, Workstream } from "#domain/Project"

export const REPO = "https://github.com/cchalc/holms-mechanical"

export const laneName: Readonly<Record<Workstream, string>> = {
  research: "Research",
  marketing: "Marketing",
  operations: "Operations and automation",
  platform: "Platform",
  collaboration: "Collaboration"
}

export const laneBlurb: Readonly<Record<Workstream, string>> = {
  research: "Who the shop serves, how the market looks, and which fleets might switch.",
  marketing: "Getting found and showing the work, with a free 30-day plan.",
  operations: "Automation use cases ranked by value and by the data the shop already records.",
  platform: "The plumbing: the site, tests, agents, the decision graph and this room.",
  collaboration: "What only the owner can answer, and how work reaches the board."
}

export const kindLabel: Readonly<Record<EventKind, string>> = {
  page: "Page",
  goal: "Goal",
  decision: "Decision",
  outcome: "Outcome",
  pr: "Pull request",
  issue: "Issue"
}

export const kindMeaning: Readonly<Record<EventKind, string>> = {
  page: "A page published on this site.",
  goal: "A goal the owner set for the build.",
  decision: "A choice made between options, recorded when it was made.",
  outcome: "What happened once the work was done.",
  pr: "A pull request merged into main.",
  issue: "A GitHub issue that was closed."
}

export const nodeTypeLabel: Readonly<Record<NodeType, string>> = {
  goal: "Goals",
  option: "Options",
  decision: "Decisions",
  action: "Actions",
  outcome: "Outcomes",
  observation: "Observations",
  revisit: "Revisits"
}

// A node's status, in words. Verdicts on options have their own badges, so "rejected" reads as "Turned down".
export const statusLabel: Readonly<Record<NodeStatus, string>> = {
  pending: "Pending",
  active: "In progress",
  completed: "Done",
  rejected: "Turned down",
  superseded: "Replaced",
  abandoned: "Dropped"
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]

const parts = (day: string): readonly [year: number, month: number, date: number] => {
  const [year = 0, month = 1, date = 1] = day.split("-").map(Number)
  return [year, month, date]
}

// "Saturday 19 December 2026", from a YYYY-MM-DD day.
export const dayLabel = (day: string): string => {
  const [year, month, date] = parts(day)
  // setUTCFullYear, not Date.UTC: Date.UTC reads the years 0 to 99 as 1900 to 1999.
  const when = new Date(0)
  when.setUTCFullYear(year, month - 1, date)
  const weekday = WEEKDAYS[when.getUTCDay()] ?? ""
  return `${weekday} ${date} ${MONTHS[month - 1] ?? ""} ${year}`
}

// "19 Dec", from a YYYY-MM-DD day.
export const shortDay = (day: string): string => {
  const [, month, date] = parts(day)
  return `${date} ${(MONTHS[month - 1] ?? "").slice(0, 3)}`
}

// A commit link on GitHub, from the short hash the snapshot keeps.
export const commitUrl = (short: string): string => `${REPO}/commit/${short}`
export const issueUrl = (number: number): string => `${REPO}/issues/${number}`
