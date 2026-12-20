import { MethodReplay, MethodReplayMessage } from "#components/MethodReplay"
import { timelineOf } from "#domain/Replay"
import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"
import { Story } from "effect/ui/testing"
import { methodInput } from "../domain/method-fixture.ts"

// The replay's messages, tested through the Story: what each one does to the Model, and which
// Subscription runs. The clock runs only while the replay plays, under the name "clock".
const input = methodInput()
const ALL = timelineOf(input, "all").durationMs
const FIXTURE = timelineOf(input, "fixture").durationMs

describe("MethodReplay", () => {
  it.effect("opens at the final state, paused, on all topics", () =>
    Effect.gen(function*() {
      const s = yield* Story.make(MethodReplay, input)
      assert.deepStrictEqual(s.model, { topic: "all", elapsed: ALL, playing: false, speed: 1, reducedMotion: false })
      assert.notInclude(s.subscriptions, "clock")
    }))

  it.effect("plays from the start, and runs the clock while it plays", () =>
    Effect.gen(function*() {
      const s = yield* Story.make(MethodReplay, input)
      s.send(MethodReplayMessage.ToggledPlayback())
      assert.strictEqual(s.model.elapsed, 0)
      assert.isTrue(s.model.playing)
      assert.include(s.subscriptions, "clock")
    }))

  it.effect("advances 100 ms a tick at 1x and 400 ms at 4x", () =>
    Effect.gen(function*() {
      const s = yield* Story.make(MethodReplay, input)
      s.send(MethodReplayMessage.RestartedReplay())
      s.send(MethodReplayMessage.TickedClock())
      assert.strictEqual(s.model.elapsed, 100)
      s.send(MethodReplayMessage.ChoseSpeed({ speed: 4 }))
      assert.strictEqual(s.model.speed, 4)
      s.send(MethodReplayMessage.TickedClock())
      assert.strictEqual(s.model.elapsed, 500)
    }))

  it.effect("pauses where it is and stops the clock", () =>
    Effect.gen(function*() {
      const s = yield* Story.make(MethodReplay, input)
      s.send(MethodReplayMessage.RestartedReplay())
      s.send(MethodReplayMessage.TickedClock())
      s.send(MethodReplayMessage.ToggledPlayback())
      assert.isFalse(s.model.playing)
      assert.strictEqual(s.model.elapsed, 100)
      assert.notInclude(s.subscriptions, "clock")
    }))

  it.effect("stops at the end of the run, paused", () =>
    Effect.gen(function*() {
      const s = yield* Story.make(MethodReplay, input)
      s.given((model) => ({ ...model, elapsed: ALL - 100, playing: true }))
      s.send(MethodReplayMessage.TickedClock())
      assert.deepStrictEqual({ elapsed: s.model.elapsed, playing: s.model.playing }, { elapsed: ALL, playing: false })
    }))

  it.effect("restarts from the beginning and plays", () =>
    Effect.gen(function*() {
      const s = yield* Story.make(MethodReplay, input)
      s.send(MethodReplayMessage.RestartedReplay())
      assert.deepStrictEqual({ elapsed: s.model.elapsed, playing: s.model.playing }, { elapsed: 0, playing: true })
    }))

  it.effect("with reduced motion, jumps to the final state and never runs the clock", () =>
    Effect.gen(function*() {
      const s = yield* Story.make(MethodReplay, input)
      s.send(MethodReplayMessage.ChangedMotionPreference({ reduced: true }))
      s.send(MethodReplayMessage.RestartedReplay())
      assert.deepStrictEqual({ elapsed: s.model.elapsed, playing: s.model.playing }, { elapsed: 0, playing: false })
      s.send(MethodReplayMessage.ToggledPlayback())
      assert.deepStrictEqual({ elapsed: s.model.elapsed, playing: s.model.playing }, { elapsed: ALL, playing: false })
      assert.notInclude(s.subscriptions, "clock")
    }))

  it.effect("turning reduced motion on while the replay runs stops it at the final state", () =>
    Effect.gen(function*() {
      const s = yield* Story.make(MethodReplay, input)
      s.send(MethodReplayMessage.RestartedReplay())
      s.send(MethodReplayMessage.ChangedMotionPreference({ reduced: true }))
      assert.deepStrictEqual({ elapsed: s.model.elapsed, playing: s.model.playing }, { elapsed: ALL, playing: false })
    }))

  it.effect("steps to the next and previous event time, paused", () =>
    Effect.gen(function*() {
      const s = yield* Story.make(MethodReplay, input)
      s.given((model) => ({ ...model, elapsed: 0 }))
      s.send(MethodReplayMessage.SteppedReplay({ direction: "next" }))
      assert.strictEqual(s.model.elapsed, 450)
      assert.isFalse(s.model.playing)
      s.send(MethodReplayMessage.SteppedReplay({ direction: "previous" }))
      assert.strictEqual(s.model.elapsed, 0)
    }))

  it.effect("a new topic shows that topic's final state, paused", () =>
    Effect.gen(function*() {
      const s = yield* Story.make(MethodReplay, input)
      s.send(MethodReplayMessage.RestartedReplay())
      s.send(MethodReplayMessage.ChoseTopic({ topic: "fixture" }))
      assert.deepStrictEqual(s.model, { topic: "fixture", elapsed: FIXTURE, playing: false, speed: 1, reducedMotion: false })
    }))

  it.effect("an unknown topic shows all topics", () =>
    Effect.gen(function*() {
      const s = yield* Story.make(MethodReplay, input)
      s.send(MethodReplayMessage.ChoseTopic({ topic: "no-such-topic" }))
      assert.strictEqual(s.model.topic, "all")
    }))
})
