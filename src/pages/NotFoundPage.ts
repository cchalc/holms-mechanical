import { AppRoute } from "#routes"
import { Schema } from "effect"
import { Head } from "effect/ui"
import { Html } from "effect/ui/html"

// The page for any URL the site does not answer. The server sends it with a 404 status.
export const NotFoundPage = Html.component({
  name: "NotFoundPage",
  model: Schema.Struct({}),
  message: Schema.Never
}).make({
  init: () => ({}),
  update: ($) => $.model,
  head: () => [Head.title("Page not found")],
  view: (h) => NotFoundBody(h)
})

// Shared with ContentPage, which renders the same page when its slug has no content.
export const NotFoundBody = <Msg>(h: Html.H<Msg>) =>
  h.article(
    h.h1("Page not found"),
    h.p("There is no page at this address."),
    h.p(h.a.attr("href", AppRoute.Home.href()).children("Back to the home page"))
  )
