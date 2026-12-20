import { badgeTones, contrastRatio, matrixTones, tabTones, type Tone } from "#components/WhyTilburyView"
import { describe, expect, it } from "vitest"

// The Why Tilbury colours are a design promise: every text meets WCAG AA (4.5:1) on its own background, and each
// tone is judged as the page prints it. Colour is never the only signal: each cell, tab and badge names itself in words.
const tones: ReadonlyArray<readonly [string, Tone]> = [
  ...Object.entries(matrixTones).map(([key, tone]) => [`cell ${key}`, tone] as const),
  ["badge free", badgeTones.free],
  ["badge paid", badgeTones.paid],
  ["tab pressed", tabTones.pressed],
  ["tab idle", tabTones.idle]
]

describe("why tilbury tones", () => {
  it.each(tones)("meets WCAG AA contrast for the text on the %s background", (_name, tone) => {
    expect(contrastRatio(tone.text, tone.background)).toBeGreaterThanOrEqual(4.5)
  })

  it("computes WCAG contrast: black on white is 21 to 1", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 5)
  })

  // Strict expected failure (RED): an empty cell's border is an edge a reader must see, so it meets 3:1 (WCAG non-text).
  it.fails("gives the empty cell border 3 to 1 against the cell", () => {
    expect(contrastRatio(matrixTones.none.border, matrixTones.none.background)).toBeGreaterThanOrEqual(3)
  })
})
