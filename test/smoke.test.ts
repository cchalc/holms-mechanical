import { describe, expect, it } from "@effect/vitest"
import { Effect } from "effect"

// Proves the toolchain (TypeScript, vitest, @effect/vitest) is wired. Replace once real tests land.
describe("toolchain", () => {
  it.effect("runs an Effect test", () =>
    Effect.gen(function*() {
      const n = yield* Effect.succeed(1 + 1)
      expect(n).toBe(2)
    }))
})
