import { WhyTilburyMessage } from "#components/WhyTilburyView"
import { WhyTilburyPage } from "#pages/WhyTilburyPage"
import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"
import { Story } from "effect/ui/testing"
import { whyTilburyFixture } from "./why-tilbury-fixture.ts"

// The page's model: which segment is selected and which cell. Logic only; what the user sees is in the scene test.
const view = whyTilburyFixture()

describe("WhyTilburyPage", () => {
  it.effect("opens on the lead segment with no cell selected", () =>
    Effect.gen(function*() {
      const s = yield* Story.make(WhyTilburyPage, { view })
      assert.strictEqual(s.model.segment, "tilbury")
      assert.isNull(s.model.cell)
    }))

  it.effect("selects a segment by its id", () =>
    Effect.gen(function*() {
      const s = yield* Story.make(WhyTilburyPage, { view })
      s.send(WhyTilburyMessage.SelectedSegment({ segment: "rv" }))
      assert.strictEqual(s.model.segment, "rv")
    }))

  it.effect("ignores a segment the data does not have", () =>
    Effect.gen(function*() {
      const s = yield* Story.make(WhyTilburyPage, { view })
      s.send(WhyTilburyMessage.SelectedSegment({ segment: "nobody" }))
      assert.strictEqual(s.model.segment, "tilbury")
    }))

  it.effect("selects a cell by its segment and channel", () =>
    Effect.gen(function*() {
      const s = yield* Story.make(WhyTilburyPage, { view })
      s.send(WhyTilburyMessage.SelectedCell({ segment: "tilbury", channel: "email" }))
      assert.deepStrictEqual(s.model.cell, { segment: "tilbury", channel: "email" })
    }))

  it.effect("ignores a cell that is not in the matrix", () =>
    Effect.gen(function*() {
      const s = yield* Story.make(WhyTilburyPage, { view })
      s.send(WhyTilburyMessage.SelectedCell({ segment: "tilbury", channel: "not-a-channel" }))
      assert.isNull(s.model.cell)
    }))
})
