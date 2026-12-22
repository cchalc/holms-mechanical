import * as Content from "#content/Content"
import { findings, findingsOverview, findingsReplay, prospectBoard, whyTilbury } from "#content/Findings"
import { isKnownProspect } from "#domain/Prospects"
import { Layout, siteTitle } from "#components/Layout"
import { siteCss } from "#components/siteTheme"
import { projectData } from "#content/Project"
import { ContentPage } from "#pages/ContentPage"
import { FindingsPage } from "#pages/FindingsPage"
import { ProspectsPage } from "#pages/FindingsProspectsPage"
import { MethodPage } from "#pages/MethodPage"
import { HomePage } from "#pages/HomePage"
import { NotFoundPage } from "#pages/NotFoundPage"
import { WhyTilburyPage } from "#pages/WhyTilburyPage"
import { ProjectPage } from "#pages/ProjectPage"
import { AppRoute } from "#routes"
import { Schema } from "effect"
import { Head, Router, UiSchema } from "effect/ui"
import { Html, HtmlHead } from "effect/ui/html"

// The shop's colours as an icon: a navy square with a yellow bar, inline as a data URI.
const favicon = `data:image/svg+xml,${
  encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><rect width="16" height="16" rx="3" fill="#0a0094"/><rect x="3" y="10" width="10" height="3" fill="#ffc836"/></svg>')
}`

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
  // Each page sets its own title, and this template wraps it. The icon is inline, so browsers do not
  // request /favicon.ico, which the server would answer with the not-found page.
  head: () => [
    Head.titleTemplate((title) => `${title} · ${siteTitle}`),
    HtmlHead.lang("en"),
    HtmlHead.link({ rel: "icon", type: "image/svg+xml", href: favicon }),
    HtmlHead.style(siteCss, { key: "site-theme" })
  ],
  view: (h, { route }) =>
    Layout(h, {
      listed: Content.listed,
      path: AppRoute.printPath(route),
      children: [
        AppRoute.match(route, {
          Home: () => HomePage(h, { key: "home" }),
          Findings: () => FindingsPage(h, { key: "findings", props: { overview: findingsOverview } }),
          WhyTilbury: () => WhyTilburyPage(h, { key: "why-tilbury", props: { view: whyTilbury } }),
          // The list and the drawer share one page, keyed alike.
          FindingsProspects: (prospects) =>
            ProspectsPage(h, { key: "prospects", props: { route: prospects, board: prospectBoard } }),
          FindingsProspect: (prospect) =>
            isKnownProspect(findings, prospect.params.id)
              ? ProspectsPage(h, { key: "prospects", props: { route: prospect, board: prospectBoard } })
              : NotFoundPage(h, { key: "not-found" }),
          Method: () => MethodPage(h, { key: "method", props: { replay: findingsReplay } }),
          Project: () => ProjectPage(h, { key: "project", props: { section: "overview", data: projectData } }),
          ProjectSection: (room) =>
            ProjectPage(h, {
              key: `project-${room.params.section}`,
              props: { section: room.params.section, data: projectData }
            }),
          Page: (page) =>
            ContentPage(h, { key: AppRoute.printPath(page), props: { slug: page.params.slug } }),
          NotFound: () => NotFoundPage(h, { key: "not-found" })
        })
      ]
    })
})
