// Serves the production build on HM_PORT (default 5173). Client assets come from dist/assets; every
// other URL is rendered by the server bundle that `vite build` writes to .vite/server, so an unknown
// slug gets the real 404 page with its status. Run with NODE_ENV=production, as the justfile and
// package.json do, so the server matches the production client.
import { NodeHttpServer, NodeRuntime } from "@effect/platform-node"
import { Effect, Layer } from "effect"
import { HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http"
import { existsSync, statSync } from "node:fs"
import { createServer } from "node:http"
import { dirname, join, resolve, sep } from "node:path"
import { fileURLToPath } from "node:url"
import { handler } from "../.vite/server/index.js"
import { safeTarget } from "./request-target.mjs"

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..")
const client = join(root, "dist")
const port = Number(process.env.HM_PORT ?? 5173)

// Every request's target is made safe before the router reads it, so a path with a bad percent escape
// reaches the not-found page rather than an empty 404 (see request-target.mjs).
const listen = () => {
  const server = createServer()
  server.prependListener("request", (request) => {
    request.url = safeTarget(request.url)
  })
  return server
}

// Only files inside dist/. A missing file is a 404 with no body, not a page.
const serveAsset = (request) => {
  const pathname = decodeURIComponent(new URL(request.url, "http://localhost").pathname)
  const file = resolve(client, `.${pathname}`)
  const isFile = file.startsWith(client + sep) && existsSync(file) && statSync(file).isFile()
  return isFile ? HttpServerResponse.file(file) : Effect.succeed(HttpServerResponse.empty({ status: 404 }))
}

// The web handler is the Effect UI server entry: it renders the page, or the not-found page with 404.
const renderPage = (request) =>
  Effect.gen(function*() {
    const web = yield* HttpServerRequest.toWeb(request)
    const response = yield* Effect.promise(() => handler(web))
    return HttpServerResponse.fromWeb(response)
  })

// /diagrams/* is the diagrams' viewers and SVGs (scripts/diagrams.mjs): static files Vite copies from public/.
const Routes = Layer.mergeAll(
  HttpRouter.add("GET", "/assets/*", serveAsset),
  HttpRouter.add("GET", "/diagrams/*", serveAsset),
  HttpRouter.add("*", "/*", renderPage)
)

// The page handler logs each request already, so the router's own logger stays off.
const Main = HttpRouter.serve(Routes, { disableLogger: true }).pipe(
  Layer.provide(NodeHttpServer.layer(listen, { port }))
)

Layer.launch(Main).pipe(NodeRuntime.runMain)
