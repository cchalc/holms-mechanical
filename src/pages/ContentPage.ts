import * as Content from "#content/Content"
import { MarkdownBody } from "#components/MarkdownBody"
import { NotFoundBody } from "#pages/NotFoundPage"
import { AppRoute } from "#routes"
import { Schema } from "effect"
import { Head } from "effect/ui"
import { Html, HtmlHead } from "effect/ui/html"

// One Markdown file: its title, summary and body. A slug with no page renders the not-found body. The
// canonical link names the page's own path, so a spelling that also reaches the page (a percent-encoded
// slug, or one with a query string) points search engines at one URL.
export const ContentPage = Html.component({
  name: "ContentPage",
  props: Schema.Struct({ slug: Schema.String }),
  model: Schema.Struct({}),
  message: Schema.Never
}).make({
  init: () => ({}),
  update: ($) => $.model,
  head: ($) => {
    const entry = Content.findEntry($.props.slug)
    return entry === undefined
      ? [Head.title("Page not found")]
      : [
        Head.title(entry.page.title),
        HtmlHead.meta({ name: "description", content: entry.page.summary }),
        HtmlHead.link({ rel: "canonical", href: AppRoute.Page.href({ params: { slug: entry.page.slug } }) })
      ]
  },
  view: (h) => {
    const entry = Content.findEntry(h.props.slug)
    if (entry === undefined) return NotFoundBody(h)
    return h.article(
      h.h1(entry.page.title),
      h.p.class("summary").children(entry.page.summary),
      MarkdownBody(h, entry.document)
    )
  }
})
