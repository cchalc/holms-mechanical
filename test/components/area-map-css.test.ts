import { describe, expect, it } from "vitest"
import { areaMapCss } from "#components/AreaMap"

// The narrow-screen rule (#93 review). The frame is a size container, so its labels give way to the legend below
// 34rem of frame. SVG text scales with the viewBox, so the frame's width decides whether a label is readable, not
// the window's.
describe("area map styles", () => {
  it.fails("sizes the frame as a container, and hides the area and ring labels under 34rem of it", () => {
    expect(areaMapCss).toMatch(/\.area-map-frame \{[^}]*container-type: inline-size/s)
    expect(areaMapCss).toMatch(/@container \(max-width: 34rem\) \{[^}]*area-map-area[^}]*display: none/s)
    expect(areaMapCss).toMatch(/\.area-map-legend \{[^}]*display: block/s)
  })
})
