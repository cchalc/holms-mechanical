import { MethodReplay } from "#components/MethodReplay"
import { describe, it } from "@effect/vitest"
import { Effect } from "effect"
import { HtmlLocator, HtmlScene } from "effect/ui/html/testing"
import { Locator } from "effect/ui/testing"
import { methodInput } from "../domain/method-fixture.ts"

// What a user sees: each card by its label and its status, the ledger counts by name, and the
// controls by role. Scenes run no clock, so the replay stays where the test leaves it.
const input = methodInput()
const card = (label: string, status: string) => HtmlLocator.role("listitem", { name: `${label}: ${status}` })
const tally = (name: string) => HtmlLocator.role("listitem", { name })

describe("MethodReplay", () => {
  it.effect("shows every card's label and final status on all topics", () =>
    Effect.gen(function*() {
      const s = yield* HtmlScene.make(MethodReplay, input)
      s.expect(card("Search the example directory", "Success")).toExist()
        .expect(card("Fetch the fleet directory listing", "Retried after 3 attempts")).toExist()
        .expect(card("Fetch the second page of the listing", "Failed after 2 attempts")).toExist()
        .expect(card("Fetch a competitor's service page", "Success")).toExist()
        .expect(card("Fetch the public review listing", "Failed after 2 attempts")).toExist()
    }))

  it.effect("shows the host of each fetch and never a full locator", () =>
    Effect.gen(function*() {
      const s = yield* HtmlScene.make(MethodReplay, input)
      s.expect(Locator.text("example.com")).toExist()
        .expect(Locator.text("https://")).toHaveCount(0)
    }))

  it.effect("counts the ledger by name, at the end of the run", () =>
    Effect.gen(function*() {
      const s = yield* HtmlScene.make(MethodReplay, input)
      s.expect(tally("Sources fetched: 1")).toExist()
        .expect(tally("Evidence captured: 1")).toExist()
        .expect(tally("Claims: 1")).toExist()
        .expect(tally("Records: 4")).toExist()
    }))

  it.effect("says the times are reconstructed when a run's note says so", () =>
    Effect.gen(function*() {
      const s = yield* HtmlScene.make(MethodReplay, input)
      s.expect(Locator.text("Times reconstructed")).toExist()
        .click(HtmlLocator.role("button", { name: "fixture" }))
        .expect(Locator.text("Times reconstructed")).toHaveCount(0)
    }))

  it.effect("has the playback, speed, step and topic controls, with the chosen speed pressed", () =>
    Effect.gen(function*() {
      const s = yield* HtmlScene.make(MethodReplay, input)
      s.expect(HtmlLocator.role("button", { name: "Play" })).toExist()
        .expect(HtmlLocator.role("button", { name: "Restart" })).toExist()
        .expect(HtmlLocator.role("button", { name: "1x" })).toHaveAttribute("aria-pressed", "true")
        .expect(HtmlLocator.role("button", { name: "4x" })).toHaveAttribute("aria-pressed", "false")
        .expect(HtmlLocator.role("button", { name: "Previous step" })).toExist()
        .expect(HtmlLocator.role("button", { name: "Next step" })).toExist()
        .expect(HtmlLocator.role("button", { name: "All topics" })).toHaveAttribute("aria-pressed", "true")
    }))

  it.effect("Play runs the replay: the button becomes Pause and the first cards run", () =>
    Effect.gen(function*() {
      const s = yield* HtmlScene.make(MethodReplay, input)
      s.click(HtmlLocator.role("button", { name: "Restart" }))
        .expect(card("Search the example directory", "Running")).toExist()
        .expect(card("Fetch the fleet directory listing", "Queued")).toExist()
        .expect(HtmlLocator.role("button", { name: "Pause" })).toExist()
    }))

  it.effect("with reduced motion, Play jumps to the final state and stays paused", () =>
    Effect.gen(function*() {
      const s = yield* HtmlScene.make(MethodReplay, input)
      s.click(HtmlLocator.role("button", { name: "Restart" }))
        .mediaQuery("(prefers-reduced-motion: reduce)", true)
        .expect(card("Search the example directory", "Success")).toExist()
        .expect(HtmlLocator.role("button", { name: "Play" })).toExist()
    }))

  // Red until the page says how many steps are reconstructed, marks each one, and drops the empty host line.
  it.effect.fails("states how many steps have reconstructed times, on the page", () =>
    Effect.gen(function*() {
      const s = yield* HtmlScene.make(MethodReplay, input)
      s.expect(Locator.text("3 of 8 steps have reconstructed times", { exact: false })).toExist()
    }))

  it.effect.fails("marks each reconstructed card on the page", () =>
    Effect.gen(function*() {
      const s = yield* HtmlScene.make(MethodReplay, input)
      s.expect(Locator.text("Reconstructed time")).toHaveCount(3)
    }))

  it.effect.fails("gives cards no aria-label, so their text is what a reader gets", () =>
    Effect.gen(function*() {
      const s = yield* HtmlScene.make(MethodReplay, input)
      s.expect(Locator.and(Locator.tag("li"), Locator.attr("aria-label"))).toBeAbsent()
    }))

  it.effect.fails("draws no host line when a source has no host", () =>
    Effect.gen(function*() {
      const blank = { ...input, sources: input.sources.map((source) => ({ ...source, host: "" })) }
      const s = yield* HtmlScene.make(MethodReplay, blank)
      s.expect(Locator.className("replay-card-host")).toBeAbsent()
    }))
})
