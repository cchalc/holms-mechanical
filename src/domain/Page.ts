import { Option, Schema } from "effect"

// The Markdown file that is the home page. It is not listed and has no page of its own: the home
// route renders its body above the listing of every other page.
export const HomeSlug = "index"

// Flat `key: value` frontmatter. The Markdown plugin checks the block against this struct and hands
// over strings only, so `draft` is the literal "true" or "false" and `tags` a comma-separated list.
// A field the struct does not know fails the build.
export const PageFrontmatter = Schema.Struct({
  title: Schema.String,
  summary: Schema.String,
  // YYYY-MM-DD, so string order is date order.
  date: Schema.optionalKey(Schema.String.check(Schema.isPattern(/^\d{4}-\d{2}-\d{2}$/))),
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

export const parseTags = (raw: string | undefined): ReadonlyArray<string> =>
  raw === undefined
    ? []
    : raw.split(",").map((tag) => tag.trim()).filter((tag) => tag.length > 0)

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

// Dated pages first, newest first. Undated pages follow, by title. Returns a new array.
export const newestFirst = (pages: ReadonlyArray<Page>): ReadonlyArray<Page> =>
  [...pages].sort((a, b) => {
    if (a.date !== b.date) {
      if (a.date === undefined) return 1
      if (b.date === undefined) return -1
      return a.date < b.date ? 1 : -1
    }
    return a.title.localeCompare(b.title)
  })

// What the home page lists: routable pages, newest first.
export const listedPages = (pages: ReadonlyArray<Page>): ReadonlyArray<Page> =>
  newestFirst(pages.filter(isRoutable))

export const findRoutablePage = (pages: ReadonlyArray<Page>, slug: string): Page | undefined =>
  pages.find((page) => page.slug === slug && isRoutable(page))
