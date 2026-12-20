import { Schema } from "effect"
import type { Page } from "#domain/Page"
import { Snapshot, StrictDecode } from "#domain/Project"

// A small snapshot with one goal per lane that has work in it, one rejected option, one open issue,
// one closed issue and one merged pull request. Decoded with the strict options, so a fixture that
// drifts from the contract fails here first.
const raw = {
  version: 1,
  generated_at: "2026-12-20T10:00:00Z",
  source: { graph: "decision graph (working copy)", github: "GitHub issues and pull requests" },
  graph: {
    nodes: [
      { id: "g1", type: "goal", title: "Marketing kickstart", status: "active", created_at: "2026-12-19T22:00:00Z", workstream: "marketing" },
      { id: "o1", type: "option", title: "Use free tools", status: "completed", created_at: "2026-12-19T22:01:00Z", workstream: "marketing" },
      { id: "o2", type: "option", title: "Hire a marketer", status: "rejected", created_at: "2026-12-19T22:02:00Z", workstream: "marketing" },
      { id: "d1", type: "decision", title: "Choose free tools", status: "completed", created_at: "2026-12-19T22:03:00Z", workstream: "marketing" },
      { id: "a1", type: "action", title: "Set up Buffer", status: "completed", created_at: "2026-12-19T22:04:00Z", commit: "abc1234", workstream: "marketing" },
      { id: "out1", type: "outcome", title: "Buffer connected", status: "completed", created_at: "2026-12-20T09:00:00Z", workstream: "marketing" },
      { id: "g2", type: "goal", title: "Fizzy sync", status: "pending", created_at: "2026-12-20T08:00:00Z", workstream: "collaboration" },
      { id: "ob1", type: "observation", title: "Fizzy ignores comments", status: "completed", created_at: "2026-12-20T08:05:00Z", workstream: "collaboration" }
    ],
    edges: [
      { from: "g1", to: "o1", type: "leads_to" },
      { from: "g1", to: "o2", type: "leads_to" },
      { from: "o1", to: "d1", type: "chosen", rationale: "free and enough" },
      { from: "o2", to: "d1", type: "rejected", rationale: "paid" },
      { from: "d1", to: "a1", type: "leads_to" },
      { from: "a1", to: "out1", type: "leads_to" },
      { from: "g2", to: "ob1", type: "leads_to" }
    ]
  },
  github: [
    { number: 5, kind: "issue", title: "Prototype: CVSE board", state: "open", labels: ["enhancement"], workstream: "operations", created_at: "2026-12-18T10:00:00Z", closed_at: null, merged_at: null },
    { number: 9, kind: "issue", title: "Marketing kickstart: plan", state: "closed", labels: [], workstream: "marketing", created_at: "2026-12-18T11:00:00Z", closed_at: "2026-12-20T10:00:00Z", merged_at: null },
    { number: 20, kind: "pr", title: "Add marketing plan", state: "merged", labels: [], workstream: "marketing", created_at: "2026-12-19T11:00:00Z", closed_at: "2026-12-19T12:00:00Z", merged_at: "2026-12-19T12:00:00Z" }
  ]
}

export const fixtureSnapshot = (): Snapshot => Schema.decodeUnknownSync(Snapshot)(structuredClone(raw), StrictDecode)

export const fixturePages = (): ReadonlyArray<Page> => [
  { slug: "marketing-plan", title: "Marketing plan", summary: "The plan.", date: "2026-12-19", tags: ["marketing", "plan"], draft: false },
  { slug: "index", title: "Home", summary: "Home.", date: undefined, tags: [], draft: false },
  { slug: "draft-page", title: "Draft", summary: "Draft.", date: "2026-12-20", tags: ["marketing"], draft: true }
]
