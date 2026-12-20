import { describe, expect } from "vitest"
import { gen, property } from "@anomaly/tear/pbt"
import { propTest } from "@anomaly/tear/pbt/vitest"
import { Option, Schema } from "effect"
import {
  listedPages,
  type Page,
  PageFrontmatter,
  parseTags,
  slugFromFileName
} from "#domain/Page"

// Property tests: each rule must hold for every generated input. The alphabets are small on purpose,
// so separators, repeats and edge lengths come up often (tear shrinks any failure to a minimal case).

const slugChars = gen.constantFrom("a", "b", "0", "-")
const validSlug = gen
  .tuple(gen.constantFrom("a", "0", "z"), gen.array(slugChars, { maxLength: 4 }))
  .map(([head, rest]) => head + rest.join(""))
// Most names end in .md, so the slug branch is reached often; the rest test the rejects.
const anyFileName = gen
  .tuple(
    gen.array(gen.constantFrom("a", "Z", "0", "-", ".", "/", " ", "_"), { maxLength: 8 }),
    gen.constantFrom(".md", ".md", ".txt", "")
  )
  .map(([chars, ext]) => chars.join("") + ext)
const directory = gen.constantFrom("", "content/", "a/b/")

const isValidSlug = (slug: string) => /^[a-z0-9][a-z0-9-]*$/.test(slug)

// A real day: YYYY-MM-DD, a month from 1 to 12, and a day the month has (leap years included).
const isRealDay = (date: string): boolean => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date)
  if (match === null) return false
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1] ?? 0
  return month >= 1 && month <= 12 && day >= 1 && day <= days
}

const decodesDate = (date: string): boolean => {
  try {
    Schema.decodeUnknownSync(PageFrontmatter)({ title: "T", summary: "S", date })
    return true
  } catch {
    return false
  }
}

const page = (overrides: Partial<Page> & Pick<Page, "slug">): Page => ({
  title: overrides.slug,
  summary: "",
  date: undefined,
  tags: [],
  draft: false,
  ...overrides
})

const pageGen = gen
  .tuple(
    gen.constantFrom("index", "a", "b", "c"),
    gen.constantFrom<string | undefined>(undefined, "2025-06-01", "2026-01-01"),
    gen.constantFrom("Alpha", "Beta"),
    gen.bool()
  )
  .map(([slug, date, title, draft]) => page({ slug, date, title, draft }))

describe("slugFromFileName (properties)", () => {
  propTest(
    "a file name built from a valid slug gives that slug back",
    property(validSlug, directory, (slug, dir, cx) => {
      cx.collect(slug.length > 1 ? "multi-character slug" : "single-character slug")
      const result = slugFromFileName(`${dir}${slug}.md`)
      expect(Option.getOrUndefined(result), "slug-round-trip").toBe(slug)
    })
  )

  propTest(
    "any slug it returns is URL-safe and the file name is that slug plus .md",
    property(anyFileName, (name) => {
      const result = slugFromFileName(name)
      if (Option.isSome(result)) {
        expect(isValidSlug(result.value), "slug-is-url-safe").toBe(true)
        expect(name.split("/").pop(), "file-name-is-slug-md").toBe(`${result.value}.md`)
      }
    })
  )
})

describe("PageFrontmatter (properties)", () => {
  propTest(
    "decodes a date exactly when it is a real YYYY-MM-DD day",
    property(
      gen.array(gen.constantFrom("0", "1", "2", "-", "x"), { maxLength: 10 }).map((chars) => chars.join("")),
      (date) => {
        expect(decodesDate(date), "date-is-real-day").toBe(isRealDay(date))
      }
    )
  )

  propTest(
    "accepts every well-formed date",
    // Days 1 to 28 exist in every month, so every generated date is a real day.
    property(gen.int(0, 9999), gen.int(1, 12), gen.int(1, 28), (year, month, day) => {
      const pad = (n: number, width: number) => String(n).padStart(width, "0")
      expect(decodesDate(`${pad(year, 4)}-${pad(month, 2)}-${pad(day, 2)}`), "valid-date-accepted").toBe(true)
    })
  )

  propTest(
    "draft is accepted only as the literal true or false",
    property(gen.constantFrom("true", "false", "yes", "True", "1", ""), (draft) => {
      const accepted = Schema.decodeUnknownOption(PageFrontmatter)({ title: "T", summary: "S", draft })
      expect(Option.isSome(accepted), "draft-literal-only").toBe(draft === "true" || draft === "false")
    })
  )
})

describe("parseTags (properties)", () => {
  const rawTags = gen.array(gen.constantFrom("a", "b", " ", ","), { maxLength: 8 }).map((chars) => chars.join(""))

  propTest(
    "is idempotent: parsing its own output changes nothing",
    property(rawTags, (raw) => {
      const once = parseTags(raw)
      expect(parseTags(once.join(",")), "tags-idempotent").toStrictEqual(once)
    })
  )

  propTest(
    "every tag is trimmed, non-empty and free of commas",
    property(rawTags, (raw) => {
      for (const tag of parseTags(raw)) {
        expect(tag.length > 0 && tag === tag.trim() && !tag.includes(","), "tag-is-clean").toBe(true)
      }
    })
  )

  propTest(
    "reads back a list of clean, distinct tags unchanged",
    // A repeated tag is dropped, so the generated list has each tag once, in the order drawn.
    property(
      gen.array(gen.constantFrom("a", "bb", "c-d"), { maxLength: 3 }).map((tags) => [...new Set(tags)]),
      (tags) => {
        expect(parseTags(tags.join(", ")), "clean-tags-round-trip").toStrictEqual(tags)
      }
    )
  )
})

describe("listedPages (properties)", () => {
  propTest(
    "never lists a draft or the home file, and lists every routable page",
    property(gen.array(pageGen, { maxLength: 6 }), (pages) => {
      const listed = listedPages(pages)
      expect(listed.every((p) => !p.draft && p.slug !== "index"), "no-drafts-or-home").toBe(true)
      const routable = pages.filter((p) => !p.draft && p.slug !== "index")
      expect(listed.length, "every-routable-page-listed").toBe(routable.length)
    })
  )

  propTest(
    "is newest first, with undated pages after every dated one",
    property(gen.array(pageGen, { maxLength: 6 }), (pages) => {
      const listed = listedPages(pages)
      for (let i = 1; i < listed.length; i++) {
        const before = listed[i - 1]!
        const after = listed[i]!
        if (after.date === undefined) continue
        expect(before.date !== undefined && before.date >= after.date, "newest-first").toBe(true)
      }
    })
  )
})
