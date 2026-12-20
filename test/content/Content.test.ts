import { assert, describe, it } from "@effect/vitest"
import * as Content from "#content/Content"

// The store compiles content/ at build time, so these tests read the seeded pages and check the
// rules hold on them.
describe("content store", () => {
  it("loads every Markdown file in content/ as a page", () => {
    assert.deepStrictEqual(Content.pages.map((page) => page.slug).sort(), ["example", "index"])
  })

  it("uses index.md as the home page, which is not listed", () => {
    assert.strictEqual(Content.home.page.title, "Home")
    assert.deepStrictEqual(Content.listed.map((page) => page.slug), ["example"])
  })

  it("routes the example page and not the home file", () => {
    assert.strictEqual(Content.findEntry("example")?.page.title, "Example page")
    assert.isUndefined(Content.findEntry("index"))
    assert.isUndefined(Content.findEntry("missing"))
  })

  it("compiles the body of each page to a Markdown document", () => {
    const blocks = Content.findEntry("example")?.document.blocks ?? []
    const headings = blocks.flatMap((block) => (block._tag === "Heading" ? [block.level] : []))
    assert.deepStrictEqual(headings, [2, 2, 2])
  })
})
