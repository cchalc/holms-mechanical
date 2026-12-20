// Probes for the build check on the Pages artifact (scripts/check-pages.mjs). Each case is a small HTML document
// that the check must refuse, or pass. A `it.fails` is a known failure: the case is not handled yet.
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

const load = (path: string): Promise<Record<string, any>> => import(/* @vite-ignore */ path)
const BASE = "/holms-mechanical"

// A dist directory holding one index.html with the given markup, plus the two files Pages needs.
const distWith = (html: string): string => {
  const root = mkdtempSync(join(tmpdir(), "check-pages-probe-"))
  mkdirSync(root, { recursive: true })
  writeFileSync(join(root, "index.html"), html)
  writeFileSync(join(root, "404.html"), "x")
  writeFileSync(join(root, ".nojekyll"), "")
  return root
}

// True when the build check refuses the markup under the base.
const refuses = async (html: string): Promise<boolean> => {
  const gate = await load("../../scripts/check-pages.mjs")
  return gate.problemsIn(distWith(html), BASE).length > 0
}

describe("the build check's attribute matching", () => {
  it.fails("refuses an unquoted root-relative href", async () => {
    expect(await refuses(`<a href=/research>r</a>`)).toBe(true)
  })
  it.fails("refuses a single-quoted root-relative href", async () => {
    expect(await refuses(`<a href='/research'>r</a>`)).toBe(true)
  })
  it.fails("does not read data-href as an href", async () => {
    expect(await refuses(`<a data-href="/research" href="${BASE}/x">r</a>`)).toBe(false)
  })
})

describe("the build check's other URL places", () => {
  it.fails("refuses a root-relative srcset candidate", async () => {
    expect(await refuses(`<img src="${BASE}/a.png" srcset="${BASE}/a.png 1x, /img/b.png 2x">`)).toBe(true)
  })
  it.fails("refuses a meta refresh target outside the base", async () => {
    expect(await refuses(`<meta http-equiv="refresh" content="0; url=/research">`)).toBe(true)
  })
  it.fails("refuses a canonical link that is the bare base", async () => {
    expect(await refuses(`<link rel="canonical" href="${BASE}">`)).toBe(true)
  })
  it("passes a canonical link with the base and its slash", async () => {
    expect(await refuses(`<link rel="canonical" href="${BASE}/">`)).toBe(false)
  })
})
