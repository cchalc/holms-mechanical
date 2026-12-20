import { findingsCss } from "#components/FindingsView"
import { ProspectsMessage, ProspectsRoute, ProspectsView, prospectsCss } from "#components/ProspectsView"
import { ProspectBoard, prospectOf, searchPatchOf, NotApplied } from "#domain/Prospects"
import { AppRoute } from "#routes"
import { Command, Head, Router } from "effect/ui"
import { Schema } from "effect"
import { Html, HtmlHead } from "effect/ui/html"

// A typed number the URL cannot take (out of range, or not a number) is not applied, and the page says so.
const notAppliedOf = (message: ProspectsMessage): NotApplied | null => {
  if (message._tag !== "ChangedFleet" && message._tag !== "ChangedMinScore") return null
  const text = message._tag === "ChangedFleet" ? message.fleet : message.minScore
  if (text.trim() === "" || Object.keys(searchPatchOf(message)).length > 0) return null
  return message._tag === "ChangedFleet" ? "fleet" : "minScore"
}

// The fleet prospects page. Its filters and sort are the URL's search: each change patches the search, and
// the page takes the new search back as props, so a link or a reload shows the same list. The drawer is the
// detail route's own view, and it has no state in the model. Its messages are in ProspectsView.
export const ProspectsPage = Html.component({
  name: "ProspectsPage",
  props: Schema.Struct({ route: ProspectsRoute, board: ProspectBoard }),
  // The filter the reader last typed a value the URL cannot take for, or none: the page says so, and the URL
  // keeps the filter it had.
  model: Schema.Struct({ notApplied: Schema.NullOr(NotApplied) }),
  message: ProspectsMessage
}).make({
  init: () => ({ notApplied: null }),
  update: ($, message) => {
    // Every filter change replaces the history entry, as the search page does, and keeps the other filters.
    // Escape, the close button, or a press outside replaces the drawer's entry with the list, keeping the
    // search, so Back does not reopen the drawer.
    if (message._tag === "RequestedCloseDrawer") {
      return $.evolve({ notApplied: null })
        .run(Router.replace(AppRoute, AppRoute.FindingsProspects({ search: $.props.route.search })).pipe(Command.asNoop))
    }
    // A value the URL cannot take leaves the search as it is (the patch is empty), and the page says so.
    return $.evolve({ notApplied: notAppliedOf(message) })
      .run(Router.patchSearch(AppRoute, $.props.route, searchPatchOf(message)).pipe(Command.asNoop))
  },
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
  view: (h, model) => ProspectsView(h, { route: h.props.route, board: h.props.board, notApplied: model.notApplied })
})
