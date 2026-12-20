import * as Content from "#content/Content"
import { Layout, siteTitle } from "#components/Layout"
import { ContentPage } from "#pages/ContentPage"
import { HomePage } from "#pages/HomePage"
import { NotFoundPage } from "#pages/NotFoundPage"
import { AppRoute } from "#routes"
import { Schema } from "effect"
import { Head, Router, UiSchema } from "effect/ui"
import { Html, HtmlHead } from "effect/ui/html"

export const AppMessage = UiSchema.TaggedEnum({
  ChangedRoute: { route: AppRoute }
})

// The root holds the route. The first one comes in through props, and later ones through the Router
// subscription, so navigation is a message. Pages need no route of their own: each renders the
// content of its slug.
export const App = Html.component({
  name: "App",
  props: Schema.Struct({ route: AppRoute }),
  model: Schema.Struct({ route: AppRoute }),
  message: AppMessage
}).make({
  init: ($) => ({ route: $.props.route }),
  update: {
    ChangedRoute: ($, { route }) => $.evolve({ route })
  },
  subscriptions: ({ model }) => [
    Router.subscription(AppRoute, model.route, (route) => AppMessage.ChangedRoute({ route }))
  ],
  // Each page sets its own title, and this template wraps it.
  head: () => [
    Head.titleTemplate((title) => `${title} · ${siteTitle}`),
    HtmlHead.lang("en")
  ],
  view: (h, { route }) =>
    Layout(h, {
      listed: Content.listed,
      children: [
        AppRoute.match(route, {
          Home: () => HomePage(h, { key: "home" }),
          Page: (page) =>
            ContentPage(h, { key: AppRoute.printPath(page), props: { slug: page.params.slug } }),
          NotFound: () => NotFoundPage(h, { key: "not-found" })
        })
      ]
    })
})
