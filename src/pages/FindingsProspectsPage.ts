import { findingsCss } from "#components/FindingsView"
import { ProspectsMessage, ProspectsRoute, ProspectsView, prospectsCss } from "#components/ProspectsView"
import { ProspectBoard, prospectOf, searchPatchOf } from "#domain/Prospects"
import { AppRoute } from "#routes"
import { Command, Head, Router } from "effect/ui"
import { Schema } from "effect"
import { Html, HtmlHead } from "effect/ui/html"

// The fleet prospects page. Its filters and sort are the URL's search: each change patches the search, and
// the page takes the new search back as props, so a link or a reload shows the same list. The drawer is the
// detail route's own view, and it has no state in the model. Its messages are in ProspectsView.
export const ProspectsPage = Html.component({
  name: "ProspectsPage",
  props: Schema.Struct({ route: ProspectsRoute, board: ProspectBoard }),
  model: Schema.Struct({}),
  message: ProspectsMessage
}).make({
  init: () => ({}),
  update: ($, message) =>
    // Every filter change replaces the history entry, as the search page does, and keeps the other filters.
    // Escape, the close button, or a press outside replaces the drawer's entry with the list, keeping the
    // search, so Back does not reopen the drawer.
    message._tag === "RequestedCloseDrawer"
      ? $.run(Router.replace(AppRoute, AppRoute.FindingsProspects({ search: $.props.route.search })).pipe(Command.asNoop))
      : $.run(Router.patchSearch(AppRoute, $.props.route, searchPatchOf(message)).pipe(Command.asNoop)),
  head: ($) => {
    const prospect = $.props.route._tag === "FindingsProspect" ? prospectOf($.props.board, $.props.route.params.id) : undefined
    return [
      Head.title(prospect === undefined ? "Fleet prospects" : `${prospect.name} · Fleet prospects`),
      HtmlHead.link({
        rel: "canonical",
        href: $.props.route._tag === "FindingsProspect"
          ? AppRoute.FindingsProspect.href({ params: { id: $.props.route.params.id } })
          : AppRoute.FindingsProspects.href()
      }),
      HtmlHead.style(findingsCss, { key: "findings-theme" }),
      HtmlHead.style(prospectsCss, { key: "prospects-theme" })
    ]
  },
  view: (h) => ProspectsView(h, { route: h.props.route, board: h.props.board })
})
