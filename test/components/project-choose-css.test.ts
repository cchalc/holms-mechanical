import { describe, expect, it } from "vitest"
import { chooseCss } from "../../src/components/project/choose.css.ts"

// The toast region is a kit Toast viewport drawn as a manual popover, shown (showPopover) as soon as the page
// is live, whether or not a toast is up. With the browser's default popover box (border, auto margin, inset 0)
// it drew an empty bordered box under the room's sub-nav. Empty, it must draw nothing: no border, no margin,
// pinned bottom right. Before the page is live (server HTML, popover closed) it stays hidden.
describe("choose screen CSS: the toast region", () => {
  it("hides the region before the page is live, while its popover is closed", () => {
    expect(chooseCss).toMatch(/\.project \.choose-toasts:not\(:popover-open\)\s*\{[^}]*display:\s*none/)
  })
  it("drops the default popover box and pins the region bottom right", () => {
    const rule = chooseCss.match(/\.project \.choose-toasts\s*\{([^}]*)\}/)?.[1] ?? ""
    expect(rule).toMatch(/(^|;)\s*border:\s*0\s*(;|$)/)
    expect(rule).toMatch(/(^|;)\s*margin:\s*0\s*(;|$)/)
    expect(rule).toMatch(/(^|;)\s*inset:\s*auto 1rem 1rem auto\s*(;|$)/)
  })
})
