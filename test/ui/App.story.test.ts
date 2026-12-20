import { App, AppMessage } from "#App"
import { AppRoute } from "#routes"
import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"
import { Story } from "effect/ui/testing"

// The root's update: a navigation the Router reports moves the model to that route. No Router runs
// in a Story, so the message is sent by hand.
describe("App", () => {
  it.effect("moves the model to the route the Router reports", () =>
    Effect.gen(function*() {
      const s = yield* Story.make(App, { route: AppRoute.Home() })
      assert.strictEqual(s.model.route._tag, "Home")

      s.send(AppMessage.ChangedRoute({ route: AppRoute.Page({ params: { slug: "example" } }) }))
      assert.strictEqual(s.model.route._tag, "Page")
      assert.deepStrictEqual(s.model.route.params, { slug: "example" })
    }))

  it.effect("moves the model to the prospects list and to a prospect's drawer", () =>
    Effect.gen(function*() {
      const s = yield* Story.make(App, { route: AppRoute.Home() })
      s.send(AppMessage.ChangedRoute({ route: AppRoute.FindingsProspects() }))
      assert.strictEqual(s.model.route._tag, "FindingsProspects")
      s.send(AppMessage.ChangedRoute({ route: AppRoute.FindingsProspect({ params: { id: "alpha-hauling" } }) }))
      assert.strictEqual(s.model.route._tag, "FindingsProspect")
    }))

  it.effect("moves the model to the findings overview", () =>
    Effect.gen(function*() {
      const s = yield* Story.make(App, { route: AppRoute.Home() })
      s.send(AppMessage.ChangedRoute({ route: AppRoute.Findings() }))
      assert.strictEqual(s.model.route._tag, "Findings")
    }))

  it.effect("moves the model to the method page", () =>
    Effect.gen(function*() {
      const s = yield* Story.make(App, { route: AppRoute.Home() })
      s.send(AppMessage.ChangedRoute({ route: AppRoute.Method() }))
      assert.strictEqual(s.model.route._tag, "Method")
    }))
})
