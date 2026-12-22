import { ProspectsRoute } from "#components/ProspectsView"
import { decodeFindings } from "#domain/Findings"
import { boardOf } from "#domain/Prospects"
import { ProspectsPage } from "#pages/FindingsProspectsPage"
import { AppRoute } from "#routes"
import { assert, layer } from "@effect/vitest"
import { Effect, Layer } from "effect"
import { Router } from "effect/ui"
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing"
import { Locator, TestHost } from "effect/ui/testing"
import { prospectsTopic } from "../domain/prospects-fixture.ts"

// The page on the Router in memory, at a URL, with the fixture board. The search is the URL: a filter the
// page writes lands in the address, and a page opened at an address shows the filters it names.
const board = boardOf(decodeFindings([prospectsTopic()]))
const siteAt = (url: string) =>
  Router.memory({ routes: AppRoute, url }).pipe(Layer.provideMerge(TestHost.layer()))
const area = HtmlLocator.role("combobox", { name: "Area" })

layer(siteAt("/findings/prospects"), { buildPerTest: true })("filters in the URL", (it) => {
  it.effect("writes a filter the user sets into the URL", () =>
    Effect.gen(function*() {
      const play = yield* HtmlPlay.make(ProspectsPage, { route: yield* Router.currentRoute(ProspectsRoute), board })
      yield* play.change(area, "Tilbury")
      const route = yield* Router.currentRoute(AppRoute)
      assert.strictEqual(route._tag, "FindingsProspects")
      assert.strictEqual(route._tag === "FindingsProspects" ? route.search.area : undefined, "Tilbury")
    }))
})

layer(siteAt("/findings/prospects?area=Tilbury&sort=distance"), { buildPerTest: true })("a URL with filters", (it) => {
  it.effect("restores the filter and the sort the URL names", () =>
    Effect.gen(function*() {
      const play = yield* HtmlPlay.make(ProspectsPage, { route: yield* Router.currentRoute(ProspectsRoute), board })
      yield* play.expect(area).toHaveValue("Tilbury")
      yield* play.expect(HtmlLocator.role("combobox", { name: "Sort by" })).toHaveValue("distance")
      // One prospect in Tilbury, and the header row.
      yield* play.expect(HtmlLocator.role("row")).toHaveCount(2)
      yield* play.expect(HtmlLocator.role("rowheader", { name: "Example Hauling Co." })).toExist()
    }))
})

layer(siteAt("/findings/prospects"), { buildPerTest: true })("an out-of-range filter", (it) => {
  it.effect("says the typed value is not applied, and clears the note once a value is applied", () =>
    Effect.gen(function*() {
      const play = yield* HtmlPlay.make(ProspectsPage, { route: yield* Router.currentRoute(ProspectsRoute), board })
      const fleet = HtmlLocator.role("spinbutton", { name: "Fleet size, at least" })
      yield* play.type(fleet, "1000")
      yield* play.expect(Locator.text("Not applied: enter a whole number from 0 to 999.")).toExist()
      yield* play.type(fleet, "12")
      yield* play.expect(Locator.text("Not applied")).toHaveCount(0)
    }))

  it.effect("says a minimum score above 100 is not applied", () =>
    Effect.gen(function*() {
      const play = yield* HtmlPlay.make(ProspectsPage, { route: yield* Router.currentRoute(ProspectsRoute), board })
      yield* play.type(HtmlLocator.role("spinbutton", { name: "Minimum score" }), "150")
      yield* play.expect(Locator.text("Not applied: enter a whole number from 0 to 100.")).toExist()
    }))
})
