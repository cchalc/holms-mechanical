import { projectData } from "#content/Project"
import { Frame } from "#components/project/Frame"
import { projectCss } from "#components/project/theme"
import { ChoiceSheetView } from "#components/project/ChoiceSheetView"
import { DecisionsView } from "#components/project/DecisionsView"
import { OverviewView } from "#components/project/OverviewView"
import { TimelineView } from "#components/project/TimelineView"
import { WorkstreamsView } from "#components/project/WorkstreamsView"
import { ProjectSection } from "#domain/Project"
import { AppRoute } from "#routes"
import { Schema } from "effect"
import { Head } from "effect/ui"
import { Html, HtmlHead } from "effect/ui/html"

// The Project room page at /project and its four sections. It is thin: it sets the document head, the
// room's theme, and picks the section's view. The frame draws the page's one h1 and the sub-nav.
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
  props: Schema.Struct({ section: ProjectSection }),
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
    const section = h.props.section
    return Frame(h, {
      section,
      asOf: projectData.asOf,
      children: [
        section === "overview"
          ? OverviewView(h, projectData)
          : section === "timeline"
          ? TimelineView(h, projectData)
          : section === "workstreams"
          ? WorkstreamsView(h, projectData)
          : section === "decisions"
          ? DecisionsView(h, projectData)
          : ChoiceSheetView(h, projectData)
      ]
    })
  }
})
