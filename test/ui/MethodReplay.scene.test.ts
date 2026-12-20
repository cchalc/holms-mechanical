import { MethodReplay } from "#components/MethodReplay"
import { timelineOf } from "#domain/Replay"
import { describe, it } from "@effect/vitest"
import { Effect } from "effect"
import { HtmlLocator, HtmlScene } from "effect/ui/html/testing"
import { Locator } from "effect/ui/testing"
import { methodInput } from "../domain/method-fixture.ts"

// What a user sees: each card by its label and its status, the ledger counts by name, and the
// controls by role. Scenes run no clock, so the replay stays where the test leaves it. A card and a tally are
// found by their test id (the card's id, the tally's name): a list item has no name of its own to find it by.
const input = methodInput()
const idOf = (label: string): string => {
  const found = timelineOf(input, "all").cards.find((item) => item.label === label)
  if (found === undefined) throw new Error(`no card labelled ${label}`)
  return found.id
}
const card = (label: string, status: string) => Locator.inside(Locator.testId(idOf(label)), Locator.text(status))
const tally = (name: string) => Locator.testId(name)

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
      s.expect(tally("Sources fetched")).toHaveText("1Sources fetched")
        .expect(tally("Evidence captured")).toHaveText("1Evidence captured")
        .expect(tally("Claims")).toHaveText("1Claims")
        .expect(tally("Records")).toHaveText("4Records")
    }))

  it.effect("says how many steps have reconstructed times, and marks each one, on the page", () =>
    Effect.gen(function*() {
      const s = yield* HtmlScene.make(MethodReplay, input)
      s.expect(Locator.text("3 of 8 steps have reconstructed times", { exact: false })).toExist()
        .expect(Locator.text("Reconstructed time")).toHaveCount(3)
        .click(HtmlLocator.role("button", { name: "fixture" }))
        .expect(Locator.text("steps have reconstructed times", { exact: false })).toHaveCount(0)
        .expect(Locator.text("Reconstructed time")).toHaveCount(0)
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

  // A card and a tally have no aria-label: their text is what a reader gets.
  it.effect("gives cards and tallies no aria-label, so their text is what a reader gets", () =>
    Effect.gen(function*() {
      const s = yield* HtmlScene.make(MethodReplay, input)
      s.expect(Locator.and(Locator.tag("li"), Locator.attr("aria-label"))).toBeAbsent()
    }))

  it.effect("draws no host line when a source has no host", () =>
    Effect.gen(function*() {
      const blank = { ...input, sources: input.sources.map((source) => ({ ...source, host: "" })) }
      const s = yield* HtmlScene.make(MethodReplay, blank)
      s.expect(Locator.className("replay-card-host")).toBeAbsent()
    }))
})
