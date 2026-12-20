import { ProspectSearchFields } from "#domain/Prospects"
import { Schema } from "effect"
import { Route } from "effect/ui"

// Every URL the site answers. A slug is any single segment: whether it names a page is decided by the
// content store, and an unknown slug renders the not-found page with a 404 status (see entry.server.ts).
// `/findings` is the findings overview, a reserved slug that no content file may use (src/domain/Page.ts).
// `/findings/prospects` is the ranked prospects list, and `/findings/prospects/<id>` the same list with that
// prospect's drawer open. Their search is the list's filters and sort, so the filters live in the address.
// `/*` is the catch-all, which the router needs so every URL parses.
export const AppRoute = Route.union({
  Home: Route.make("/"),
  Findings: Route.make("/findings"),
  FindingsProspects: Route.make("/findings/prospects", { search: ProspectSearchFields }),
  FindingsProspect: Route.make("/findings/prospects/:id", {
    params: { id: Schema.String },
    search: ProspectSearchFields
  }),
  Page: Route.make("/:slug", { params: { slug: Schema.String } }),
  NotFound: Route.make("/*")
})
