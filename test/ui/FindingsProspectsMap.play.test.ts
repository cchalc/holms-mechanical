import { App } from "#App"
import { prospectBoard } from "#content/Findings"
import { visibleRows } from "#domain/Prospects"
import { AppRoute } from "#routes"
import { layer } from "@effect/vitest"
import { Effect, Layer } from "effect"
import { Router } from "effect/ui"
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing"
import { Locator, TestHost } from "effect/ui/testing"

// The whole site at the prospects list, in memory. A point is a link to the same route as its table row. The test
// host has no browser Router to intercept an anchor's click, so the Play checks that the point and the row share the
// route, then follows the link's href through the Router, which is what a click does in the browser (#36).
const siteAt = (url: string) =>
  Router.memory({ routes: AppRoute, url }).pipe(Layer.provideMerge(TestHost.layer()))

layer(siteAt("/findings/prospects"), { buildPerTest: true })("area map points", (it) => {
  it.effect("opens the prospect's drawer when its point is selected", () =>
    Effect.gen(function*() {
      const [first] = visibleRows(prospectBoard, { sort: "score" })
      if (first === undefined) throw new Error("the research has no ranked prospect to select")
      const id = first.prospect.prospect_id
      const drawer = AppRoute.FindingsProspect.href({ params: { id }, search: { sort: "score" } })
      const play = yield* HtmlPlay.make(App, Router.props(AppRoute))
      yield* play.expect(Locator.attr("data-prospect", id)).toHaveAttribute("href", drawer)
      yield* play.expect(HtmlLocator.role("link", { name: first.prospect.name })).toHaveAttribute("href", drawer)
      yield* play.expect(HtmlLocator.role("dialog")).toHaveCount(0)
      const router = yield* Router.Router
      yield* router.navigate(drawer)
      yield* play.expect(HtmlLocator.role("dialog", { name: first.prospect.name })).toExist()
    }))
})
