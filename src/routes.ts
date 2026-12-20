import { Schema } from "effect"
import { Route } from "effect/ui"

// Every URL the site answers. A slug is any single segment: whether it names a page is decided by the
// content store, and an unknown slug renders the not-found page with a 404 status (see entry.server.ts).
// `/findings` is the findings overview, a reserved slug that no content file may use (src/domain/Page.ts).
// `/findings/why-tilbury` is the Why Tilbury view; the other findings routes join it as their tickets land.
// `/findings/method` is the replay of the research run.
// `/*` is the catch-all, which the router needs so every URL parses.
export const AppRoute = Route.union({
  Home: Route.make("/"),
  Findings: Route.make("/findings"),
  WhyTilbury: Route.make("/findings/why-tilbury"),
  Method: Route.make("/findings/method"),
  Page: Route.make("/:slug", { params: { slug: Schema.String } }),
  NotFound: Route.make("/*")
})

// A site path (`/brand-brief`) with the base path in front, for the links a page writes itself, such as
// Markdown's. The routes print their own links under the base, so only a path that is not a route needs this.
// `AppRoute.base()` is process-global state: the Router layer sets it when it starts (see src/entry.server.ts and
// src/entry.client.ts), so this reads whatever base the running layer was started with. It is correct only once that
// layer has run, which holds for every request and every hydrated page.
export const withBase = (path: string): string => `${AppRoute.base().replace(/\/$/, "")}${path}`
