// The workstreams screen: one tab per lane. The first lane is selected on the server; a tab shows its
// panel: the lane's progress, its pages, its open and closed issues, and its decisions. The view draws no
// h1: the frame draws the page's one heading.
import { Schema } from "effect"
import { UiSchema } from "effect/ui"
import { Html, HtmlHead } from "effect/ui/html"
import { makeTabs, Progress } from "effect/ui/kit"
import type { ProjectData } from "#content/Project"
import { type TimelineEvent, type WorkstreamSummary, Workstream, Workstreams } from "#domain/Project"
import { issueUrl, laneBlurb, laneName } from "#components/project/labels"
import { workstreamsCss } from "#components/project/workstreams.css"

const LaneTabs = makeTabs({ value: Workstream })
const laneTabs = Workstreams.map((value) => ({ value }))

const LaneList = Schema.declare((u: unknown): u is ReadonlyArray<WorkstreamSummary> => Array.isArray(u))
const ClosedList = Schema.declare((u: unknown): u is ReadonlyArray<TimelineEvent> => Array.isArray(u))

const LaneMessage = UiSchema.TaggedEnum({ OpenedLane: { lane: Workstream } })

const WorkstreamTabs = Html.component({
  name: "ProjectWorkstreams",
  props: Schema.Struct({ lanes: LaneList, closed: ClosedList }),
  model: Schema.Struct({ lane: Workstream }),
  message: LaneMessage
}).make({
  init: () => ({ lane: "research" as const }),
  update: { OpenedLane: ($, { lane }) => $.evolve({ lane }) },
  head: () => [HtmlHead.style(workstreamsCss, { key: "project-workstreams" })],
  view: (h, model) => {
    const { lanes, closed } = h.props
    return h.div.class("project-workstreams").children(
      LaneTabs(h, {
        props: { value: model.lane, tabs: laneTabs },
        onEmit: { Selected: ({ value }) => LaneMessage.OpenedLane({ lane: value }) },
        view: (parts) =>
          parts.root(h.div.class("project-tabs")).children(
            parts.list(h.div.class("project-tablist").attr("aria-label", "Lanes")).children(
              laneTabs.map(({ value }) => parts.tab({ element: h.button.class("project-tag"), value }).children(laneName[value]))
            ),
            laneTabs.map(({ value }) => {
              const summary = lanes.find((lane) => lane.workstream === value)
              const issuesClosed = closed.filter((event) => event.workstream === value)
              return parts.panel({ element: h.div.class("project-panel"), value })?.children(
                h.h2.children(laneName[value]),
                h.p.children(laneBlurb[value]),
                summary === undefined
                  ? h.p.children("No data for this lane.")
                  : [
                    Progress(h, {
                      key: value,
                      props: {
                        value: summary.done,
                        min: 0,
                        max: Math.max(summary.total, 1),
                        valueText: `${summary.done} of ${summary.total} goals and actions done`
                      },
                      view: (progress) =>
                        progress.root(h.div.class("project-progress")).children(
                          progress.label(h.span.class("project-kpi-label")).children("Goals and actions done"),
                          progress.track(h.div.class("track")).children(
                            progress.indicator(
                              h.div.class("fill").attr("style", `width: ${summary.total === 0 ? 0 : Math.round((summary.done / summary.total) * 100)}%`)
                            )
                          )
                        )
                    }),
                    h.p.children(
                      `${summary.done} of ${summary.total} goals and actions done. ${summary.pages.length} pages, ${summary.issues.length} open issues, ${issuesClosed.length} closed.`
                    ),
                    h.div.class("project-grid").children(
                      h.section.class("project-card").children(
                        h.h3.children("Pages"),
                        summary.pages.length === 0
                          ? h.p.children("No pages in this lane yet.")
                          : h.ul.class("project-list").children(
                            summary.pages.map((page) =>
                              h.li.key(page.slug).children(h.a.attr("href", `/${page.slug}`).children(page.title))
                            )
                          )
                      ),
                      h.section.class("project-card").children(
                        h.h3.children("Issues"),
                        summary.issues.length + issuesClosed.length === 0
                          ? h.p.children("No issues in this lane.")
                          : h.ul.class("project-list").children(
                            [
                              ...summary.issues.map((item) =>
                                h.li.key(`open-${item.number}`).children(
                                  h.span.class("project-tag").children("Open"),
                                  h.a.attr("href", issueUrl(item.number)).children(`#${item.number} ${item.title}`)
                                )
                              ),
                              ...issuesClosed.map((event) =>
                                h.li.key(`closed-${event.href ?? event.title}`).children(
                                  h.span.class("project-tag").children("Closed"),
                                  h.a.attr("href", event.href ?? "#").children(event.title)
                                )
                              )
                            ]
                          )
                      ),
                      h.section.class("project-card").children(
                        h.h3.children("Decisions"),
                        summary.decisions.length === 0
                          ? h.p.children("No decisions in this lane yet.")
                          : h.ul.class("project-list").children(
                            summary.decisions.map((node) => h.li.key(node.id).children(node.title))
                          )
                      )
                    )
                  ]
              )
            })
          )
      })
    )
  }
})

export const WorkstreamsView = <Msg>(h: Html.H<Msg>, data: ProjectData) =>
  WorkstreamTabs(h, {
    key: "workstreams",
    props: { lanes: data.workstreams, closed: data.timeline.filter((event) => event.kind === "issue") }
  })
