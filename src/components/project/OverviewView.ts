import type { ProjectData } from "#content/Project"
import type { Workstream } from "#domain/Project"
import { AppRoute } from "#routes"
import type { Html } from "effect/ui/html"
import { Meter } from "effect/ui/kit"

// The room's story screen: what the shop is doing, in numbers and five lanes, and what is next. The
// h1 is the frame's; this view has the lede and the sections below it.
const lanes: Readonly<Record<Workstream, { readonly title: string; readonly pitch: string }>> = {
  research: { title: "Research", pitch: "Who the shop serves, who else serves them, and who to call first." },
  marketing: { title: "Marketing", pitch: "The posts, reviews and emails that bring customers back in." },
  operations: { title: "Operations and automation", pitch: "The shop jobs done by hand today, and what gets automated next." },
  platform: { title: "Platform", pitch: "The plumbing behind this site: builds, tests and the agents that run them." },
  collaboration: { title: "Collaboration", pitch: "Where work is tracked and decided with the owner: issues, cards and decisions." }
}

const issueUrl = (number: number): string => `https://github.com/cchalc/holms-mechanical/issues/${number}`

// A KPI card. The goals card is a meter: the share of goals that are done.
const kpiCard = <Msg>(h: Html.H<Msg>, label: string, value: number, note: string) =>
  h.div.class("project-card").children(
    h.p.class("project-kpi-label").children(label),
    h.p.class("project-kpi-value").children(String(value)),
    h.p.class("project-kpi-note").children(note)
  )

export const OverviewView = <Msg>(h: Html.H<Msg>, data: ProjectData) => {
  const kpis = data.kpis
  const meter = Meter(h, {
    props: {
      value: kpis.goalsCompleted,
      max: Math.max(kpis.goals, 1),
      valueText: `${kpis.goalsCompleted} of ${kpis.goals} goals done`
    },
    view: (part) =>
      part.root(h.div.class("project-card project-meter")).children(
        part.label(h.span.class("label")).children("Goals done"),
        part.value(h.span.class("value")),
        part.track(h.div.class("track")).children(
          part.indicator(h.div.class("fill").attr("style", `width: ${Math.round((kpis.goalsCompleted / Math.max(kpis.goals, 1)) * 100)}%`))
        )
      )
  })
  const next = data.openIssues.slice(0, 3)
  const proposals = data.initiatives.slice(0, 3)
  return h.div.children(
    h.p.class("project-lede").children("Here is what the shop is doing, what has moved, and the calls that are waiting on you."),
    h.section.children(
      h.h2.children("The numbers"),
      h.div.class("project-grid").children(
        kpiCard(h, "Pages", kpis.pages, "Public pages on this site"),
        meter,
        kpiCard(h, "Decisions", kpis.decisions, `${kpis.chosen} chosen, ${kpis.rejected} rejected`),
        kpiCard(h, "Actions done", kpis.actionsCompleted, "Steps finished in the build log"),
        kpiCard(h, "Open issues", kpis.issuesOpen, `${kpis.issuesClosed} closed so far`),
        kpiCard(h, "Pull requests merged", kpis.prsMerged, "Changes that reached main")
      )
    ),
    h.section.children(
      h.h2.children("Five lanes"),
      h.div.class("project-grid").children(
        data.workstreams.map((lane) =>
          h.a.key(lane.workstream).class("project-card").attr("href", AppRoute.ProjectSection.href({ params: { section: "workstreams" } })).children(
            h.h3.children(lanes[lane.workstream].title),
            h.p.children(lanes[lane.workstream].pitch),
            h.p.class("project-kpi-note").children(`${lane.done} of ${lane.total} goals and steps done, ${lane.pages.length} pages, ${lane.issues.length} open issues`)
          )
        )
      )
    ),
    h.section.children(
      h.h2.children("What's next"),
      h.div.class("project-grid").children(
        h.div.class("project-card").children(
          h.h3.children("Open issues"),
          next.length === 0
            ? h.p.children("No open issues right now.")
            : h.ul.class("project-list").children(
              next.map((item) =>
                h.li.key(`issue-${item.number}`).children(h.a.attr("href", issueUrl(item.number)).children(item.title))
              )
            )
        ),
        h.div.class("project-card").children(
          h.h3.children("Proposed for the shop"),
          proposals.length === 0
            ? h.p.children("Nothing is waiting for a decision.")
            : h.ul.class("project-list").children(
              proposals.map((item) => h.li.key(item.id).children(item.title, h.span.children(` (${item.area})`)))
            )
        )
      )
    ),
    h.section.children(
      h.a.class("project-button is-primary").attr("href", AppRoute.ProjectSection.href({ params: { section: "choose" } })).children("Choose what goes ahead"),
      h.a.class("project-button").attr("href", AppRoute.ProjectSection.href({ params: { section: "timeline" } })).children("See the timeline")
    )
  )
}
