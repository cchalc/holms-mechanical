/// <reference types="effect/ui/html/HtmlServerViteDocument" />
import { App } from "#App"
import * as Content from "#content/Content"
import { isRankedProspect } from "#content/Findings"
import { AppRoute } from "#routes"
import { document } from "virtual:effect/ui/document"
import { layerHttp } from "effect/ui/html/HtmlServerHttp"

// A single-segment URL matches the Page route whether or not a page exists, so the status is decided
// here: an unknown slug, a prospect id the ranking does not list, and the catch-all are 404s, everything
// else is 200.
const status = (route: typeof AppRoute.Type): number =>
  AppRoute.match(route, {
    Home: () => 200,
    Findings: () => 200,
    FindingsProspects: () => 200,
    FindingsProspect: ({ params }) => (isRankedProspect(params.id) ? 200 : 404),
    Page: ({ params }) => (Content.findEntry(params.slug) === undefined ? 404 : 200),
    NotFound: () => 404
  })

// The default export is the page handler: the Vite plugin serves it in dev, and scripts/serve.mjs
// serves it in production. Pages are rendered per request, so none is prerendered.
export default layerHttp(App, { routes: AppRoute, document, status })
