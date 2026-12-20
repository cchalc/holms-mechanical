import { Option, Schema } from "effect"

// The Markdown file that is the home page. It is not listed and has no page of its own: the home
// route renders its body above the listing of every other page.
export const HomeSlug = "index"

// A date names a real day of the proleptic Gregorian calendar. Year 0000 is a leap year, as in ISO 8601.
// The pattern check runs first, so the text is YYYY-MM-DD here.
const isCalendarDate = (text: string): boolean => {
  const parts = text.split("-")
  const year = Number(parts[0])
  const month = Number(parts[1])
  const day = Number(parts[2])
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)
  const daysInMonth = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1] ?? 0
  return month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth
}

// Flat `key: value` frontmatter. The Markdown plugin checks the block against this struct and hands
// over strings only, so `draft` is the literal "true" or "false" and `tags` a comma-separated list.
// A field the struct does not know fails the build.
// A title or summary is stored trimmed, and a blank one is refused: an empty <title> or <h1> is not a page.
const Text = Schema.Trim.check(Schema.isNonEmpty())

export const PageFrontmatter = Schema.Struct({
  title: Text,
  summary: Text,
  // YYYY-MM-DD, so string order is date order, and a real day: 2026-02-30 is not a date.
  date: Schema.optionalKey(
    Schema.String.check(
      Schema.isPattern(/^\d{4}-\d{2}-\d{2}$/),
      Schema.makeFilter((text: string) => isCalendarDate(text))
    )
  ),
  tags: Schema.optionalKey(Schema.String),
  draft: Schema.optionalKey(Schema.Literals(["true", "false"]))
})
export type PageFrontmatter = typeof PageFrontmatter.Type

export interface Page {
  readonly slug: string
  readonly title: string
  readonly summary: string
  readonly date: string | undefined
  readonly tags: ReadonlyArray<string>
  readonly draft: boolean
}

// The slug is the file name without `.md`. It must be lower case, digits and hyphens, so every
// slug is a plain URL segment. Anything else is not a page.
export const slugFromFileName = (path: string): Option.Option<string> => {
  const fileName = path.split("/").pop() ?? ""
  const slug = /^([a-z0-9][a-z0-9-]*)\.md$/.exec(fileName)?.[1]
  return slug === undefined ? Option.none() : Option.some(slug)
}

// Comma-separated, trimmed, empty entries dropped, a repeat kept at its first place only and
// case-sensitive. Eight files in content/ write the list as YAML flow syntax, `[a, b]`, so one pair
// of surrounding brackets is removed first.
export const parseTags = (raw: string | undefined): ReadonlyArray<string> => {
  if (raw === undefined) return []
  const list = raw.trim().replace(/^\[(.*)\]$/s, "$1")
  const tags: Array<string> = []
  for (const part of list.split(",")) {
    const tag = part.trim()
    if (tag.length > 0 && !tags.includes(tag)) tags.push(tag)
  }
  return tags
}

export const pageFromFrontmatter = (slug: string, frontmatter: PageFrontmatter): Page => ({
  slug,
  title: frontmatter.title,
  summary: frontmatter.summary,
  date: frontmatter.date,
  tags: parseTags(frontmatter.tags),
  draft: frontmatter.draft === "true"
})

export const isHome = (page: Page): boolean => page.slug === HomeSlug

// A page has its own URL unless it is a draft or the home file.
export const isRoutable = (page: Page): boolean => !page.draft && !isHome(page)

// Dated pages first, newest first. Undated pages follow. Within one date, and among undated pages,
// titles compare by UTF-16 code units after ASCII capitals are lower-cased; equal titles then compare
// by their raw text, and by slug. No locale or ICU version takes part, so every runtime lists the
// same pages in the same order, and no two distinct pages compare equal. Returns a new array.
// Three-way comparison in UTF-16 code-unit order: -1, 0 or 1.
const compareText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0)

const foldAsciiCapitals = (text: string): string => text.replace(/[A-Z]+/g, (run) => run.toLowerCase())

const byTitleThenSlug = (a: Page, b: Page): number =>
  compareText(foldAsciiCapitals(a.title), foldAsciiCapitals(b.title)) ||
  compareText(a.title, b.title) ||
  compareText(a.slug, b.slug)

// Dates are YYYY-MM-DD, so their string order is date order: a later date sorts first.
const byDateThenTitle = (a: Page, b: Page): number => {
  if (a.date === b.date) return byTitleThenSlug(a, b)
  if (a.date === undefined) return 1
  if (b.date === undefined) return -1
  return compareText(b.date, a.date)
}

export const newestFirst = (pages: ReadonlyArray<Page>): ReadonlyArray<Page> => [...pages].sort(byDateThenTitle)

// What the home page lists: routable pages, newest first.
export const listedPages = (pages: ReadonlyArray<Page>): ReadonlyArray<Page> =>
  newestFirst(pages.filter(isRoutable))

export const findRoutablePage = (pages: ReadonlyArray<Page>, slug: string): Page | undefined =>
  pages.find((page) => page.slug === slug && isRoutable(page))

// Slugs that name a route of the site, so no content file may take one. The findings overview is
// /findings, and the Project room is /project. A content file with a reserved name fails the build
// (src/content/Content.ts).
export const ReservedSlugs: ReadonlyArray<string> = ["findings", "project"]

export const isReservedSlug = (slug: string): boolean => ReservedSlugs.includes(slug)
