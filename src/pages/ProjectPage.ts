import { Frame } from "#components/project/Frame"
import { ChoiceSheetView } from "#components/project/ChoiceSheetView"
import { DecisionsView } from "#components/project/DecisionsView"
import { OverviewView } from "#components/project/OverviewView"
import { projectCss } from "#components/project/theme"
import { TimelineView } from "#components/project/TimelineView"
import { WorkstreamsView } from "#components/project/WorkstreamsView"
import type { ProjectData } from "#content/Project"
import { ProjectSection } from "#domain/Project"
import { AppRoute } from "#routes"
import { Schema } from "effect"
import { Head } from "effect/ui"
import { Html, HtmlHead } from "effect/ui/html"

// The room's data, passed in by the root as FindingsPage's overview is. The guard names the fields the
// screens read, so a value of another shape fails at the props boundary, not inside a view.
const RoomData = Schema.declare(
  (u: unknown): u is ProjectData =>
    typeof u === "object" && u !== null &&
    ["asOf", "source", "initiatives", "timeline", "workstreams", "chains", "kpis", "openIssues", "pages"]
      .every((key) => key in u)
)

// The Project room page at /project and its four sections. It is thin: it sets the document head, the room's
// theme, and picks the section's view. The frame draws the page's one h1 and the sub-nav.
const titles: Readonly<Record<ProjectSection, string>> = {
  overview: "Project room",
  timeline: "Project room: timeline",
  workstreams: "Project room: workstreams",
  decisions: "Project room: decisions",
  choose: "Project room: choose"
}

const pathOf = (section: ProjectSection): string =>
  section === "overview" ? AppRoute.Project.href() : AppRoute.ProjectSection.href({ params: { section } })

export const ProjectPage = Html.component({
  name: "ProjectPage",
  props: Schema.Struct({ section: ProjectSection, data: RoomData }),
  model: Schema.Struct({}),
  message: Schema.Never
}).make({
  init: () => ({}),
  update: ($) => $.model,
  head: ({ props }) => [
    Head.title(titles[props.section]),
    HtmlHead.link({ rel: "canonical", href: pathOf(props.section) }),
    HtmlHead.style(projectCss, { key: "project-theme" })
  ],
  view: (h) => {
    const { section, data } = h.props
    return Frame(h, {
      section,
      asOf: data.asOf,
      children: [
        section === "overview"
          ? OverviewView(h, data)
          : section === "timeline"
          ? TimelineView(h, data)
          : section === "workstreams"
          ? WorkstreamsView(h, data)
          : section === "decisions"
          ? DecisionsView(h, data)
          : ChoiceSheetView(h, data)
      ]
    })
  }
})
