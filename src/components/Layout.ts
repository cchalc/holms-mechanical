import type { Page } from "#domain/Page"
import { AppRoute } from "#routes"
import type { View } from "effect/ui"
import type { Html } from "effect/ui/html"

export const siteTitle = "Project notes"

// The site frame: a header with the shop's wordmark, the site title and a nav of pages, then the page in
// `main`. The title is an anchor rather than a heading, so each page has exactly one h1 of its own. The nav
// keeps the three main links up front and folds every listed page into an "All pages" panel, so the header
// stays one band tall; the panel is inside the same nav, so the nav still links every page. A stateless
// wrapper, so it is a plain function of `h` and not a component. Its look is src/components/siteTheme.ts.
export const Layout = <Msg, C extends View.Children<Msg>>(h: Html.H<Msg>, options: {
  readonly listed: ReadonlyArray<Page>
  // The page's path. The All pages panel is keyed by it, so a reader who picks a page from the open panel
  // lands on the new page with the panel closed.
  readonly path: string
  readonly children: C
}) =>
  h.div.class("site").children(
    h.header.class("site-header").children(
      h.div.class("site-header-inner").children(
        h.a.attr("href", AppRoute.Home.href()).class("site-title").children(
          h.span.class("site-brand").children("Holm's Mechanical"),
          " ",
          h.span.class("site-name").children(siteTitle)
        ),
        h.nav.attr("aria-label", "Pages").children(
          h.ul.class("nav-list").children(
            h.li.key("home").children(h.a.attr("href", AppRoute.Home.href()).children("Home")),
            h.li.key("findings").children(h.a.attr("href", AppRoute.Findings.href()).children("Findings")),
            h.li.key("project").children(h.a.attr("href", AppRoute.Project.href()).children("Project room")),
            h.li.key(`all-pages:${options.path}`).class("nav-all").children(
              h.details.class("site-index").children(
                h.summary.children(`All pages (${options.listed.length})`),
                h.ul.class("site-index-list").children(
                  options.listed.map((page) =>
                    h.li.key(page.slug).children(
                      h.a.attr("href", AppRoute.Page.href({ params: { slug: page.slug } })).children(page.title)
                    )
                  )
                )
              )
            )
          )
        )
      )
    ),
    h.main.children(options.children)
  )
