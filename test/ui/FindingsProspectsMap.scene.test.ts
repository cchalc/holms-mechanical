import { prospectBoard } from "#content/Findings"
import { projectionOf } from "#domain/AreaMap"
import { decodeFindings, type TopicInput } from "#domain/Findings"
import { boardOf, type ProspectBoard, type ProspectInputs, visibleRows } from "#domain/Prospects"
import { ProspectsPage } from "#pages/FindingsProspectsPage"
import { AppRoute } from "#routes"
import { describe, it } from "@effect/vitest"
import { Effect } from "effect"
import { HtmlScene } from "effect/ui/html/testing"
import { Locator } from "effect/ui/testing"
import { expect } from "vitest"
import { prospectsTopic } from "../domain/prospects-fixture.ts"

// The map's points and the table's rows are one list: a point is plotted for each row the filters keep, and a
// point's drawer is the row's drawer (#36). The fixture's topics are changed in place of the shared fixture, so
// the counts the other tests pin stay as they are.

type Records = Array<Record<string, unknown>>
const read = (topic: TopicInput, name: string): Records => JSON.parse(topic.files[name] ?? "[]") as Records
const write = (topic: TopicInput, name: string, rows: Records): TopicInput => ({
  ...topic,
  files: { ...topic.files, [name]: JSON.stringify(rows) }
})

// The fixture, with Example Hauling Co.'s fleet of one size (min equal to max).
const withOneFleetSize = (): TopicInput => {
  const topic = prospectsTopic()
  return write(topic, "prospects.json", read(topic, "prospects.json").map((row) =>
    row["prospect_id"] === "alpha-hauling" ? { ...row, fleet_size: { min: 7, max: 7, confidence: "medium" } } : row
  ))
}

// The fixture, with a competitor listed for sale on an unconfirmed claim (the fixture's partial claim), and
// Example Works Yard near it. Works Yard has no dated signal, so its signal points come from the listing alone.
const withListing = (): TopicInput => {
  const base = prospectsTopic()
  const catalogued = write(base, "catalogue.json", [
    ...read(base, "catalogue.json"),
    {
      type: "competitor_sold_or_listed",
      definition: "A fleet competitor is listed for sale or sold",
      sources: ["ps-news"],
      base_strength: 0.2,
      window_months: 24
    }
  ])
  const competitors = write(catalogued, "competitors.json", [
    ...read(catalogued, "competitors.json"),
    {
      competitor_id: "newton-listing",
      name: "Newton listing (name not published)",
      area: "Surrey",
      address: "Newton, Surrey, BC (street address not published)",
      location: { lat: 49.1409, lon: -122.8507 },
      services: ["truck and trailer repair"],
      cvse_facility: "unknown",
      status: "open",
      claim_ids: ["pc-customer-link"]
    }
  ])
  const signalled = write(competitors, "signals.json", [
    ...read(competitors, "signals.json"),
    {
      signal_id: "sig-newton-listed",
      type: "competitor_sold_or_listed",
      subject: { kind: "competitor", id: "newton-listing" },
      event_date: "2026-07-21",
      observed_at: "2026-12-19",
      strength: 0.2,
      claim_ids: ["pc-customer-link"]
    }
  ])
  return write(signalled, "links.json", [
    ...read(signalled, "links.json"),
    {
      prospect_id: "delta-works-yard",
      competitor_id: "newton-listing",
      kind: "nearby_fleet",
      basis: "proximity",
      confidence: "low",
      claim_ids: ["pc-customer-link"]
    }
  ])
}

const board = boardOf(decodeFindings([prospectsTopic()]))
const list = AppRoute.FindingsProspects({ search: { sort: "score" } })
const drawerOf = (id: string) => AppRoute.FindingsProspect({ params: { id }, search: { sort: "score" } })

// The map's rules, read off a board: a competitor is badged when a listing counts or it is not open, and each area
// of the board is labelled once (#36).
const badgedOn = (board: ProspectBoard) => board.competitors.filter((c) => c.listing !== undefined || c.status !== "open")
const areasOn = (board: ProspectBoard): ReadonlyArray<string> =>
  [...new Set([...board.rows.map((row) => row.prospect.area), ...board.competitors.map((c) => c.area)])].sort()

describe("area map points", () => {
  it.effect("plots one point for each row the table shows, with the same prospect", () =>
    Effect.gen(function*() {
      const s = yield* HtmlScene.make(ProspectsPage, { route: list, board })
      const rows = visibleRows(board, { sort: "score" })
      s.expect(Locator.className("area-map-point")).toHaveCount(rows.length)
      for (const row of rows) {
        s.expect(Locator.attr("data-prospect", row.prospect.prospect_id)).toExist()
      }
    }))

  it.effect("plots only the points the filters keep, as the table does", () =>
    Effect.gen(function*() {
      const search = { sort: "score" as const, fleet: 10 }
      const s = yield* HtmlScene.make(ProspectsPage, { route: AppRoute.FindingsProspects({ search }), board })
      const rows = visibleRows(board, search)
      s.expect(Locator.className("area-map-point")).toHaveCount(rows.length)
        .expect(Locator.attr("data-prospect", "alpha-hauling")).toHaveCount(0)
      for (const row of rows) {
        s.expect(Locator.attr("data-prospect", row.prospect.prospect_id)).toExist()
      }
    }))

  it.effect("marks the shop, labels the 5, 10 and 25 km rings, and names the areas", () =>
    Effect.gen(function*() {
      const s = yield* HtmlScene.make(ProspectsPage, { route: list, board })
      s.expect(Locator.className("area-map-shop")).toHaveCount(1)
        .expect(Locator.text("5 km")).toExist()
        .expect(Locator.text("10 km")).toExist()
        .expect(Locator.text("25 km")).toExist()
        .expect(Locator.text("Tilbury")).toExist()
    }))

  // The key is the reader's text for the listing: the map's badge is short (see the counts test), and the points'
  // names are not read, since they sit in an aria-hidden list.
  it.effect("says a fleet competitor listed for sale is unconfirmed, in the key with its name", () =>
    Effect.gen(function*() {
      const s = yield* HtmlScene.make(ProspectsPage, { route: list, board: boardOf(decodeFindings([withListing()])) })
      s.expect(Locator.inside(
        Locator.className("area-map-legend"),
        Locator.text("Newton listing (name not published), Surrey, Listed for sale (unconfirmed)")
      )).toExist()
    }))

  // Counts on the committed board, which the fixture does not cover: the one Newton badge, all seven areas and
  // the shop's label. Locator.text matches a substring, so a count is what shows each label is drawn (#93 review).
  it.effect("labels every badge, every area and the shop on the committed board", () =>
    Effect.gen(function*() {
      const s = yield* HtmlScene.make(ProspectsPage, { route: list, board: prospectBoard })
      s.expect(Locator.className("area-map-badge")).toHaveCount(badgedOn(prospectBoard).length)
        .expect(Locator.className("area-map-area")).toHaveCount(areasOn(prospectBoard).length)
        .expect(Locator.className("area-map-shop-label")).toHaveCount(1)
    }))

  // The shop's square is drawn after the prospect circles, so no circle covers it.
  it.effect("draws the shop over the prospect points, so no circle covers it", () =>
    Effect.gen(function*() {
      const s = yield* HtmlScene.make(ProspectsPage, { route: list, board: prospectBoard })
      const order = Locator.elements(s.root)
      const shop = s.all(Locator.className("area-map-shop"))[0]
      if (shop === undefined) throw new Error("the map draws no shop square")
      for (const circle of s.all(Locator.className("area-map-prospect"))) {
        expect(order.indexOf(shop)).toBeGreaterThan(order.indexOf(circle))
      }
    }))

  // The key names the areas the map labels, which are the whole board's, whatever the filter keeps.
  it.effect("keys every area the map labels, under a filter", () =>
    Effect.gen(function*() {
      const search = { sort: "score" as const, area: "Tilbury" as const }
      const s = yield* HtmlScene.make(ProspectsPage, { route: AppRoute.FindingsProspects({ search }), board: prospectBoard })
      s.expect(Locator.inside(
        Locator.className("area-map-legend"),
        Locator.text(`Areas: ${areasOn(prospectBoard).join(", ")}.`, { exact: true })
      )).toExist()
    }))

  // A badge marks a closed, changed or sold competitor as well as a listing, so the key names all of them.
  it.effect("names every badged competitor in the key, closed ones too", () =>
    Effect.gen(function*() {
      const s = yield* HtmlScene.make(ProspectsPage, { route: list, board })
      s.expect(Locator.inside(
        Locator.className("area-map-legend"),
        Locator.text("Example Truck Repair, Surrey, Closed")
      )).toExist()
    }))

  // With no prospect kept, the text alternative says so, and does not say the points cluster in no area.
  it.effect("says no prospect matches when the filters keep none", () =>
    Effect.gen(function*() {
      const search = { sort: "score" as const, fleet: 100000 }
      const s = yield* HtmlScene.make(ProspectsPage, { route: AppRoute.FindingsProspects({ search }), board: prospectBoard })
      s.expect(Locator.attr("aria-label", /No prospects match the filters\./)).toExist()
        .expect(Locator.attr("aria-label", /clustered in no area/)).toHaveCount(0)
    }))

  // The points sit in an aria-hidden list, so a label on one is not read by anyone: names live on the table.
  it.effect("keeps labels off the aria-hidden points, where no reader reaches them", () =>
    Effect.gen(function*() {
      const s = yield* HtmlScene.make(ProspectsPage, { route: list, board })
      s.expect(Locator.inside(Locator.attr("aria-hidden", "true"), Locator.attr("aria-label"))).toHaveCount(0)
    }))
})

// The frame is the whole board, so a filter moves no point: a kept prospect sits where the whole board's projection
// puts its location (#36). The circles carry the position as cx and cy.
describe("area map frame under a filter", () => {
  it.effect("places a kept prospect where the whole board's projection puts it", () =>
    Effect.gen(function*() {
      const search = { sort: "score" as const, fleet: 10 }
      const s = yield* HtmlScene.make(ProspectsPage, { route: AppRoute.FindingsProspects({ search }), board: prospectBoard })
      const frame = [
        ...prospectBoard.rows.map((row) => row.prospect.location),
        ...prospectBoard.competitors.map((competitor) => competitor.location)
      ]
      const projection = projectionOf(frame)
      const kept = visibleRows(prospectBoard, search)
      expect(kept.length).toBeGreaterThan(0)
      for (const row of kept) {
        const at = projection.project(row.prospect.location)
        s.expect(Locator.and(Locator.attr("cx", at.x.toFixed(2)), Locator.attr("cy", at.y.toFixed(2)))).toExist()
      }
    }))
})

describe("fleet size on one number", () => {
  it.effect("shows a fleet of one size as one number in the table and the drawer", () =>
    Effect.gen(function*() {
      const oneSize = boardOf(decodeFindings([withOneFleetSize()]))
      const s = yield* HtmlScene.make(ProspectsPage, { route: drawerOf("alpha-hauling"), board: oneSize })
      s.expect(Locator.text("7 to 7", { exact: true })).toHaveCount(0)
        .expect(Locator.text("7", { exact: true })).toExist()
    }))
})

describe("signal points from a nearby listing", () => {
  it.effect("says the signal points come from a nearby listing when no dated signal counts", () =>
    Effect.gen(function*() {
      const scores: NonNullable<ProspectInputs["scores"]> = {
        "delta-works-yard": { total: 30, fit: 25, signal: 2, proximity: 3 }
      }
      const withScores = boardOf(decodeFindings([withListing()]), { scores })
      const s = yield* HtmlScene.make(ProspectsPage, { route: drawerOf("delta-works-yard"), board: withScores })
      s.expect(Locator.text(
        "No dated signal; 2 points for being near a competitor that may be listed for sale (unconfirmed)"
      )).toExist()
        .expect(Locator.text("No switch signals on record for this prospect yet.")).toHaveCount(0)
    }))
})
