import { decodeFindings, overviewOf } from "#domain/Findings"
import { FindingsPage } from "#pages/FindingsPage"
import { describe, it } from "@effect/vitest"
import { Effect } from "effect"
import { HtmlLocator, HtmlScene } from "effect/ui/html/testing"
import { Locator } from "effect/ui/testing"
import { fixtureTopic } from "../domain/findings-fixture.ts"

// The overview is the page's props, so each scene gives it an overview built from a ledger: the fixture,
// which has one of each record, and an empty one, which is the state before any research is in.
const withData = overviewOf(decodeFindings([fixtureTopic()]))
const withoutData = overviewOf(decodeFindings([]))

const unsized = () => {
  const topic = fixtureTopic()
  const segments = JSON.parse(topic.files["segments.json"] ?? "[]")
  delete segments[0].size
  return overviewOf(decodeFindings([{ ...topic, files: { ...topic.files, "segments.json": JSON.stringify(segments) } }]))
}

describe("FindingsPage", () => {
  it.effect("answers from the data and shows the headline numbers", () =>
    Effect.gen(function*() {
      const s = yield* HtmlScene.make(FindingsPage, { overview: withData })
      s.expect(HtmlLocator.role("heading", { name: "Findings" })).toExist()
        .expect(HtmlLocator.role("heading", { name: "Who to target" })).toExist()
        .expect(HtmlLocator.role("heading", { name: "Which fleets to call" })).toExist()
        .expect(Locator.text("Fixture delivery drivers")).toExist()
        .expect(Locator.text("Research in progress")).toHaveCount(0)
        // Five list items: the two answers and the three headline numbers.
        .expect(HtmlLocator.role("listitem")).toHaveCount(5)
        // The overview links to the replay of the research run, outside the answers and numbers.
        .expect(HtmlLocator.role("link", { name: "How it was found" })).toHaveCount(1)
    }))

  it.effect("says research is in progress for each question when there is no data", () =>
    Effect.gen(function*() {
      const s = yield* HtmlScene.make(FindingsPage, { overview: withoutData })
      s.expect(HtmlLocator.role("heading", { name: "Who to target" })).toExist()
        // Two questions and three headline figures, each with no data behind it.
        .expect(Locator.text("Research in progress")).toHaveCount(5)
    }))

  it.effect("shows a dash, not zero, for a headline figure with no data", () =>
    Effect.gen(function*() {
      const s = yield* HtmlScene.make(FindingsPage, { overview: withoutData })
      s.expect(Locator.text("—")).toHaveCount(3)
        .expect(HtmlLocator.role("listitem")).toHaveCount(5)
    }))

  it.effect("labels the prospect count as excluding likely existing accounts", () =>
    Effect.gen(function*() {
      const s = yield* HtmlScene.make(FindingsPage, { overview: withData })
      s.expect(Locator.text("excluding likely existing accounts")).toExist()
    }))

  it.effect("shows a segment with no public size as not sized", () =>
    Effect.gen(function*() {
      const s = yield* HtmlScene.make(FindingsPage, { overview: unsized() })
      s.expect(Locator.text("not sized")).toExist()
    }))

  it.effect("links to the Why Tilbury view", () =>
    Effect.gen(function*() {
      const s = yield* HtmlScene.make(FindingsPage, { overview: withData })
      s.expect(HtmlLocator.role("link", { name: "Why Tilbury: the segments and the channel-play matrix" })).toExist()
    }))
})

// Strict expected failure (RED): the overview states the target rule and that the owner is to confirm it.
describe("FindingsPage target rule (review)", () => {
  it.effect.fails("states the target rule, and that the owner is to confirm it", () =>
    Effect.gen(function*() {
      const s = yield* HtmlScene.make(FindingsPage, { overview: withData })
      s.expect(Locator.text("the segment with the most free channel plays backed by moderate or strong evidence")).toExist()
        .expect(Locator.text("(rule to be confirmed by the owner)")).toExist()
    }))
})
