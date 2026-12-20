/// <reference types="effect/ui/html/HtmlServerViteDocument" />
import { App } from "#App"
import * as Content from "#content/Content"
import { AppRoute } from "#routes"
import { document } from "virtual:effect/ui/document"
import { layerHttp } from "effect/ui/html/HtmlServerHttp"

// A single-segment URL matches the Page route whether or not a page exists, so the status is decided
// here: an unknown slug and the catch-all are 404s, everything else is 200.
const status = (route: typeof AppRoute.Type): number =>
  AppRoute.match(route, {
    Home: () => 200,
    Findings: () => 200,
    WhyTilbury: () => 200,
    Method: () => 200,
    Project: () => 200,
    ProjectSection: () => 200,
    Page: ({ params }) => (Content.findEntry(params.slug) === undefined ? 404 : 200),
    NotFound: () => 404
  })

// The page handler for a base path: the routes, and the links they print, carry it. The default export is
// the build's own, with the base path Vite gives it. The routes oracle builds the same layer under the base
// path its tests use, because Vitest runs every module at the root.
export const serverLayer = (base: string) => layerHttp(App, { routes: AppRoute, document, status, base })

// The paths `vite build` renders to static HTML, one file each. The Vite plugin requests them under the base
// path, so they are app-relative. Every listed page, the home page, the findings overview, and one path that
// no page can have, which renders the not-found page as 404.html. Findings subroutes join this list as they
// land: test/build/prerender.test.ts fails for a page that links to an unlisted path.
export const prerender: ReadonlyArray<string> = [
  "/",
  "/findings",
  "/findings/why-tilbury",
  "/findings/method",
  "/project",
  "/project/timeline",
  "/project/workstreams",
  "/project/decisions",
  "/project/choose",
  ...Content.listed.map((page) => `/${page.slug}`),
  "/_missing"
]

// The Vite plugin serves the default export in dev, and scripts/serve.mjs serves it in production.
export default serverLayer(import.meta.env.BASE_URL)
