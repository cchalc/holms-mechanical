import { ProspectsMessage } from "#components/ProspectsView"
import { decodeFindings } from "#domain/Findings"
import { boardOf } from "#domain/Prospects"
import { ProspectsPage } from "#pages/FindingsProspectsPage"
import { AppRoute } from "#routes"
import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"
import { Router } from "effect/ui"
import { Story } from "effect/ui/testing"
import { prospectsTopic } from "../domain/prospects-fixture.ts"

// The arguments of the Command the last step issued: the patch a filter wrote, or the route a drawer pushed.
const issued = (s: { readonly pending: ReadonlyArray<{ readonly command: { readonly args: unknown } }> }) =>
  s.pending[0]?.command.args as
    | { readonly patch?: Readonly<Record<string, unknown>>; readonly route?: { readonly _tag: string; readonly search?: unknown } }
    | undefined

// The page's update: each filter, sort and clear message patches the URL's search, and closing the drawer
// pushes the list route with the search it had. No Router runs in a Story, so each Command is resolved by hand.
const board = boardOf(decodeFindings([prospectsTopic()]))
const list = AppRoute.FindingsProspects({ search: { sort: "score" } })
const drawer = AppRoute.FindingsProspect({ params: { id: "alpha-hauling" }, search: { sort: "score", area: "Tilbury" } })

describe("ProspectsPage", () => {
  it.effect("patches the area filter into the URL and keeps the other filters", () =>
    Effect.gen(function*() {
      const s = yield* Story.make(ProspectsPage, { route: AppRoute.FindingsProspects({ search: { sort: "score", sector: "Trucking" } }), board })
      s.send(ProspectsMessage.ChangedArea({ area: "Tilbury" })).expectExact(Router.PatchSearch)
      assert.deepStrictEqual(issued(s)?.patch, { area: "Tilbury" })
      s.resolve(Router.PatchSearch, "navigated")
    }))

  it.effect("clears the area filter when the control is set back to any area", () =>
    Effect.gen(function*() {
      const s = yield* Story.make(ProspectsPage, { route: AppRoute.FindingsProspects({ search: { sort: "score", area: "Tilbury" } }), board })
      s.send(ProspectsMessage.ChangedArea({ area: "" })).expectExact(Router.PatchSearch)
      assert.deepStrictEqual(issued(s)?.patch, { area: undefined })
      s.resolve(Router.PatchSearch, "navigated")
    }))

  it.effect("patches the sector, signal and fleet size", () =>
    Effect.gen(function*() {
      const s = yield* Story.make(ProspectsPage, { route: list, board })
      s.send(ProspectsMessage.ChangedSector({ sector: "Construction" })).expectExact(Router.PatchSearch)
      assert.deepStrictEqual(issued(s)?.patch, { sector: "Construction" })
      s.resolve(Router.PatchSearch, "navigated")
      s.send(ProspectsMessage.ChangedSignal({ signal: "hiring" })).expectExact(Router.PatchSearch)
      assert.deepStrictEqual(issued(s)?.patch, { signal: "hiring" })
      s.resolve(Router.PatchSearch, "navigated")
      s.send(ProspectsMessage.ChangedFleet({ fleet: "10" })).expectExact(Router.PatchSearch)
      assert.deepStrictEqual(issued(s)?.patch, { fleet: 10 })
      s.resolve(Router.PatchSearch, "navigated")
    }))

  it.effect("reads the minimum score as a whole number from 0 to 100, and ignores an out-of-range one", () =>
    Effect.gen(function*() {
      const s = yield* Story.make(ProspectsPage, { route: list, board })
      s.send(ProspectsMessage.ChangedMinScore({ minScore: "60" })).expectExact(Router.PatchSearch)
      assert.deepStrictEqual(issued(s)?.patch, { minScore: 60 })
      s.resolve(Router.PatchSearch, "navigated")
      // A value above the bound is ignored, so the filter the reader set is not cleared while typing.
      s.send(ProspectsMessage.ChangedMinScore({ minScore: "150" })).expectExact(Router.PatchSearch)
      assert.deepStrictEqual(issued(s)?.patch, {})
      s.resolve(Router.PatchSearch, "navigated")
      s.send(ProspectsMessage.ChangedMinScore({ minScore: "" })).expectExact(Router.PatchSearch)
      assert.deepStrictEqual(issued(s)?.patch, { minScore: undefined })
      s.resolve(Router.PatchSearch, "navigated")
    }))

  it.effect("leaves the default score sort out of the URL, and writes the others", () =>
    Effect.gen(function*() {
      const s = yield* Story.make(ProspectsPage, { route: AppRoute.FindingsProspects({ search: { sort: "fleet" } }), board })
      s.send(ProspectsMessage.ChangedSort({ sort: "distance" })).expectExact(Router.PatchSearch)
      assert.deepStrictEqual(issued(s)?.patch, { sort: "distance" })
      s.resolve(Router.PatchSearch, "navigated")
      s.send(ProspectsMessage.ChangedSort({ sort: "score" })).expectExact(Router.PatchSearch)
      assert.deepStrictEqual(issued(s)?.patch, { sort: undefined })
      s.resolve(Router.PatchSearch, "navigated")
    }))

  it.effect("clears every filter and the sort at once", () =>
    Effect.gen(function*() {
      const s = yield* Story.make(ProspectsPage, { route: AppRoute.FindingsProspects({ search: { sort: "distance", area: "Tilbury", minScore: 40 } }), board })
      s.send(ProspectsMessage.ClearedFilters()).expectExact(Router.PatchSearch)
      assert.deepStrictEqual(issued(s)?.patch, {
        area: undefined,
        sector: undefined,
        fleet: undefined,
        signal: undefined,
        minScore: undefined,
        sort: undefined
      })
      s.resolve(Router.PatchSearch, "navigated")
    }))

  it.effect("closes the drawer by replacing its entry with the list, so Back does not reopen it", () =>
    Effect.gen(function*() {
      const s = yield* Story.make(ProspectsPage, { route: drawer, board })
      s.send(ProspectsMessage.RequestedCloseDrawer({ reason: "escape-key" })).expectExact(Router.Replace)
      const route = issued(s)?.route
      assert.strictEqual(route?._tag, "FindingsProspects")
      assert.deepStrictEqual(route?.search, { sort: "score", area: "Tilbury" })
      s.resolve(Router.Replace, "navigated")
    }))
})
