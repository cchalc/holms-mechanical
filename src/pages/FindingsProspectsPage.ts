import { findingsCss } from "#components/FindingsView"
import { ProspectsMessage, ProspectsRoute, ProspectsView, prospectsCss } from "#components/ProspectsView"
import { Areas } from "#domain/Findings"
import { ProspectBoard, prospectOf } from "#domain/Prospects"
import { AppRoute } from "#routes"
import { Command, Head, Router } from "effect/ui"
import { Schema } from "effect"
import { Html, HtmlHead } from "effect/ui/html"

// The fleet prospects page. Its filters and sort are the URL's search: each change patches the search, and
// the page takes the new search back as props, so a link or a reload shows the same list. The drawer is the
// detail route's own view, and it has no state in the model. Its messages are in ProspectsView.
// The contract's area named by the control's text, or none: "" is the "any area" choice.
const areaOf = (text: string): (typeof Areas)[number] | undefined => Areas.find((area) => area === text)

// A whole number, or none: a field left empty, or one the decoder would not take, removes its filter.
const wholeNumber = (text: string, most: number): number | undefined => {
  if (!/^\d{1,3}$/.test(text)) return undefined
  const value = Number(text)
  return value <= most ? value : undefined
}

export const ProspectsPage = Html.component({
  name: "ProspectsPage",
  props: Schema.Struct({ route: ProspectsRoute, board: ProspectBoard }),
  model: Schema.Struct({}),
  message: ProspectsMessage
}).make({
  init: () => ({}),
  update: ($, message) => {
    // Every filter change replaces the history entry, as the search page does, and keeps the other filters.
    const patch = (fields: Readonly<Record<string, unknown>>) =>
      $.run(Router.patchSearch(AppRoute, $.props.route, fields).pipe(Command.asNoop))
    return ProspectsMessage.match(message, {
      ChangedArea: ({ area }) => patch({ area: areaOf(area) }),
      ChangedSector: ({ sector }) => patch({ sector: sector || undefined }),
      ChangedFleet: ({ fleet }) => patch({ fleet: wholeNumber(fleet, 999) }),
      ChangedSignal: ({ signal }) => patch({ signal: signal || undefined }),
      ChangedMinScore: ({ minScore }) => patch({ minScore: wholeNumber(minScore, 100) }),
      // The default sort is left out of the URL, because the search's decoding default fills it in.
      ChangedSort: ({ sort }) => patch({ sort: sort === "score" ? undefined : sort }),
      ClearedFilters: () =>
        patch({ area: undefined, sector: undefined, fleet: undefined, signal: undefined, minScore: undefined, sort: undefined }),
      // Escape, the close button, or a press outside: the drawer's route goes back to the list, keeping the search.
      RequestedCloseDrawer: () =>
        $.run(Router.push(AppRoute, AppRoute.FindingsProspects({ search: $.props.route.search })).pipe(Command.asNoop))
    })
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
  view: (h) => ProspectsView(h, { route: h.props.route, board: h.props.board })
})
