import { WhyTilburyPage } from "#pages/WhyTilburyPage"
import { describe, it } from "@effect/vitest"
import { Effect } from "effect"
import { HtmlLocator, HtmlScene } from "effect/ui/html/testing"
import { Locator } from "effect/ui/testing"
import { whyTilburyFixture } from "./why-tilbury-fixture.ts"

// What a user sees, found by role and name. The segment toggles, the matrix cells and the detail panel.
const view = whyTilburyFixture()
const tab = (name: string) => HtmlLocator.role("button", { name })
const cell = (name: string) => HtmlLocator.role("button", { name })

describe("WhyTilburyPage", () => {
  it.effect("shows one toggle per segment, the lead pressed", () =>
    Effect.gen(function*() {
      const s = yield* HtmlScene.make(WhyTilburyPage, { view })
      s.expect(tab("Tilbury workers")).toHaveAttribute("aria-pressed", "true")
        .expect(tab("RV owners")).toHaveAttribute("aria-pressed", "false")
        .expect(HtmlLocator.role("heading", { name: "Channel-play matrix" })).toExist()
    }))

  it.effect("shows the selected segment's size, its drivers and their sources as new-tab links", () =>
    Effect.gen(function*() {
      const s = yield* HtmlScene.make(WhyTilburyPage, { view })
      s.expect(Locator.text("Size: about 8,000 workers in Tilbury Industrial Park")).toExist()
        .expect(Locator.text("Drop the car on the way in.")).toExist()
        // The city report is cited by the size and by the first driver: two links, each opening in a new tab.
        .expect(HtmlLocator.role("link", { name: "City report (opens in a new tab)" })).toHaveCount(2)
    }))

  it.effect("switches to a segment with no size and says it is not sized", () =>
    Effect.gen(function*() {
      const s = yield* HtmlScene.make(WhyTilburyPage, { view })
      s.click(tab("RV owners"))
        .expect(tab("RV owners")).toHaveAttribute("aria-pressed", "true")
        .expect(tab("Tilbury workers")).toHaveAttribute("aria-pressed", "false")
        .expect(Locator.text("Size: not sized")).toExist()
        .expect(Locator.text("No source is registered for this driver.")).toExist()
    }))

  it.effect("names every matrix cell in words, so colour is not the only signal", () =>
    Effect.gen(function*() {
      const s = yield* HtmlScene.make(WhyTilburyPage, { view })
      s.expect(cell("Tilbury workers through Shop hours and key drop: Moderate evidence, Free")).toExist()
        .expect(cell("Tilbury workers through Meta and Nextdoor ads: Weak evidence, Paid: when you're ready")).toExist()
        .expect(cell("Tilbury workers through Employers: No play yet")).toBeDisabled()
    }))

  it.effect("shows the play, its cost range and kickstart issue when a cell is selected", () =>
    Effect.gen(function*() {
      const s = yield* HtmlScene.make(WhyTilburyPage, { view })
      s.expect(Locator.text("Select a cell in the matrix")).toExist()
        .click(cell("Tilbury workers through Shop hours and key drop: Moderate evidence, Free"))
        .expect(cell("Tilbury workers through Shop hours and key drop: Moderate evidence, Free")).toHaveAttribute("aria-pressed", "true")
        .expect(HtmlLocator.role("heading", { name: "Offer a key drop before 7:00." })).toExist()
        .expect(Locator.text("Kickstart issue #13")).toExist()
        // The survey is cited by the driver and by the claim, so two links name it; both open in a new tab.
        .expect(HtmlLocator.role("link", { name: "Survey (opens in a new tab)" })).toHaveCount(2)
    }))

  it.effect("shows a paid play's range and that it is for when the owner is ready", () =>
    Effect.gen(function*() {
      const s = yield* HtmlScene.make(WhyTilburyPage, { view })
      s.click(cell("Tilbury workers through Meta and Nextdoor ads: Weak evidence, Paid: when you're ready"))
        .expect(Locator.text("C$150 to C$260, one-off")).toExist()
        .expect(Locator.text("Not in the kickstart yet")).toExist()
    }))
})

// Strict expected failures (RED): the page states its rule and its keyword grouping, links each claim and cost range to
// its sources, and notes a claim with no registered source.
describe("WhyTilburyPage sources and rule (review)", () => {
  it.effect("states the target rule on the why-tilbury page too", () =>
    Effect.gen(function*() {
      const s = yield* HtmlScene.make(WhyTilburyPage, { view })
      s.expect(Locator.text("the segment with the most free channel plays backed by moderate or strong evidence")).toExist()
    }))

  it.effect("says that the columns group the channel names by keyword", () =>
    Effect.gen(function*() {
      const s = yield* HtmlScene.make(WhyTilburyPage, { view })
      s.expect(Locator.text("Columns group the research's channel names by keyword.")).toExist()
    }))

  it.effect("links the selected segment's size to the sources its claims cite", () =>
    Effect.gen(function*() {
      const s = yield* HtmlScene.make(WhyTilburyPage, { view })
      // The size cites the city report, and so does the first driver: two links.
      s.expect(HtmlLocator.role("link", { name: "City report (opens in a new tab)" })).toHaveCount(2)
    }))

  it.effect("says when a claim has no registered source", () =>
    Effect.gen(function*() {
      const s = yield* HtmlScene.make(WhyTilburyPage, { view })
      s.click(cell("Tilbury workers through Meta and Nextdoor ads: Weak evidence, Paid: when you're ready"))
        .expect(Locator.text("No source is registered for this claim.")).toExist()
    }))

  it.effect("links a cost range to the sources its claims rest on", () =>
    Effect.gen(function*() {
      const s = yield* HtmlScene.make(WhyTilburyPage, { view })
      s.click(cell("Tilbury workers through Meta and Nextdoor ads: Weak evidence, Paid: when you're ready"))
        .expect(Locator.text("The cost range rests on these sources:")).toExist()
    }))
})
