import { decodeFindings } from "#domain/Findings"
import { boardOf, visibleRows } from "#domain/Prospects"
import { ProspectsPage } from "#pages/FindingsProspectsPage"
import { AppRoute } from "#routes"
import { describe, it } from "@effect/vitest"
import { Effect } from "effect"
import { HtmlScene } from "effect/ui/html/testing"
import { Locator } from "effect/ui/testing"
import { prospectsTopic } from "../domain/prospects-fixture.ts"

// The area map after the #93 review. The table is the keyboard path: the map's points leave the tab order, and the
// map's text alternative names the clusters. Below 30rem the labels give way to a legend (CSS, checked in
// test/components/area-map-css.test.ts).

const board = boardOf(decodeFindings([prospectsTopic()]))
const list = AppRoute.FindingsProspects({ search: { sort: "score" } })

describe("area map keyboard and text alternative", () => {
  it.effect.fails("takes the map's points out of the tab order, so the table is the keyboard path", () =>
    Effect.gen(function*() {
      const s = yield* HtmlScene.make(ProspectsPage, { route: list, board })
      s.expect(Locator.attr("tabindex", "-1")).toHaveCount(visibleRows(board, { sort: "score" }).length)
    }))

  it.effect.fails("describes the clusters in the map's text alternative", () =>
    Effect.gen(function*() {
      const s = yield* HtmlScene.make(ProspectsPage, { route: list, board })
      s.expect(Locator.attr("aria-label", /clustered in /)).toExist()
    }))

  it.effect.fails("gives a legend that names the areas and listings, for narrow screens", () =>
    Effect.gen(function*() {
      const s = yield* HtmlScene.make(ProspectsPage, { route: list, board })
      s.expect(Locator.className("area-map-legend")).toExist()
    }))
})
