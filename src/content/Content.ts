import { Option, Schema } from "effect"
import { Markdown } from "effect/ui/html"
import { type Page, PageFrontmatter, pageFromFrontmatter, slugFromFileName, isHome, isReservedSlug, isRoutable, listedPages } from "#domain/Page"

// Every Markdown file in content/, compiled by the markdown plugin in vite.config.ts. The plugin
// checks each frontmatter block against PageFrontmatter, so a module here is already valid. Eager,
// so the server and the browser render from the same documents.
const modules = import.meta.glob("/content/*.md", { eager: true })

export interface Entry {
  readonly page: Page
  readonly document: Markdown.Document
}

const ContentModule = Schema.Struct({ default: Schema.Unknown, frontmatter: Schema.Unknown })

// One module's entry, or the build's refusal: a file whose name or frontmatter breaks a rule fails here. Pure,
// so the tests drive it with a fixture module instead of writing into content/.
export const toEntry = (path: string, mod: unknown): Entry => {
  const slug = slugFromFileName(path)
  if (Option.isNone(slug)) {
    throw new Error(`content file ${path} must be named in lower case with hyphens, ending in .md`)
  }
  if (isReservedSlug(slug.value)) {
    throw new Error(`content file ${path} uses the reserved slug "${slug.value}": that name is a route of the site`)
  }
  const { default: document, frontmatter } = Schema.decodeUnknownSync(ContentModule)(mod)
  const fields = Schema.decodeUnknownSync(PageFrontmatter)(frontmatter)
  return { page: pageFromFrontmatter(slug.value, fields), document: Markdown.decodeDocument(document) }
}

export const entries: ReadonlyArray<Entry> = Object.entries(modules).map(([path, mod]) => toEntry(path, mod))

export const pages: ReadonlyArray<Page> = entries.map((entry) => entry.page)

// The home page is index.md. Without it the site has no home, so fail at load.
export const home: Entry = (() => {
  const entry = entries.find((candidate) => isHome(candidate.page))
  if (entry === undefined) throw new Error("content/index.md is required: it is the home page")
  return entry
})()

// The pages listed on the home page, newest first.
export const listed: ReadonlyArray<Page> = listedPages(pages)

// The entry for a slug that has its own URL: not a draft, and not the home file.
export const findEntry = (slug: string): Entry | undefined =>
  entries.find((entry) => entry.page.slug === slug && isRoutable(entry.page))
