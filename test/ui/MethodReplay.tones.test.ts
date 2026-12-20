import { contrastRatio, replayTones, statusLabelNames } from "#components/MethodReplay"
import { describe, expect, it } from "vitest"

// The replay's colours are a design promise: each state's text meets WCAG AA (4.5:1) on its own
// background, and each state names itself in words, so colour is never the only signal.
describe("replay tones", () => {
  it("meets WCAG AA contrast for text on every state's background", () => {
    for (const [status, tone] of Object.entries(replayTones)) {
      expect(contrastRatio(tone.text, tone.background), status).toBeGreaterThanOrEqual(4.5)
    }
  })

  it("gives every state a text label, so colour is not the only signal", () => {
    expect(Object.keys(replayTones).sort()).toEqual(["failure", "queued", "retried", "retrying", "running", "success"])
    for (const status of Object.keys(replayTones)) {
      expect(statusLabelNames[status as keyof typeof statusLabelNames]).toBeTruthy()
    }
  })

  it("computes WCAG contrast: black on white is 21 to 1", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 5)
  })
})
