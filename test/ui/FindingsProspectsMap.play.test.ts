import { App } from "#App"
import { prospectBoard } from "#content/Findings"
import { visibleRows } from "#domain/Prospects"
import { AppRoute } from "#routes"
import { layer } from "@effect/vitest"
import { Effect, Layer } from "effect"
import { Router } from "effect/ui"
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing"
import { Locator, TestHost } from "effect/ui/testing"

// The whole site at the prospects list, in memory. Selecting a point is a click on its link, which goes to the same
// route as a table row, so the drawer opens from the route (#36).
const siteAt = (url: string) =>
  Router.memory({ routes: AppRoute, url }).pipe(Layer.provideMerge(TestHost.layer()))

layer(siteAt("/findings/prospects"), { buildPerTest: true })("area map points", (it) => {
  it.effect.fails("opens the prospect's drawer when its point is selected", () =>
    Effect.gen(function*() {
      const [first] = visibleRows(prospectBoard, { sort: "score" })
      if (first === undefined) throw new Error("the research has no ranked prospect to select")
      const play = yield* HtmlPlay.make(App, Router.props(AppRoute))
      yield* play.click(Locator.attr("data-prospect", first.prospect.prospect_id))
      yield* play.expect(HtmlLocator.role("dialog", { name: first.prospect.name })).toExist()
    }))
})
