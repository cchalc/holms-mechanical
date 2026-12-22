import { MethodReplay } from "#components/MethodReplay"
import { timelineOf } from "#domain/Replay"
import { layer } from "@effect/vitest"
import { Effect, Layer } from "effect"
import { TestClock } from "effect/testing"
import { HtmlLocator, HtmlPlay, TestMediaQueries } from "effect/ui/html/testing"
import { Locator, TestHost } from "effect/ui/testing"
import { methodInput } from "../domain/method-fixture.ts"

// The replay on TestHost: the clock is TestClock, so each step below moves time by an exact amount and
// the cards must change state in order. The replay's own clock ticks every 100 ms, so each checkpoint
// falls on a tick.
const input = methodInput()
// A card is found by its id, its test id, since a list item has no name of its own.
const idOf = (label: string): string => {
  const found = timelineOf(input, "all").cards.find((item) => item.label === label)
  if (found === undefined) throw new Error(`no card labelled ${label}`)
  return found.id
}
const card = (label: string, status: string) => Locator.inside(Locator.testId(idOf(label)), Locator.text(status))
const SEARCH = "Search the example directory"
const FETCH = "Fetch the fleet directory listing"
const SECOND = "Fetch the second page of the listing"

layer(Layer.merge(TestHost.layer(), TestMediaQueries.layer), { buildPerTest: true })("MethodReplay", (it) => {
  it.effect("plays under the test clock, and the cards change state in order", () =>
    Effect.gen(function*() {
      const play = yield* HtmlPlay.make(MethodReplay, input)
      yield* play.click("Restart")
      yield* play.expect(card(SEARCH, "Running")).toExist()
      yield* play.expect(card(FETCH, "Queued")).toExist()

      // 500 ms: the second page starts at 450 ms and runs.
      yield* TestClock.adjust("500 millis")
      yield* play.expect(card(SECOND, "Running")).toExist()
      yield* play.expect(card(FETCH, "Queued")).toExist()

      // 900 ms: the first fetch starts.
      yield* TestClock.adjust("400 millis")
      yield* play.expect(card(FETCH, "Running")).toExist()

      // 2000 ms: the first fetch has pulsed a retry, and the second page has failed.
      yield* TestClock.adjust("1100 millis")
      yield* play.expect(card(FETCH, "Retrying, attempt 2 of 3")).toExist()
      yield* play.expect(card(SECOND, "Failed after 2 attempts")).toExist()

      // 3000 ms: the third attempt.
      yield* TestClock.adjust("1000 millis")
      yield* play.expect(card(FETCH, "Retrying, attempt 3 of 3")).toExist()

      // 4100 ms: the fetch is finished, and the ledger has its first source.
      yield* TestClock.adjust("1100 millis")
      yield* play.expect(card(FETCH, "Retried after 3 attempts")).toExist()
      yield* play.expect(Locator.testId("Sources fetched")).toHaveText("1Sources fetched")

      // The end of the run: the replay stops, and Play is offered again.
      yield* TestClock.adjust("5500 millis")
      yield* play.expect(HtmlLocator.role("button", { name: "Play" })).toExist()
      yield* play.expect(HtmlLocator.role("button", { name: "Pause" })).toHaveCount(0)
    }))

  it.effect("plays, pauses, restarts and plays again from the keyboard", () =>
    Effect.gen(function*() {
      const play = yield* HtmlPlay.make(MethodReplay, input)
      yield* play.press("r")
      yield* TestClock.adjust("500 millis")
      yield* play.expect(card(SECOND, "Running")).toExist()

      // p pauses: the clock stops, so the first fetch never starts.
      yield* play.press("p")
      yield* TestClock.adjust("900 millis")
      yield* play.expect(card(FETCH, "Queued")).toExist()

      // p plays again from where it paused.
      yield* play.press("p")
      yield* TestClock.adjust("400 millis")
      yield* play.expect(card(FETCH, "Running")).toExist()

      // r restarts from the beginning and plays.
      yield* play.press("r")
      yield* play.expect(card(SEARCH, "Running")).toExist()
      yield* play.expect(card(FETCH, "Queued")).toExist()
    }))

  it.effect("with reduced motion, Play jumps to the final state, and the steps walk through the run", () =>
    Effect.gen(function*() {
      yield* TestMediaQueries.set("(prefers-reduced-motion: reduce)", true)
      const play = yield* HtmlPlay.make(MethodReplay, input)
      yield* play.click("Restart")
      yield* play.expect(card(SEARCH, "Running")).toExist()
      yield* play.click("Next step")
      yield* play.expect(card(SECOND, "Running")).toExist()
      yield* play.expect(card(FETCH, "Queued")).toExist()

      yield* play.click("Play")
      yield* play.expect(card(FETCH, "Retried after 3 attempts")).toExist()
      // Nothing moves on its own: the clock is not run under reduced motion.
      yield* TestClock.adjust("10 seconds")
      yield* play.expect(card(FETCH, "Retried after 3 attempts")).toExist()
      yield* play.expect(HtmlLocator.role("button", { name: "Play" })).toExist()
    }))

  // Red until the arrow keys act only from inside the replay. With focus outside it, ArrowRight must not step.
  it.effect("arrow keys step the replay only when focus is inside it", () =>
    Effect.gen(function*() {
      const play = yield* HtmlPlay.make(MethodReplay, input)
      yield* play.press("r")
      yield* play.press("ArrowRight")
      yield* play.expectIgnored()
      yield* play.expect(card(SECOND, "Queued")).toExist()
    }))

  it.effect("with focus on a replay control, ArrowRight steps the replay", () =>
    Effect.gen(function*() {
      const play = yield* HtmlPlay.make(MethodReplay, input)
      yield* play.click("Restart")
      yield* play.press("ArrowRight")
      yield* play.expect(card(SECOND, "Running")).toExist()
    }))
})
