import { App } from "#App"
import { AppRoute } from "#routes"
import { Effect, Layer } from "effect"
import { Router } from "effect/ui"
import { BrowserRouter, HtmlHydrate } from "effect/ui/html"

// The server embeds its state in the page. The site has no queries, so the state is empty.
const container = document.getElementById("app")
if (container === null) throw new Error("index.html has no #app element")
const stateElement = document.getElementById("state")
const state = stateElement === null ? {} : JSON.parse(stateElement.textContent ?? "{}")

// Adopts the server's DOM. Props are read from the URL the server rendered.
const Main = HtmlHydrate.hydrate(App, Router.props(AppRoute), container, state).pipe(
  Layer.provide(BrowserRouter.layer({ routes: AppRoute, base: import.meta.env.BASE_URL }))
)

Layer.launch(Main).pipe(Effect.runFork)
