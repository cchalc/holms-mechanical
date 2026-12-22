import type { ProjectSection } from "#domain/Project"
import { AppRoute } from "#routes"
import type { View } from "effect/ui"
import { type Html } from "effect/ui/html"
import { NavigationLinks } from "effect/ui/kit"

// The one h1 of each room page. The section views below never render an h1: this frame draws it.
// The overview's h1 is the room's headline, and the sub-pages take the section's name.
export const headingOf: Readonly<Record<ProjectSection, string>> = {
  overview: "Keep moving. See everything.",
  timeline: "Timeline",
  workstreams: "Workstreams",
  decisions: "Decisions",
  choose: "Choose what goes ahead"
}

// The room's sub-navigation, in order. The overview's link is the room's own path. The links are built on each
// render, not at import: a link printed before the server layer sets its base path carries no base path.
const sectionsOf = (): ReadonlyArray<{ readonly section: ProjectSection; readonly label: string; readonly path: string }> => [
  { section: "overview", label: "Overview", path: AppRoute.Project.href() },
  { section: "timeline", label: "Timeline", path: AppRoute.ProjectSection.href({ params: { section: "timeline" } }) },
  { section: "workstreams", label: "Workstreams", path: AppRoute.ProjectSection.href({ params: { section: "workstreams" } }) },
  { section: "decisions", label: "Decisions", path: AppRoute.ProjectSection.href({ params: { section: "decisions" } }) },
  { section: "choose", label: "Choose", path: AppRoute.ProjectSection.href({ params: { section: "choose" } }) }
]

// The room's frame: a navy band with the yellow rule, the page's one h1, a section sub-nav and the date
// the data was taken. A plain function of `h`, like the site Layout, so it takes its children as a view.
export const Frame = <Msg, C extends View.Children<Msg>>(h: Html.H<Msg>, options: {
  readonly section: ProjectSection
  readonly asOf: string
  readonly children: C
}) =>
  h.div.class("project").children(
    h.div.class("project-band").children(
      h.div.class("project-band-inner").children(
        h.p.class("project-eyebrow").children("Project room"),
        h.h1.children(headingOf[options.section]),
        h.p.class("project-asof").children(
          "As of ",
          h.time.attr("datetime", options.asOf).children(options.asOf.slice(0, 10))
        )
      )
    ),
    NavigationLinks(h, {
      view: (links) =>
        links.root(h.nav.class("project-subnav").attr("aria-label", "Project room")).children(
          links.list(h.ul).children(
            sectionsOf().map((entry) =>
              links.item(h.li.key(entry.section)).children(
                links.link({ element: h.a.attr("href", entry.path), active: entry.section === options.section })
                  .children(entry.label)
              )
            )
          )
        )
    }),
    h.div.class("project-main").children(options.children)
  )
