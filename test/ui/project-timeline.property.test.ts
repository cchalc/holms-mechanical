import { groupByDay } from "#components/project/TimelineView"
import { filterTimeline, type TimelineEvent, Workstreams, type Workstream } from "#domain/Project"
import { gen, property } from "@anomaly/tear/pbt"
import { propTest } from "@anomaly/tear/pbt/vitest"
import { describe, expect } from "vitest"

// Grouping by day keeps every event of the filtered timeline exactly once, in the order it was given,
// and each group is one day, with the days newest first. The alphabets are small so days and titles repeat.
const days = ["2026-01-01", "2026-06-15", "2026-06-15", "2026-12-20"]
const kinds = ["page", "goal", "decision", "outcome", "pr", "issue"] as const
const titles = ["Alpha", "alpha", "Beta", "gamma"]
const lane = gen.constantFrom<Workstream>(...Workstreams)

const event = gen
  .tuple(gen.constantFrom(...days), gen.constantFrom(...kinds), gen.constantFrom(...titles), lane)
  .map(([date, kind, title, workstream]) => ({ date, kind, title, workstream }) as TimelineEvent)

// Newest first. The sort is stable, so events on one day keep the order they were generated in.
const timelineGen = gen.array(event, { maxLength: 12 }).map((events) => [...events].sort((a, b) => b.date.localeCompare(a.date)))

describe("groupByDay (properties)", () => {
  propTest(
    "keeps every filtered event exactly once, in order, one day per group, newest day first",
    property(timelineGen, gen.array(lane, { maxLength: 5 }), (events, lanes) => {
      const kept = filterTimeline(events, lanes)
      const groups = groupByDay(kept)
      expect(groups.flatMap((group) => group.events), "grouped-keeps-every-event-in-order").toStrictEqual(kept)
      for (const group of groups) {
        expect(group.events.length > 0, "group-not-empty").toBe(true)
        expect(group.events.every((item) => item.date === group.date), "one-day-per-group").toBe(true)
      }
      for (let i = 1; i < groups.length; i++) {
        expect(groups[i - 1]!.date > groups[i]!.date, "days-newest-first-and-distinct").toBe(true)
      }
    })
  )
})
