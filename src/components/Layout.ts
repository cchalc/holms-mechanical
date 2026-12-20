import type { Page } from "#domain/Page"
import { AppRoute } from "#routes"
import type { View } from "effect/ui"
import type { Html } from "effect/ui/html"

export const siteTitle = "Project notes"

// The site frame: a header with the site title and a nav of pages, then the page in `main`. The
// title is an anchor rather than a heading, so each page has exactly one h1 of its own. A stateless
// wrapper, so it is a plain function of `h` and not a component.
export const Layout = <Msg, C extends View.Children<Msg>>(h: Html.H<Msg>, options: {
  readonly listed: ReadonlyArray<Page>
  readonly children: C
}) =>
  h.div.class("site").children(
    h.header.class("site-header").children(
      h.a.attr("href", AppRoute.Home.href()).class("site-title").children(siteTitle),
      h.nav.attr("aria-label", "Pages").children(
        h.ul.class("nav-list").children(
          h.li.key("home").children(h.a.attr("href", AppRoute.Home.href()).children("Home")),
          h.li.key("findings").children(h.a.attr("href", AppRoute.Findings.href()).children("Findings")),
          h.li.key("project").children(h.a.attr("href", AppRoute.Project.href()).children("Project room")),
          options.listed.map((page) =>
            h.li.key(page.slug).children(
              h.a.attr("href", AppRoute.Page.href({ params: { slug: page.slug } })).children(page.title)
            )
          )
        )
      )
    ),
    h.main.children(options.children)
  )
