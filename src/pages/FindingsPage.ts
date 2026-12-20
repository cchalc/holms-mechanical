import { findingsCss, FindingsView } from "#components/FindingsView"
import { Overview } from "#domain/Findings"
import { AppRoute } from "#routes"
import { Schema } from "effect"
import { Head } from "effect/ui"
import { Html, HtmlHead } from "effect/ui/html"

// The findings overview at /findings. The overview is the page's data, passed in by the root from the
// research that is decoded at build time, so a test can give it any overview.
export const FindingsPage = Html.component({
  name: "FindingsPage",
  props: Schema.Struct({ overview: Overview }),
  model: Schema.Struct({}),
  message: Schema.Never
}).make({
  init: () => ({}),
  update: ($) => $.model,
  head: () => [
    Head.title("Findings"),
    HtmlHead.link({ rel: "canonical", href: AppRoute.Findings.href() }),
    HtmlHead.style(findingsCss, { key: "findings-theme" })
  ],
  view: (h) => FindingsView(h, h.props.overview)
})
