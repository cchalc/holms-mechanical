import { decodeFindings } from "#domain/Findings"
import { boardOf, type ProspectInputs } from "#domain/Prospects"
import { ProspectsPage } from "#pages/FindingsProspectsPage"
import { AppRoute } from "#routes"
import { describe, it } from "@effect/vitest"
import { Effect } from "effect"
import { HtmlLocator, HtmlScene } from "effect/ui/html/testing"
import { Locator } from "effect/ui/testing"
import { prospectsTopic } from "../domain/prospects-fixture.ts"

// What a user sees: the table's rows and cells by role, and the drawer's content once a prospect is open.
const board = boardOf(decodeFindings([prospectsTopic()]))
const scores: NonNullable<ProspectInputs["scores"]> = {
  "bravo-construction": { total: 71, fit: 40, signal: 15, proximity: 16 },
  "alpha-hauling": { total: 62, fit: 30, signal: 20, proximity: 12 },
  "delta-works-yard": { total: 48, fit: 25, signal: 10, proximity: 13 },
  "charlie-courier": { total: 35, fit: 20, signal: 5, proximity: 10 }
}
const scoredBoard = boardOf(decodeFindings([prospectsTopic()]), { scores })
const list = AppRoute.FindingsProspects({ search: { sort: "score" } })
const drawerOf = (id: string, search: { readonly sort: "score" | "distance" | "fleet" } = { sort: "score" }) =>
  AppRoute.FindingsProspect({ params: { id }, search })

describe("ProspectsPage table", () => {
  it.effect("ranks one row per prospect the list keeps, with the header row first", () =>
    Effect.gen(function*() {
      const s = yield* HtmlScene.make(ProspectsPage, { route: list, board })
      s.expect(HtmlLocator.role("table", { name: "Ranked prospects" })).toExist()
        // Four rows of prospects and the header row. The likely existing account is not one of them.
        .expect(HtmlLocator.role("row")).toHaveCount(5)
        .expect(HtmlLocator.role("rowheader", { name: "Example Works Yard" })).toExist()
        .expect(Locator.text("Example Existing Account")).toHaveCount(0)
    }))

  it.effect("shows each column of a row, and says the score is pending until it is written", () =>
    Effect.gen(function*() {
      const s = yield* HtmlScene.make(ProspectsPage, { route: list, board })
      s.expect(HtmlLocator.role("columnheader", { name: "Top switch signal" })).toExist()
        .expect(HtmlLocator.role("columnheader", { name: "Score" })).toExist()
        .expect(Locator.text("score pending")).toHaveCount(4)
        .expect(Locator.text("Scores are pending. The list is ranked by fleet size, then distance.")).toExist()
        .expect(Locator.text("hiring, 2026-10-02")).toExist()
    }))

  it.effect("shows the score of a scored prospect, and the signal it counts on", () =>
    Effect.gen(function*() {
      const s = yield* HtmlScene.make(ProspectsPage, { route: list, board: scoredBoard })
      s.expect(Locator.text("score pending")).toHaveCount(0)
        .expect(HtmlLocator.role("cell", { name: "71" })).toExist()
        .expect(HtmlLocator.role("cell", { name: "hiring, 2026-10-02" })).toExist()
    }))

  it.effect("keeps the table honest when the filters leave no prospect", () =>
    Effect.gen(function*() {
      const s = yield* HtmlScene.make(ProspectsPage, { route: AppRoute.FindingsProspects({ search: { sort: "score", fleet: 999 } }), board })
      s.expect(Locator.text("No prospect matches these filters.")).toExist()
        .expect(HtmlLocator.role("table")).toHaveCount(0)
        .expect(HtmlLocator.role("button", { name: "Clear filters" })).toExist()
    }))

  it.effect("says so when the data holds no prospect yet", () =>
    Effect.gen(function*() {
      const empty = boardOf(decodeFindings([]))
      const s = yield* HtmlScene.make(ProspectsPage, { route: list, board: empty })
      s.expect(Locator.text("No prospects are on record yet.")).toExist()
        .expect(HtmlLocator.role("table")).toHaveCount(0)
    }))

  it.effect("offers the filter controls by their names", () =>
    Effect.gen(function*() {
      const s = yield* HtmlScene.make(ProspectsPage, { route: list, board })
      s.expect(HtmlLocator.role("combobox", { name: "Area" })).toExist()
        .expect(HtmlLocator.role("combobox", { name: "Sector" })).toExist()
        .expect(HtmlLocator.role("combobox", { name: "Signal type" })).toExist()
        .expect(HtmlLocator.role("combobox", { name: "Sort by" })).toExist()
        .expect(HtmlLocator.role("spinbutton", { name: "Fleet size, at least" })).toExist()
        .expect(HtmlLocator.role("spinbutton", { name: "Minimum score" })).toExist()
    }))
})

describe("ProspectsPage drawer", () => {
  it.effect("opens a dialog for the prospect in the route, with its name and its facts", () =>
    Effect.gen(function*() {
      const s = yield* HtmlScene.make(ProspectsPage, { route: drawerOf("alpha-hauling"), board })
      s.expect(HtmlLocator.role("dialog", { name: "Example Hauling Co." })).toExist()
        .expect(HtmlLocator.role("heading", { name: "Example Hauling Co." })).toExist()
        .expect(Locator.text("Example Fleet Services Ltd.")).toExist()
        .expect(Locator.text("Probable customer of Example Fleet Services Ltd.")).toExist()
        .expect(Locator.text("Score pending.")).toExist()
    }))

  it.effect("breaks the score into fit, signal and proximity", () =>
    Effect.gen(function*() {
      const s = yield* HtmlScene.make(ProspectsPage, { route: drawerOf("bravo-construction"), board: scoredBoard })
      s.expect(Locator.text("71 of 100")).toExist()
        .expect(Locator.text("40 points")).toExist()
        .expect(Locator.text("15 points")).toExist()
        .expect(Locator.text("16 points")).toExist()
    }))

  it.effect("lists the dated signal timeline, and marks a signal that has left its window", () =>
    Effect.gen(function*() {
      const s = yield* HtmlScene.make(ProspectsPage, { route: drawerOf("bravo-construction"), board })
      s.expect(HtmlLocator.role("heading", { name: "Switch signals" })).toExist()
        .expect(Locator.text("2026-10-02")).toExist()
        .expect(Locator.text("2025-01-10")).toExist()
        .expect(Locator.text("(outside its window, so it no longer counts)")).toExist()
    }))

  it.effect("links each signal and the prospect's sources to their pages", () =>
    Effect.gen(function*() {
      const s = yield* HtmlScene.make(ProspectsPage, { route: drawerOf("bravo-construction"), board })
      s.expect(HtmlLocator.role("link", { name: "Example fleet directory (opens in a new tab)" })).toExist()
        .expect(HtmlLocator.role("link", { name: "Example fleet news (opens in a new tab)" })).toExist()
    }))

  it.effect("says a prospect with no signal has none on record", () =>
    Effect.gen(function*() {
      const s = yield* HtmlScene.make(ProspectsPage, { route: drawerOf("delta-works-yard"), board })
      s.expect(Locator.text("No switch signals on record for this prospect yet.")).toExist()
        .expect(Locator.text("Not named in the data")).toExist()
    }))

  it.effect("shows a why-now line and a draft opener when the brief has them", () =>
    Effect.gen(function*() {
      const briefed = boardOf(decodeFindings([prospectsTopic()]), {
        briefs: { "alpha-hauling": { whyNow: "Its hiring post came out this month.", opener: "Hi, we service vans in Tilbury." } }
      })
      const s = yield* HtmlScene.make(ProspectsPage, { route: drawerOf("alpha-hauling"), board: briefed })
      s.expect(HtmlLocator.role("heading", { name: "Why now" })).toExist()
        .expect(Locator.text("Its hiring post came out this month.")).toExist()
        .expect(HtmlLocator.role("heading", { name: "Draft opener" })).toExist()
    }))

  it.effect("leaves the list behind the drawer in place, with the same rows", () =>
    Effect.gen(function*() {
      const s = yield* HtmlScene.make(ProspectsPage, { route: drawerOf("alpha-hauling"), board })
      s.expect(HtmlLocator.role("table", { name: "Ranked prospects" })).toExist()
        .expect(HtmlLocator.role("row")).toHaveCount(5)
    }))
})

describe("ProspectsPage reading", () => {
  it.effect("shows the date the signal windows are counted to, on the page", () =>
    Effect.gen(function*() {
      const s = yield* HtmlScene.make(ProspectsPage, { route: list, board })
      s.expect(Locator.text("Signal windows counted to 2026-12-19")).toExist()
    }))

  it.effect("says a prospect whose signals are all outside their windows has none in its window", () =>
    Effect.gen(function*() {
      // Only an old complaint, outside its 12 months, remains for delta-works-yard.
      const topic = {
        ...prospectsTopic(),
        files: { ...prospectsTopic().files, "signals.json": JSON.stringify([
        {
          signal_id: "sig-delta-complaint", type: "complaint", subject: { kind: "prospect", id: "delta-works-yard" },
          event_date: "2024-01-01", observed_at: "2026-12-19", strength: 0.8, claim_ids: ["pc-construction-complaint"]
        }
      ]) }
      }
      const s = yield* HtmlScene.make(ProspectsPage, { route: list, board: boardOf(decodeFindings([topic])) })
      s.expect(Locator.text("None in its window")).toExist()
    }))

  it.effect("keeps a filter's value in its control when the list has no such option", () =>
    Effect.gen(function*() {
      const s = yield* HtmlScene.make(ProspectsPage, {
        route: AppRoute.FindingsProspects({ search: { sort: "score", area: "Other" } }),
        board
      })
      s.expect(HtmlLocator.role("option", { name: "Other" })).toExist()
    }))

  it.effect("does not show the count of likely existing accounts on the public page", () =>
    Effect.gen(function*() {
      const s = yield* HtmlScene.make(ProspectsPage, { route: list, board })
      s.expect(Locator.text("left out", { exact: false })).toBeAbsent()
    }))
})

describe("ProspectsPage flagged prospect", () => {
  it.effect("says only that the prospect is not ranked, with no address and no customer claim", () =>
    Effect.gen(function*() {
      const s = yield* HtmlScene.make(ProspectsPage, { route: drawerOf("echo-existing"), board })
      s.expect(Locator.text("This prospect is not ranked.")).toExist()
        .expect(Locator.text("Example Boulevard, Richmond, BC")).toHaveCount(0)
        .expect(Locator.text("already a customer")).toHaveCount(0)
    }))
})

describe("ProspectsPage flagged prospect, title", () => {
  it.effect("keeps the business name as the drawer's title, since its page answers 200", () =>
    Effect.gen(function*() {
      const s = yield* HtmlScene.make(ProspectsPage, { route: drawerOf("echo-existing"), board })
      s.expect(HtmlLocator.role("dialog", { name: "Example Existing Account" })).toExist()
        .expect(HtmlLocator.role("heading", { name: "Example Existing Account" })).toExist()
    }))
})

describe("ProspectsPage when every prospect is flagged", () => {
  it.effect("says every prospect is a likely existing account, not that none is on record", () =>
    Effect.gen(function*() {
      const findings = decodeFindings([prospectsTopic()])
      const allFlagged = boardOf({ ...findings, prospects: findings.prospects.map((prospect) => ({ ...prospect, likely_existing_account: true })) })
      const s = yield* HtmlScene.make(ProspectsPage, { route: list, board: allFlagged })
      s.expect(Locator.text("No prospects are on record yet.")).toHaveCount(0)
        .expect(Locator.text("Every prospect on record is a likely existing account, so none is ranked.")).toExist()
    }))
})
