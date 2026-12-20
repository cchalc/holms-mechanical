import { describe, expect, it } from "vitest"
import { projectCss } from "../../src/components/project/theme.ts"

// The header strip sits beside the room, not inside `.project`, so it cannot inherit the room's custom
// properties. Every var() a `.site:has(.project)` rule uses must be declared on `.site:has(.project)` itself,
// or it resolves to unset (no colour, no border, no focus ring).
const rules = (css: string): ReadonlyArray<{ selector: string; body: string }> =>
  [...css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({
    selector: m[1]!.trim(),
    body: m[2]!
  }))

describe("project theme: site chrome on room pages", () => {
  it("declares every custom property the header-strip rules use", () => {
    const all = rules(projectCss)
    const chrome = all.filter((r) => r.selector.startsWith(".site:has(.project)"))
    const used = new Set(chrome.flatMap((r) => [...r.body.matchAll(/var\((--[\w-]+)\)/g)].map((m) => m[1]!)))
    const declared = new Set(
      all
        .filter((r) => r.selector === ".site:has(.project)")
        .flatMap((r) => [...r.body.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]!))
    )
    expect(used.size).toBeGreaterThan(0)
    expect([...used].filter((name) => !declared.has(name))).toEqual([])
  })
})
