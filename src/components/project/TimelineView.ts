// The timeline screen: every dated event, newest day first, with a lane filter. The pressed lanes are the
// screen's model; the list is what filterTimeline keeps of the timeline, grouped by day. The view draws no
// h1: the frame draws the page's one heading.
import { Schema } from "effect"
import { UiSchema } from "effect/ui"
import { Html, HtmlHead } from "effect/ui/html"
import { Collapsible, ToggleGroup } from "effect/ui/kit"
import { AppRoute } from "#routes"
import { filterTimeline, type TimelineEvent, Workstream, Workstreams } from "#domain/Project"
import type { ProjectData } from "#content/Project"
import { dayLabel, kindLabel, kindMeaning, laneName, shortDay } from "#components/project/labels"
import { timelineCss } from "#components/project/timeline.css"

export interface DayGroup {
  readonly date: string
  readonly events: ReadonlyArray<TimelineEvent>
}

// Consecutive events on one day form one group, in the order they were given. The input is newest first,
// so the groups are too, and no event is dropped or repeated.
export const groupByDay = (events: ReadonlyArray<TimelineEvent>): ReadonlyArray<DayGroup> => {
  const groups: Array<{ date: string; events: Array<TimelineEvent> }> = []
  for (const event of events) {
    const last = groups[groups.length - 1]
    if (last !== undefined && last.date === event.date) last.events.push(event)
    else groups.push({ date: event.date, events: [event] })
  }
  return groups
}

const EventList = Schema.declare((u: unknown): u is ReadonlyArray<TimelineEvent> => Array.isArray(u))

// The filter's value is the set of pressed items. "all" stands for no lane chosen, which shows every lane.
const ALL = "all"
const isLane = (value: string): value is Workstream => (Workstreams as ReadonlyArray<string>).includes(value)
const pressedOf = (lanes: ReadonlyArray<Workstream>): ReadonlyArray<string> => (lanes.length === 0 ? [ALL] : lanes)

// Where an entry links: a page by its route (so the site's base path is printed under the route), a
// GitHub link as it is, and a graph entry to the decisions screen, which is where the record is read.
const hrefOf = (event: TimelineEvent): string => {
  if (event.href === undefined) return AppRoute.ProjectSection.href({ params: { section: "decisions" } })
  return event.href.startsWith("/") ? AppRoute.Page.href({ params: { slug: event.href.slice(1) } }) : event.href
}

const LaneMessage = UiSchema.TaggedEnum({ ToggledLanes: { value: Schema.Array(Schema.String) } })

// A disclosure per entry: what kind of record it is, and when and where it sits. Its state is its own.
const DetailMessage = UiSchema.TaggedEnum({ ToggledDetail: { open: Schema.Boolean } })
const EventDetail = Html.component({
  name: "ProjectEventDetail",
  props: Schema.Struct({
    title: Schema.String,
    kind: Schema.String,
    meaning: Schema.String,
    lane: Schema.String,
    date: Schema.String
  }),
  model: Schema.Struct({ open: Schema.Boolean }),
  message: DetailMessage
}).make({
  init: () => ({ open: false }),
  update: { ToggledDetail: ($, { open }) => $.evolve({ open }) },
  view: (h, model) =>
    Collapsible(h, {
      props: { open: model.open },
      onEmit: {
        Toggled: ({ open }) => DetailMessage.ToggledDetail({ open }),
        Settled: () => undefined
      },
      view: (collapsible) =>
        collapsible.root(h.div.class("project-detail")).children(
          collapsible.trigger(h.button.class("project-button").attr("aria-label", `Details: ${h.props.title}`)).children("Details"),
          collapsible.panel(h.div.class("project-detail-panel"))?.children(
            h.p.children(h.props.meaning),
            h.p.children(`${h.props.kind} in ${h.props.lane}, ${h.props.date}.`)
          )
        )
    })
})

const Timeline = Html.component({
  name: "ProjectTimeline",
  props: Schema.Struct({ events: EventList }),
  model: Schema.Struct({ lanes: Schema.Array(Workstream) }),
  message: LaneMessage
}).make({
  init: () => ({ lanes: [] }),
  head: () => [HtmlHead.style(timelineCss, { key: "project-timeline" })],
  update: {
    // Pressing "all" clears the lanes. Pressing a lane adds it to the chosen set and drops "all".
    ToggledLanes: ($, { value }) => {
      const before = pressedOf($.model.lanes)
      const pressed = value.filter((item) => !before.includes(item))
      return $.evolve({ lanes: pressed.includes(ALL) ? [] : value.filter(isLane) })
    }
  },
  view: (h, model) => {
    const events = h.props.events
    const shown = filterTimeline(events, model.lanes.length === 0 ? Workstreams : model.lanes)
    const position = new Map(events.map((event, index) => [event, index] as const))
    const days = groupByDay(shown)
    return h.div.class("project-timeline").children(
      h.p.class("project-lede").children(
        "Pages, goals, decisions, outcomes, merged pull requests and closed issues, newest day first. Filter by lane, then open an entry for its detail."
      ),
      ToggleGroup(h, {
        props: {
          value: pressedOf(model.lanes),
          items: [{ value: ALL }, ...Workstreams.map((value) => ({ value }))],
          multiple: true
        },
        onEmit: ({ value }) => LaneMessage.ToggledLanes({ value }),
        view: (group) =>
          group.root(h.div.class("project-chips").attr("aria-label", "Filter events by lane")).children(
            group.item({ element: h.button.class("project-tag"), value: ALL }).children(`All lanes ${events.length}`),
            Workstreams.map((value) =>
              group.item({ element: h.button.class("project-tag"), value }).children(
                `${laneName[value]} ${events.filter((event) => event.workstream === value).length}`
              )
            )
          )
      }),
      h.p.class("project-count").attr("aria-live", "polite").children(`Showing ${shown.length} of ${events.length} events.`),
      shown.length === 0
        ? h.p.children("No events in these lanes.")
        : days.map((group) =>
          h.section.key(group.date).class("timeline-day").children(
            h.h2.children(h.time.attr("datetime", group.date).children(dayLabel(group.date))),
            h.ol.class("timeline").children(
              group.events.map((event) => {
                const index = position.get(event) ?? 0
                return h.li.key(`e${index}`).children(
                  h.div.class("timeline-row").children(
                    h.time.attr("datetime", event.date).children(shortDay(event.date)),
                    h.span.class("project-tag").children(laneName[event.workstream]),
                    h.span.class("project-tag").children(kindLabel[event.kind])
                  ),
                  h.a.attr("href", hrefOf(event)).children(event.title),
                  EventDetail(h, {
                    key: `d${index}`,
                    props: {
                      title: event.title,
                      kind: kindLabel[event.kind],
                      meaning: kindMeaning[event.kind],
                      lane: laneName[event.workstream],
                      date: dayLabel(event.date)
                    }
                  })
                )
              })
            )
          )
        )
    )
  }
})

export const TimelineView = <Msg>(h: Html.H<Msg>, data: ProjectData) =>
  Timeline(h, { key: "timeline", props: { events: data.timeline } })
