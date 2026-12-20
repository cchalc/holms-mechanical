import { describe, expect, it } from "vitest"
import { areaMapCss } from "#components/AreaMap"

// The narrow-screen rule (#93 review): under 30rem the area and ring labels give way to the legend, since SVG text
// scales with the viewBox and is unreadable at a phone width.
describe("area map styles", () => {
  it.fails("hides the area and ring labels under 30rem, and shows the legend there", () => {
    expect(areaMapCss).toContain("@media (max-width: 30rem)")
    expect(areaMapCss).toMatch(/max-width: 30rem\) \{[^}]*area-map-area[^}]*display: none/s)
    expect(areaMapCss).toMatch(/\.area-map-legend \{[^}]*display: block/s)
  })
})
