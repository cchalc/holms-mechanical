import { assert, describe, it } from "@effect/vitest"
import * as Content from "#content/Content"

// The store compiles content/ at build time, so these tests read the seeded pages and check the
// rules hold on them. Content streams add pages freely, so assert on the seeded pages and on rules,
// never on the exact set of files.
describe("content store", () => {
  it("loads every Markdown file in content/ as a page", () => {
    const slugs = Content.pages.map((page) => page.slug)
    assert.includeMembers(slugs, ["example", "index"])
    assert.strictEqual(new Set(slugs).size, slugs.length)
  })

  it("uses index.md as the home page, which is not listed", () => {
    assert.strictEqual(Content.home.page.title, "Home")
    const listed = Content.listed.map((page) => page.slug)
    assert.include(listed, "example")
    assert.notInclude(listed, "index")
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

// The loader's refusal of a reserved slug, driven with a fixture module. No file is written into content/:
// the build reads that folder, so a fixture file there would change the site.
describe("reserved slugs", () => {
  const fixture = { default: { blocks: [] }, frontmatter: { title: "Fixture", summary: "A fixture page." } }

  it("makes the loader throw for a content file named findings", () => {
    assert.throws(() => Content.toEntry("/content/findings.md", fixture), /reserved slug "findings"/)
  })

  it("loads a content file whose name only starts with findings", () => {
    assert.strictEqual(Content.toEntry("/content/findings-2.md", fixture).page.slug, "findings-2")
  })
})
