import { describe, expect, it } from "vitest"
import { chooseCss } from "../../src/components/project/choose.css.ts"

// The toast region is a manual popover. A `display` on it overrides the browser rule that hides a closed
// popover, which drew an empty bordered box under the room's sub-nav. The region must stay hidden while it
// is not open, and must not keep the browser's default popover box (border, margin, inset).
describe("choose screen CSS: the toast region", () => {
  it("hides the region while its popover is closed", () => {
    expect(chooseCss).toMatch(/\.project \.choose-toasts:not\(:popover-open\)\s*\{[^}]*display:\s*none/)
  })
  it("drops the default popover border and margin", () => {
    const rule = chooseCss.match(/\.project \.choose-toasts\s*\{([^}]*)\}/)?.[1] ?? ""
    expect(rule).toMatch(/border:\s*0/)
    expect(rule).toMatch(/margin:\s*0/)
  })
})
