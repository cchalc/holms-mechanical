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

  // A cell's border is the edge a reader sees against the matrix's white ground, so every cell meets 3:1 there (WCAG
  // non-text contrast), the empty cell included.
  it.each(Object.entries(matrixTones))("gives the %s cell border 3 to 1 against the matrix ground", (_name, tone) => {
    expect(contrastRatio(tone.border, "#ffffff")).toBeGreaterThanOrEqual(3)
  })
})
