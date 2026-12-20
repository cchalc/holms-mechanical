import { assert, describe, it } from "@effect/vitest"
import { Option, Schema } from "effect"
import {
  findRoutablePage,
  listedPages,
  type Page,
  PageFrontmatter,
  pageFromFrontmatter,
  parseTags,
  slugFromFileName
} from "#domain/Page"

const page = (overrides: Partial<Page> & Pick<Page, "slug">): Page => ({
  title: overrides.slug,
  summary: "",
  date: undefined,
  tags: [],
  draft: false,
  ...overrides
})

describe("slugFromFileName", () => {
  it("takes the file name without its directory or .md extension", () => {
    assert.deepStrictEqual(slugFromFileName("example.md"), Option.some("example"))
    assert.deepStrictEqual(slugFromFileName("content/field-notes-2.md"), Option.some("field-notes-2"))
  })

  it("rejects names that are not plain lower-case URL segments", () => {
    assert.deepStrictEqual(slugFromFileName("Example.md"), Option.none())
    assert.deepStrictEqual(slugFromFileName("my page.md"), Option.none())
    assert.deepStrictEqual(slugFromFileName("-leading.md"), Option.none())
    assert.deepStrictEqual(slugFromFileName("notes.txt"), Option.none())
  })
})

describe("PageFrontmatter", () => {
  it("accepts title and summary alone", () => {
    const fm = Schema.decodeUnknownSync(PageFrontmatter)({ title: "T", summary: "S" })
    assert.strictEqual(fm.title, "T")
    assert.isUndefined(fm.draft)
  })

  it("rejects a date that is not YYYY-MM-DD", () => {
    assert.throws(() => Schema.decodeUnknownSync(PageFrontmatter)({ title: "T", summary: "S", date: "2026-1-5" }))
  })

  it("rejects a draft flag that is not the string true or false", () => {
    assert.throws(() => Schema.decodeUnknownSync(PageFrontmatter)({ title: "T", summary: "S", draft: "yes" }))
  })

  it("rejects fields it does not know", () => {
    assert.throws(() =>
      Schema.decodeUnknownSync(PageFrontmatter)({ title: "T", summary: "S", author: "someone" }, {
        onExcessProperty: "error"
      })
    )
  })
})

describe("parseTags", () => {
  it("splits on commas, trims and drops empty entries", () => {
    assert.deepStrictEqual(parseTags(" alpha, beta ,, gamma,"), ["alpha", "beta", "gamma"])
  })

  it("is empty when the field is missing", () => {
    assert.deepStrictEqual(parseTags(undefined), [])
  })
})

describe("pageFromFrontmatter", () => {
  it("reads draft only from the literal string true", () => {
    const base = { title: "T", summary: "S" }
    assert.isTrue(pageFromFrontmatter("a", { ...base, draft: "true" }).draft)
    assert.isFalse(pageFromFrontmatter("a", { ...base, draft: "false" }).draft)
    assert.isFalse(pageFromFrontmatter("a", base).draft)
  })

  it("carries the slug, title, summary, date and tags", () => {
    const result = pageFromFrontmatter("example", {
      title: "Example",
      summary: "A page",
      date: "2026-02-01",
      tags: "one,two"
    })
    assert.deepStrictEqual(result, {
      slug: "example",
      title: "Example",
      summary: "A page",
      date: "2026-02-01",
      tags: ["one", "two"],
      draft: false
    })
  })
})

describe("listedPages", () => {
  it("hides drafts and the home file", () => {
    const pages = [
      page({ slug: "index" }),
      page({ slug: "live" }),
      page({ slug: "wip", draft: true })
    ]
    assert.deepStrictEqual(listedPages(pages).map((p) => p.slug), ["live"])
  })

  it("lists newest first, undated pages last, then by title", () => {
    const pages = [
      page({ slug: "old", title: "Old", date: "2025-01-01" }),
      page({ slug: "undated-b", title: "Beta" }),
      page({ slug: "new", title: "New", date: "2026-06-01" }),
      page({ slug: "undated-a", title: "Alpha" })
    ]
    assert.deepStrictEqual(listedPages(pages).map((p) => p.slug), ["new", "old", "undated-a", "undated-b"])
  })

  it("does not reorder its input", () => {
    const pages = [page({ slug: "a", date: "2024-01-01" }), page({ slug: "b", date: "2026-01-01" })]
    listedPages(pages)
    assert.deepStrictEqual(pages.map((p) => p.slug), ["a", "b"])
  })
})

describe("findRoutablePage", () => {
  const pages = [page({ slug: "index" }), page({ slug: "live" }), page({ slug: "wip", draft: true })]

  it("finds a published page by slug", () => {
    assert.strictEqual(findRoutablePage(pages, "live")?.slug, "live")
  })

  it("does not route drafts, the home file or unknown slugs", () => {
    assert.isUndefined(findRoutablePage(pages, "wip"))
    assert.isUndefined(findRoutablePage(pages, "index"))
    assert.isUndefined(findRoutablePage(pages, "missing"))
  })
})
