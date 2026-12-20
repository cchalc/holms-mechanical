import * as Content from "#content/Content"
import { MarkdownBody } from "#components/MarkdownBody"
import { AppRoute } from "#routes"
import { Schema } from "effect"
import { Head } from "effect/ui"
import { Html, HtmlHead } from "effect/ui/html"

// The home page: the body of content/index.md, then every listed page, newest first.
export const HomePage = Html.component({
  name: "HomePage",
  model: Schema.Struct({}),
  message: Schema.Never
}).make({
  init: () => ({}),
  update: ($) => $.model,
  head: () => [
    Head.title(Content.home.page.title),
    HtmlHead.meta({ name: "description", content: Content.home.page.summary }),
    HtmlHead.link({ rel: "canonical", href: AppRoute.Home.href() })
  ],
  view: (h) =>
    h.article(
      h.h1(Content.home.page.title),
      h.p.class("summary").children(Content.home.page.summary),
      MarkdownBody(h, Content.home.document),
      h.section.class("listing").children(
        h.h2("Pages"),
        Content.listed.length === 0
          ? h.p("No pages yet.")
          : h.ul.class("page-list").children(
            Content.listed.map((page) =>
              h.li.key(page.slug).children(
                h.a.attr("href", AppRoute.Page.href({ params: { slug: page.slug } })).children(page.title),
                h.p.class("summary").children(page.summary)
              )
            )
          )
      )
    )
})
