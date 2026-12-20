// This oracle owns the promise that a URL answers with the page it names: the status, the redirect, the
// document head, and the page's own content. It is checked on the responses of the site's server entry
// (`src/entry.server.ts`), built into a web handler the way the Vite plugin builds it, and the expected
// response is computed from the files in `content/` the simple way. A request is a target: a leading
// slash or two, segments drawn from the real slugs and from the spellings that matter (upper case,
// percent-encoded, malformed, `index`), an optional trailing slash, and a query.
// It owns `src/routes.ts`, `src/entry.server.ts`, `src/App.ts`, `src/pages/*`, `src/components/Layout.ts`,
// `Content.findEntry`, `scripts/request-target.mjs`, and the routable and reserved-slug predicates in
// `src/domain/Page.ts`.
//
// The rules come from the owner's decisions of 2026-12-19 (recorded below), from the owner's decisions of
// 2026-12-20 (recorded after them), from the comments in the
// owned files, from `AGENTS.md`, and from the existing tests that name the same promises. A canonical
// path is `/<slug>`, and `/` for the home page. Every rendered content page and the home page carries
// exactly one `<link rel="canonical">` to its canonical path. A spelling that reaches a page but is not
// canonical either gets a 301 to the canonical path, or renders the page with that canonical link. Slugs
// are case-sensitive, so `/EXAMPLE` is not found. `index` is not a page: the home page lives at `/`. A
// draft has no URL. Every other path renders the not-found page with status 404, its title, and one h1.
// Every page's document has the title `<title> · Project notes`, the language `en`, and an inline icon,
// so no request goes to `/favicon.ico`. Its header nav links the home page and each listed page. A page
// shows its title, then its summary, and its meta description is that summary. Its body renders the
// Markdown headings and the opening words of its first paragraph. The home page lists each listed page
// under a `Pages` heading, with its title and summary. Each listed link answers 200 with the page's title.
//
// The driver makes at most two requests per history: the target, and the redirect location when the
// first answer is a redirect. A production error is an observation, so the checks reject it. The model
// reads the content files on disk and knows nothing about the router, so a wrong route, status, or head
// cannot be copied from production.
//
// Decisions made under delegation from Christopher Chalcraft (cchalc), 2026-12-19:
// - Decided under delegation from Christopher Chalcraft (cchalc), 2026-12-19: one canonical URL per
//   page, `/<slug>`; the home page's is `/`.
// - Decided under delegation from Christopher Chalcraft (cchalc), 2026-12-19: a non-canonical spelling
//   that reaches a page may be answered with a 301 to the canonical path or with the page and its
//   canonical link.
// - Decided under delegation from Christopher Chalcraft (cchalc), 2026-12-19: slugs are case-sensitive;
//   `index` and drafts are not found.
// - Decided under delegation from Christopher Chalcraft (cchalc), 2026-12-19: a path that reaches no
//   routable page answers the not-found page with 404, either at once or after one 301 to its
//   normalized path (the law allows at most one 301). The normalized path is the router's own form: each
//   segment decoded and encoded again, as `routes.print` writes it.
// - Decided under delegation from Christopher Chalcraft (cchalc), 2026-12-19: a not-found page owes no
//   canonical link, summary, or body.
// - Decided under delegation from Christopher Chalcraft (cchalc), 2026-12-19: a percent escape that does
//   not decode is a path that reaches no page, and it must render the not-found page. The host escapes
//   the stray `%` before routing (`scripts/request-target.mjs`), which the driver applies too.
// - Decided under delegation from Christopher Chalcraft (cchalc), 2026-12-19: a page's summary is its
//   frontmatter `summary`; the summary paragraph and the meta description both show it.
//
// Decided by Christopher Chalcraft (cchalc), 2026-12-20:
// - Decided by Christopher Chalcraft (cchalc), 2026-12-20: `/findings`, `/findings/why-tilbury`,
//   `/findings/prospects`, `/findings/prospects/<id>` and `/findings/method` render findings pages with
//   status 200 and exactly one canonical link each. An unknown prospect id renders the not-found page with
//   404. This oracle checks `/findings`, `/findings/method` and `/findings/why-tilbury` now (routes/findings-route).
//   `/findings/prospects` and `/findings/prospects/<id>` are checked by routes/prospects-route and routes/prospect-route.
// - Decided by Christopher Chalcraft (cchalc), 2026-12-20: "findings" is a reserved slug: no content file
//   may use it.
// - Decided by Christopher Chalcraft (cchalc), 2026-12-20: the site header nav gains exactly one link, to
//   `/findings`.
// - Decided by Christopher Chalcraft (cchalc), 2026-12-20, the approved law for the Project room: "For every
//   path in the client-app route table, the server returns 200, the page has exactly one canonical link and one
//   h1, and the nav links to it. Its name is a reserved slug, and unknown paths under it return 404." The route
//   table is `/project`, `/project/timeline`, `/project/workstreams`, `/project/decisions` and `/project/choose`.
//   The room's own law is test/oracles/project.oracle.test.ts. Here the room is part of this model for clause
//   (c): the room's paths answer 200 with one canonical link and one h1 (the title and the copy are not pinned),
//   and `project` is reserved (routes/reserved-slug). The `room` final kind, the `room` state and the room's
//   words in the alphabet exist to reach that clause.
// - Decided by Christopher Chalcraft (cchalc), 2026-12-20: under a deploy base path, every canonical, nav
//   and asset link carries that prefix. `BASE_PATH` names the base path (the GitHub Pages build sets it to
//   `/holms-mechanical/`). With it set, the whole check runs under that prefix: the requests, the model's
//   links and redirects, and the law `routes/base-path`, which is calibrated only under a base path, since
//   at the root every local URL begins with the empty prefix. `just test` runs this file both ways.
//
// Limits: no content file is a draft, so the draft law is checked on the pure predicates
// (`isRoutable`, `findRoutablePage`), not over HTTP. Dot segments are never generated: the URL parser
// removes them before a request is sent. The production host (`scripts/serve.mjs`) is not started: the
// driver applies the same `safeTarget` function the host applies, and the host's wiring is checked by
// hand. The Vite dev server is not driven. Not covered here: the not-found page's copy and home link (a
// design question for the owner); the empty listing, which this content cannot reach; and `key`s, which
// change no server HTML (hydration, a browser concern). Open gaps, not closed by these limits: client-side
// navigation and component metadata in `src/App.ts`. No law here judges them, and test/ui Story and
// Bombadil do not close them. The owner decides between a client-side law and recorded open gaps (#81).

import { existsSync, readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { afterAll, inject } from "vitest"
import fc from "fast-check"
import { HttpRouter } from "effect/http"
import {
  type ConstructedHistory,
  differs,
  type Observation,
  oracleProperty,
  pass,
  type Verdict
} from "@tanstack/oracles"
import { findRoutablePage, isReservedSlug, isRoutable, type Page } from "#domain/Page"
import { safeTarget } from "../../scripts/request-target.mjs"

// The server entry is loaded inside the driver, not at import: a mutant that breaks its module then
// fails a test, instead of failing the whole file to load.
type WebHandler = (request: Request) => Promise<Response>
let served: Promise<{ readonly handler: WebHandler; readonly dispose: () => Promise<void> }> | undefined
const webHandler = () => {
  served ??= import("#entry.server").then(({ serverLayer }) =>
    HttpRouter.toWebHandler(serverLayer(`${BASE}/`), { disableLogger: true })
  )
  return served
}
afterAll(async () => {
  if (served !== undefined) await served.then((web) => web.dispose(), () => undefined)
})

// The site title in src/components/Layout.ts (`siteTitle`), which every page title is wrapped with.
const SITE = "Project notes"
const pageTitle = (title: string): string => `${title} · ${SITE}`
const NOT_FOUND_TITLE = pageTitle("Page not found")

// The base path the site is served under, which vite.config.ts provides from BASE_PATH: "" at the root, or
// "/name" with no trailing slash. A target is still written relative to it; `link` adds it.
const BASE = inject("basePath")
// A site path with the base path in front, as a page prints it: `link("/findings")` is `/findings` at the root.
const link = (path: string): string => `${BASE}${path}`

// ---------------------------------------------------------------------------------------------------
// The content list, read from disk the simple way: the file name is the slug, `draft: true` is a draft,
// `index` is the home page, and the summary and headings come from the frontmatter and the body.
// ---------------------------------------------------------------------------------------------------

interface ContentFile {
  readonly slug: string
  readonly title: string
  readonly summary: string
  readonly draft: boolean
  readonly headings: number
  readonly opening: string
}

// Heading lines outside fenced code: each one renders as a heading element.
const headingLines = (body: string): number => {
  let fenced = false
  let count = 0
  for (const line of body.split("\n")) {
    if (line.startsWith("```")) fenced = !fenced
    else if (!fenced && /^#{1,6}\s/.test(line)) count++
  }
  return count
}

// The first paragraph line's opening words, with its inline Markdown removed: the text the page shows.
const openingWords = (body: string): string => {
  let fenced = false
  for (const raw of body.split("\n")) {
    const line = raw.trim()
    if (line.startsWith("```")) {
      fenced = !fenced
      continue
    }
    if (fenced || line === "" || /^(#{1,6}\s|[-*+]\s|\d+\.\s|>|\|)/.test(line)) continue
    return line.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/[*_`\\]/g, "").slice(0, 20)
  }
  return ""
}

const contentDir = join(fileURLToPath(new URL("../..", import.meta.url)), "content")
const files: ReadonlyArray<ContentFile> = readdirSync(contentDir)
  .filter((name) => name.endsWith(".md"))
  .sort()
  .map((name) => {
    const [, frontmatter = "", ...rest] = readFileSync(join(contentDir, name), "utf8").split(/^---$/m)
    const field = (key: string): string => {
      const raw = new RegExp(`^${key}:\\s*(.*)$`, "m").exec(frontmatter)?.[1]?.trim() ?? ""
      return raw.replace(/^"(.*)"$/, "$1")
    }
    const body = rest.join("---")
    return {
      slug: name.slice(0, -".md".length),
      title: field("title"),
      summary: field("summary"),
      draft: /^draft:\s*true\s*$/m.test(frontmatter),
      headings: headingLines(body),
      opening: openingWords(body)
    }
  })

const HOME = files.find((file) => file.slug === "index")
if (HOME === undefined) throw new Error("content/index.md is required for the routes oracle")
const ROUTABLE: ReadonlyArray<ContentFile> = files.filter((file) => file.slug !== "index" && !file.draft)
if (ROUTABLE.length === 0) throw new Error("the routes oracle needs at least one routable page")

const routableBySlug = (slug: string | undefined): ContentFile | undefined =>
  slug === undefined ? undefined : ROUTABLE.find((file) => file.slug === slug)

// The prospects the research names, read from research/fleet-universe/prospects.json the simple way: every
// record, a prospect flagged as a likely existing account included, so an id with a record is known and an id
// without one is unknown. The file is required: a missing file fails the load, as an empty content tree does,
// so the prospect laws cannot pass on nothing.
interface KnownProspect {
  readonly id: string
  readonly name: string
}
const prospectsFile = join(fileURLToPath(new URL("../..", import.meta.url)), "research", "fleet-universe", "prospects.json")
if (!existsSync(prospectsFile)) throw new Error("the routes oracle needs research/fleet-universe/prospects.json")
const KNOWN: ReadonlyArray<KnownProspect> = (
  JSON.parse(readFileSync(prospectsFile, "utf8")) as ReadonlyArray<{ readonly prospect_id: string; readonly name: string }>
).map((prospect) => ({ id: prospect.prospect_id, name: prospect.name }))
const knownById = (id: string | undefined): KnownProspect | undefined =>
  id === undefined ? undefined : KNOWN.find((prospect) => prospect.id === id)

// The percent-encoding of a slug's first character, such as `%65xample`: a valid spelling of the page.
const percentFirst = (slug: string): string =>
  `%${slug.charCodeAt(0).toString(16).toUpperCase()}${slug.slice(1)}`

// ---------------------------------------------------------------------------------------------------
// Targets: what a client sends. The history is a record of primitives, so the arbitrary takes its
// histories back. Each segment is a raw path segment, not decoded.
// ---------------------------------------------------------------------------------------------------

interface Target {
  readonly lead: "/" | "//"
  readonly segments: ReadonlyArray<string>
  readonly trailing: boolean
  readonly query: "" | "?x=1" | "?x=%zz"
}

const at = (segments: ReadonlyArray<string>, extra: Partial<Target> = {}): Target => ({
  lead: "/",
  segments,
  trailing: false,
  query: "",
  ...extra
})

const targetText = (target: Target): string =>
  `${target.lead}${target.segments.join("/")}${target.trailing ? "/" : ""}${target.query}`

const ALPHABET: ReadonlyArray<string> = [
  ...new Set([
    ...files.flatMap((file) => [file.slug, file.slug.toUpperCase()]),
    ...ROUTABLE.map((file) => percentFirst(file.slug)),
    "findings",
    "FINDINGS",
    "prospects",
    "PROSPECTS",
    "method",
    "METHOD",
    "why-tilbury",
    "WHY-TILBURY",
    "project",
    "timeline",
    "choose",
    "workstreams",
    "decisions",
    "PROJECT",
    "nope",
    "",
    "%zz",
    "%E0%A4%A",
    "%25",
    "%2F",
    "%2561"
  ])
]

const targetArbitrary: fc.Arbitrary<Target> = fc.record({
  lead: fc.constantFrom<"/" | "//">("/", "//"),
  segments: fc.array(fc.constantFrom(...ALPHABET), { maxLength: 2 }),
  trailing: fc.boolean(),
  query: fc.constantFrom<Target["query"]>("", "?x=1", "?x=%zz")
})

// ---------------------------------------------------------------------------------------------------
// The model: the expected response, computed from the content list and the URL rules.
// ---------------------------------------------------------------------------------------------------

interface Listing {
  readonly headings: ReadonlyArray<string>
  readonly items: ReadonlyArray<ListingItem>
}
interface ListingItem {
  readonly href: string
  readonly title: string
  readonly summary: string
}
interface Icon {
  readonly type: string | null
  readonly inlineSvg: boolean
}
// A `null` in a field means that the document owes nothing there (a not-found page owes no canonical).
interface Doc {
  // Null where the law does not judge the value (the method page's title and h1).
  readonly title: string | null
  readonly h1: ReadonlyArray<string> | null
  readonly canonical: ReadonlyArray<string> | null
  readonly summary: string | null
  readonly description: ReadonlyArray<string> | null
  readonly headings: number | null
  readonly opening: string | null
  readonly lang: string
  readonly icon: Icon
  readonly nav: ReadonlyArray<string>
  readonly listing: Listing | null
}
interface Final {
  readonly kind: "home" | "page" | "findings" | "prospects" | "prospect" | "method" | "why-tilbury" | "room" | "not-found"
  readonly status: number
  readonly doc: Doc
}
interface Expected {
  readonly status: number
  readonly location: string | null
  readonly final: Final
}

const byHref = (a: { readonly href: string }, b: { readonly href: string }): number => (a.href < b.href ? -1 : 1)

const ICON: Icon = { type: "image/svg+xml", inlineSvg: true }
// The findings overview is a reserved route that links from the header nav (decided 2026-12-20).
const FINDINGS_TITLE = pageTitle("Findings")
const FINDINGS_H1 = "Findings"
const NAV: ReadonlyArray<string> = [link("/"), link("/findings"), link("/project"), ...ROUTABLE.map((file) => link(`/${file.slug}`))].sort()
const LISTING: Listing = {
  headings: ["Pages"],
  items: ROUTABLE.map((file) => ({ href: link(`/${file.slug}`), title: file.title, summary: file.summary })).sort(byHref)
}

// A segment is a percent-encoded string; a malformed escape decodes to nothing.
const decodeSegment = (raw: string): string | undefined => {
  try {
    return decodeURIComponent(raw)
  } catch {
    return undefined
  }
}

// The Project room: `/project` and its four sections. Each answers 200 with one canonical link to its own path.
// The room's title and h1 copy are not pinned here (the approved law says "one h1"): the room's check judges
// the h1 count, and the room's title is not judged. Written out by hand (test/oracles/project.oracle.test.ts).
const ROOM: ReadonlyArray<string> = ["/project", "/project/timeline", "/project/workstreams", "/project/decisions", "/project/choose"]

const finalFor = (parts: ReadonlyArray<string>): Final => {
  if (parts.length === 0) {
    return {
      kind: "home",
      status: 200,
      doc: {
        title: pageTitle(HOME.title),
        h1: [HOME.title],
        canonical: [link("/")],
        summary: HOME.summary,
        description: [HOME.summary],
        headings: HOME.headings,
        opening: HOME.opening,
        lang: "en",
        icon: ICON,
        nav: NAV,
        listing: LISTING
      }
    }
  }
  const decoded = parts.map(decodeSegment)
  const room = decoded.every((part) => part !== undefined)
    ? ROOM.find((path) => path === `/${decoded.join("/")}`)
    : undefined
  if (room !== undefined) {
    return {
      kind: "room",
      status: 200,
      doc: {
        // Not pinned: the room's copy is not part of the approved law, so `checkRoutableDocument` judges the
        // room's status and h1 count only.
        title: "",
        h1: [],
        canonical: [link(room)],
        summary: null,
        description: null,
        headings: null,
        opening: null,
        lang: "en",
        icon: ICON,
        nav: NAV,
        listing: null
      }
    }
  }
  if (parts.length === 1 && decodeSegment(parts[0] ?? "") === "findings") {
    return {
      kind: "findings",
      status: 200,
      doc: {
        title: FINDINGS_TITLE,
        h1: [FINDINGS_H1],
        canonical: [link("/findings")],
        summary: null,
        description: null,
        headings: null,
        opening: null,
        lang: "en",
        icon: ICON,
        nav: NAV,
        listing: null
      }
    }
  }
  if (parts.length === 2 && decodeSegment(parts[0] ?? "") === "findings" && decodeSegment(parts[1] ?? "") === "method") {
    return {
      kind: "method",
      status: 200,
      doc: {
        title: null,
        h1: null,
        canonical: [link("/findings/method")],
        summary: null,
        description: null,
        headings: null,
        opening: null,
        lang: "en",
        icon: ICON,
        nav: NAV,
        listing: null
      }
    }
  }
  if (parts.length === 2 && decodeSegment(parts[0] ?? "") === "findings" && decodeSegment(parts[1] ?? "") === "why-tilbury") {
    return {
      kind: "why-tilbury",
      status: 200,
      doc: {
        title: null,
        h1: null,
        canonical: [link("/findings/why-tilbury")],
        summary: null,
        description: null,
        headings: null,
        opening: null,
        lang: "en",
        icon: ICON,
        nav: NAV,
        listing: null
      }
    }
  }
  // The ranked prospects list, and one prospect's drawer on the same list. An id with no record is not a page,
  // so it falls through to the not-found answer below.
  if (parts.length === 2 && decodeSegment(parts[0] ?? "") === "findings" && decodeSegment(parts[1] ?? "") === "prospects") {
    return {
      kind: "prospects",
      status: 200,
      doc: {
        title: pageTitle("Fleet prospects"),
        h1: ["Fleet prospects"],
        canonical: [link("/findings/prospects")],
        summary: null,
        description: null,
        headings: null,
        opening: null,
        lang: "en",
        icon: ICON,
        nav: NAV,
        listing: null
      }
    }
  }
  if (parts.length === 3 && decodeSegment(parts[0] ?? "") === "findings" && decodeSegment(parts[1] ?? "") === "prospects") {
    const prospect = knownById(decodeSegment(parts[2] ?? ""))
    if (prospect !== undefined) {
      return {
        kind: "prospect",
        status: 200,
        doc: {
          title: pageTitle(`${prospect.name} · Fleet prospects`),
          h1: ["Fleet prospects"],
          canonical: [link(`/findings/prospects/${prospect.id}`)],
          summary: null,
          description: null,
          headings: null,
          opening: null,
          lang: "en",
          icon: ICON,
          nav: NAV,
          listing: null
        }
      }
    }
  }
  if (parts.length === 1) {
    const page = routableBySlug(decodeSegment(parts[0] ?? ""))
    if (page !== undefined) {
      return {
        kind: "page",
        status: 200,
        doc: {
          title: pageTitle(page.title),
          h1: [page.title],
          canonical: [link(`/${page.slug}`)],
          summary: page.summary,
          description: [page.summary],
          headings: page.headings,
          opening: page.opening,
          lang: "en",
          icon: ICON,
          nav: NAV,
          listing: null
        }
      }
    }
  }
  return {
    kind: "not-found",
    status: 404,
    doc: {
      title: NOT_FOUND_TITLE,
      h1: ["Page not found"],
      canonical: null,
      summary: null,
      description: null,
      headings: null,
      opening: null,
      lang: "en",
      icon: ICON,
      nav: NAV,
      listing: null
    }
  }
}

// The server 301s a path whose slashes repeat or trail to its normalized path: each segment decoded and
// encoded again, as the router prints a route (`routes.print`, see layerHttp in effect/ui/html). A pure
// escape difference is not a redirect; the page answers at the path the client sent. The target is the
// one the router sees: the host escapes a stray `%` first (see request-target.mjs).
const normalizedSegment = (segment: string): string => encodeURIComponent(decodeSegment(segment) ?? segment)
const expectedFor = (target: string): Expected => {
  const path = safeTarget(target).split("?")[0] ?? ""
  const parts = path.split("/").filter((part) => part !== "")
  const slashes = parts.length === 0 ? "/" : `/${parts.join("/")}`
  const location = path === slashes
    ? null
    : link(parts.length === 0 ? "/" : `/${parts.map(normalizedSegment).join("/")}`)
  const final = finalFor(parts)
  return { status: location === null ? final.status : 301, location, final }
}

// The states a target enters, from the target alone (the framework's reach).
const STATES = [
  "home",
  "page",
  "findings",
  "prospects",
  "method",
  "why-tilbury",
  "room",
  "redirect",
  "query",
  "percent-encoded",
  "upper-case",
  "index",
  "malformed",
  "not-found"
] as const

const statesOf = (target: string): ReadonlyArray<string> => {
  const expected = expectedFor(target)
  const path = target.split("?")[0] ?? ""
  const parts = path.split("/").filter((part) => part !== "")
  const states: Array<string> = [expected.final.kind]
  if (expected.location !== null) states.push("redirect")
  if (target.includes("?")) states.push("query")
  if (parts.length === 1) {
    const raw = parts[0] ?? ""
    const decoded = decodeSegment(raw)
    if (decoded === undefined) states.push("malformed")
    else {
      if (raw.includes("%")) states.push("percent-encoded")
      if (decoded !== decoded.toLowerCase()) states.push("upper-case")
      if (decoded === "index") states.push("index")
    }
  }
  return states
}

// ---------------------------------------------------------------------------------------------------
// The driver: one request, and the redirect location when the answer is a redirect. It observes only
// what the response shows: the error, if any, the status, the location, and the final document.
// ---------------------------------------------------------------------------------------------------

interface ObservedDoc {
  readonly title: string | null
  readonly h1: ReadonlyArray<string>
  readonly canonical: ReadonlyArray<string>
  readonly lang: string | null
  readonly icon: Icon | null
  readonly summary: string | null
  readonly description: ReadonlyArray<string>
  readonly headings: number
  readonly text: string
  readonly nav: ReadonlyArray<string>
  readonly titleHref: string | null
  // Every URL a tag outside the article and the scripts names in its `href` or `src`, as written: the head's canonical
  // link and icon, and the header's site title and nav. The article (the body and the home listing) is not in it, and
  // neither are the scripts: the dev document's scripts are not production URLs, and the built ones are checked on dist.
  readonly urls: ReadonlyArray<string>
  readonly listing: Listing | null
}
interface FinalObservation {
  readonly status: number
  readonly doc: ObservedDoc | null
}

const named: Readonly<Record<string, string>> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" }
const decodeEntities = (text: string): string =>
  text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, ref: string) => {
    if (/^#x/i.test(ref)) return String.fromCodePoint(parseInt(ref.slice(2), 16))
    if (ref.startsWith("#")) return String.fromCodePoint(Number(ref.slice(1)))
    return named[ref.toLowerCase()] ?? match
  })

const tagsOf = (html: string, name: string): ReadonlyArray<string> =>
  [...html.matchAll(new RegExp(`<${name}\\b[^>]*>`, "g"))].map((match) => match[0])
const attrOf = (tag: string, name: string): string | undefined => {
  const raw = new RegExp(`\\b${name}="([^"]*)"`).exec(tag)?.[1]
  return raw === undefined ? undefined : decodeEntities(raw)
}
const textOf = (html: string): string => decodeEntities(html.replace(/<[^>]+>/g, "").trim())
const inlineSvg = (href: string | undefined): boolean => {
  const prefix = "data:image/svg+xml,"
  if (href === undefined || !href.startsWith(prefix)) return false
  try {
    return decodeURIComponent(href.slice(prefix.length)).startsWith("<svg")
  } catch {
    return false
  }
}

// What the response's document shows. The article is the page; the listing section is the home page's.
const documentOf = (html: string): ObservedDoc => {
  const article = /<article\b[^>]*>([\s\S]*?)<\/article>/.exec(html)?.[1] ?? ""
  const listingBlock = /<section\b[^>]*class="listing"[^>]*>([\s\S]*?)<\/section>/.exec(article)?.[1]
  const body = article.replace(/<section\b[^>]*class="listing"[^>]*>[\s\S]*?<\/section>/, "")
  const bodyText = textOf(body)
  const rawTitle = /<title\b[^>]*>([\s\S]*?)<\/title>/.exec(html)?.[1]
  const iconTag = tagsOf(html, "link").find((tag) => /\brel="icon"/.test(tag))
  const summary = /<p\b[^>]*class="summary"[^>]*>([\s\S]*?)<\/p>/.exec(article)?.[1]
  return {
    title: rawTitle === undefined ? null : decodeEntities(rawTitle.trim()),
    h1: [...html.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/g)].map((match) => textOf(match[1] ?? "")),
    canonical: tagsOf(html, "link")
      .filter((tag) => /\brel="canonical"/.test(tag))
      .map((tag) => attrOf(tag, "href") ?? ""),
    lang: /<html\b[^>]*\blang="([^"]*)"/.exec(html)?.[1] ?? null,
    icon: iconTag === undefined ? null : { type: attrOf(iconTag, "type") ?? null, inlineSvg: inlineSvg(attrOf(iconTag, "href")) },
    summary: summary === undefined ? null : textOf(summary),
    description: tagsOf(html, "meta")
      .filter((tag) => /\bname="description"/.test(tag))
      .map((tag) => attrOf(tag, "content") ?? ""),
    headings: (body.match(/<h[2-6]\b/g) ?? []).length,
    text: bodyText,
    titleHref: attrOf(/<a\b[^>]*\bclass="site-title"[^>]*>/.exec(html)?.[0] ?? "", "href") ?? null,
    urls: [...html
      .replace(/<article\b[\s\S]*?<\/article>/g, "")
      .replace(/<script\b[\s\S]*?<\/script>/gi, "")
      .matchAll(/<[a-z][^>]*>/gi)].flatMap((match) =>
      ["href", "src"].flatMap((name) => attrOf(match[0], name) ?? [])
    ),
    nav: [...(/<nav\b[^>]*>([\s\S]*?)<\/nav>/.exec(html)?.[1] ?? "").matchAll(/<a\b[^>]*>/g)]
      .map((match) => attrOf(match[0], "href") ?? "")
      .sort(),
    listing: listingBlock === undefined ? null : {
      headings: [...listingBlock.matchAll(/<h2\b[^>]*>([\s\S]*?)<\/h2>/g)].map((match) => textOf(match[1] ?? "")),
      items: [...listingBlock.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/g)].map((match) => {
        const item = match[1] ?? ""
        const anchor = /<a\b[^>]*>/.exec(item)?.[0] ?? ""
        const itemSummary = /<p\b[^>]*class="summary"[^>]*>([\s\S]*?)<\/p>/.exec(item)?.[1] ?? ""
        return {
          href: attrOf(anchor, "href") ?? "",
          title: textOf(/<a\b[^>]*>([\s\S]*?)<\/a>/.exec(item)?.[1] ?? ""),
          summary: textOf(itemSummary)
        }
      }).sort(byHref)
    }
  }
}

// One request for a full path, with the base path in it (a redirect location already has it).
const requestOnce = async (path: string): Promise<Response> => {
  const { handler } = await webHandler()
  // The host (scripts/serve.mjs) makes each target safe before the router reads it, so the driver does too.
  return handler(new Request(`http://localhost${safeTarget(path)}`, { redirect: "manual" }))
}

const respond = async (target: string): Promise<{ status: number; location: string | null; final: FinalObservation }> => {
  const first = await requestOnce(link(target))
  const firstBody = await first.text()
  const location = first.headers.get("location")
  const locationPath = location === null ? null : new URL(location, "http://localhost").pathname
  if (locationPath === null) {
    return { status: first.status, location: null, final: { status: first.status, doc: documentOf(firstBody) } }
  }
  const second = await requestOnce(locationPath)
  return { status: first.status, location: locationPath, final: { status: second.status, doc: documentOf(await second.text()) } }
}

const errorText = (error: unknown): string => (error instanceof Error ? error.message : String(error))

const observeResponse = async (target: string, observe: (checkpoint: string, value: unknown) => void) => {
  try {
    const response = await respond(target)
    observe("error", null)
    observe("status", response.status)
    observe("location", response.location)
    observe("final", response.final)
  } catch (error) {
    observe("error", errorText(error))
  }
}

// ---------------------------------------------------------------------------------------------------
// The check: compares each observation with the model. A production error fails every law first.
// ---------------------------------------------------------------------------------------------------

const observed = (trace: ReadonlyArray<Observation>, checkpoint: string): unknown =>
  trace.find((observation) => observation.checkpoint === checkpoint)?.value
const finalOf = (trace: ReadonlyArray<Observation>): FinalObservation | undefined =>
  observed(trace, "final") as FinalObservation | undefined
const docOf = (trace: ReadonlyArray<Observation>): ObservedDoc | null => finalOf(trace)?.doc ?? null
const noError = (law: string, trace: ReadonlyArray<Observation>): Verdict | undefined =>
  differs("error", law, observed(trace, "error") ?? null, null)

const corruptFinal = (
  trace: ReadonlyArray<Observation>,
  change: (final: FinalObservation) => FinalObservation
): ReadonlyArray<Observation> =>
  trace.map((observation) =>
    observation.checkpoint === "final"
      ? { checkpoint: "final", value: change(observation.value as FinalObservation) }
      : observation
  )

// The same final observation with its document changed; a not-found document is left as it is.
const withDoc = (
  final: FinalObservation,
  change: (doc: ObservedDoc) => ObservedDoc
): FinalObservation => ({ ...final, doc: final.doc === null ? null : change(final.doc) })

const corruptCheckpoint = (
  trace: ReadonlyArray<Observation>,
  checkpoint: string,
  value: unknown
): ReadonlyArray<Observation> =>
  trace.map((observation) => (observation.checkpoint === checkpoint ? { checkpoint, value } : observation))

const LAW_CANONICAL_LINK = "canonical-link"
const LAW_CANONICAL_SPELLING = "canonical-spelling"
const LAW_NOT_FOUND = "not-found"
const LAW_ROUTABLE_DOCUMENT = "routable-document"
const LAW_HEAD = "document-head"
const LAW_SUMMARY = "page-summary"
const LAW_BODY = "body-rendered"
const LAW_NAV = "navigation"
const LAW_LISTING = "listing"
const LAW_LISTED_LINKS = "listed-links"
const LAW_CASE = "case-sensitive-slugs"
const LAW_INDEX = "index-is-not-a-page"
const LAW_DRAFT = "draft-has-no-url"
const LAW_SAFE_TARGET = "safe-target"
const LAW_FINDINGS = "findings-route"
const LAW_RESERVED = "reserved-slug"
const LAW_BASE_PATH = "base-path"

const WHY_TILBURY = "/findings/why-tilbury"
// The findings pages: a 200 at their own path with exactly one canonical link. The overview also has its title and
// h1. The method page's and the why-tilbury page's title and h1 are not judged (an owner question, and an approval
// that names none), so only their status and link are. The why-tilbury page's local links stay under the base path.
const titled = (kind: Final["kind"]): boolean => kind === "findings"
const checkFindingsRoute = (_target: string, trace: ReadonlyArray<Observation>, expected: Expected): Verdict => {
  const final = finalOf(trace)
  const canonical = final?.doc?.canonical ?? null
  const untitled = !titled(expected.final.kind)
  const outside = (docOf(trace)?.urls ?? []).filter((url) => isLocalUrl(url) && !underBasePath(url))
  return noError(LAW_FINDINGS, trace) ??
    differs("status", LAW_FINDINGS, observed(trace, "status"), 200) ??
    differs(
      "final",
      LAW_FINDINGS,
      untitled ? { canonical } : { title: final?.doc?.title ?? null, h1: final?.doc?.h1 ?? null, canonical },
      untitled
        ? { canonical: expected.final.doc.canonical }
        : { title: FINDINGS_TITLE, h1: [FINDINGS_H1], canonical: expected.final.doc.canonical }
    ) ??
    (expected.final.kind === "why-tilbury" ? differs("urls", LAW_FINDINGS, outside, []) : undefined) ??
    pass
}

// The canonical link of a routable page (a 200 at its own path).
const checkCanonicalLink = (_target: string, trace: ReadonlyArray<Observation>, expected: Expected): Verdict =>
  noError(LAW_CANONICAL_LINK, trace) ??
  differs("status", LAW_CANONICAL_LINK, observed(trace, "status"), 200) ??
  differs("final", LAW_CANONICAL_LINK, docOf(trace)?.canonical ?? null, expected.final.doc.canonical) ??
  pass

// A non-canonical spelling of a page gets a 301 to its canonical path, or the page with that link.
const checkCanonicalSpelling = (
  _target: string,
  trace: ReadonlyArray<Observation>,
  expected: Expected
): Verdict => {
  if (expected.final.kind === "not-found") return noError(LAW_CANONICAL_SPELLING, trace) ?? pass
  const canonical = expected.final.doc.canonical
  return noError(LAW_CANONICAL_SPELLING, trace) ??
    (observed(trace, "status") === 301
      ? differs("location", LAW_CANONICAL_SPELLING, observed(trace, "location"), canonical?.[0])
      : differs("status", LAW_CANONICAL_SPELLING, observed(trace, "status"), 200)) ??
    differs("final", LAW_CANONICAL_SPELLING, docOf(trace)?.canonical ?? null, canonical) ??
    pass
}

// Not found: the first answer is either the not-found page's 404 itself, or one 301 to the normalized
// path (the law allows at most one 301). The final answer is the not-found page with status 404.
const checkNotFound = (law: string) =>
(_target: string, trace: ReadonlyArray<Observation>, expected: Expected): Verdict => {
  if (expected.final.kind !== "not-found") return noError(law, trace) ?? pass
  const final = finalOf(trace)
  const first = observed(trace, "status")
  const firstAnswer = first === 301
    ? differs("location", law, observed(trace, "location"), expected.location) ?? differs("status", law, first, 301)
    : differs("status", law, first, 404) ?? differs("location", law, observed(trace, "location"), null)
  return noError(law, trace) ??
    firstAnswer ??
    differs(
      "final",
      law,
      { status: final?.status ?? null, title: final?.doc?.title ?? null, h1: final?.doc?.h1 ?? null },
      { status: 404, title: expected.final.doc.title, h1: expected.final.doc.h1 }
    ) ??
    pass
}

// A page or the home page: its status 200, title, and one h1. A room page: its status 200 and one h1; its
// title and copy are not judged (see ROOM).
const checkRoutableDocument = (_target: string, trace: ReadonlyArray<Observation>, expected: Expected): Verdict => {
  // The method page and the why-tilbury page are not routable pages: their status and link are judged by
  // routes/findings-route, and their titles and h1s are not judged at all.
  if (expected.final.kind === "not-found" || expected.final.kind === "method" || expected.final.kind === "why-tilbury") {
    return noError(LAW_ROUTABLE_DOCUMENT, trace) ?? pass
  }
  const final = finalOf(trace)
  if (expected.final.kind === "room") {
    return noError(LAW_ROUTABLE_DOCUMENT, trace) ??
      differs(
        "final",
        LAW_ROUTABLE_DOCUMENT,
        { status: final?.status ?? null, h1Count: final?.doc?.h1.length ?? null },
        { status: 200, h1Count: 1 }
      ) ??
      pass
  }
  return noError(LAW_ROUTABLE_DOCUMENT, trace) ??
    differs(
      "final",
      LAW_ROUTABLE_DOCUMENT,
      { status: final?.status ?? null, title: final?.doc?.title ?? null, h1: final?.doc?.h1 ?? null },
      { status: 200, title: expected.final.doc.title, h1: expected.final.doc.h1 }
    ) ??
    pass
}

// Every document, whatever its page: the language and the inline icon.
const checkHead = (_target: string, trace: ReadonlyArray<Observation>, expected: Expected): Verdict => {
  const doc = docOf(trace)
  return noError(LAW_HEAD, trace) ??
    differs("lang", LAW_HEAD, doc?.lang ?? null, expected.final.doc.lang) ??
    differs("icon", LAW_HEAD, doc?.icon ?? null, expected.final.doc.icon) ??
    pass
}

// The home page and the content pages are the Markdown pages: they have a frontmatter summary and a body.
// The findings overview and the not-found page are not, so these laws do not judge them.
const isMarkdownPage = (expected: Expected): boolean => expected.final.kind === "home" || expected.final.kind === "page"

// A page's summary paragraph and its meta description show the summary; a not-found page owes neither.
const checkSummary = (_target: string, trace: ReadonlyArray<Observation>, expected: Expected): Verdict => {
  if (!isMarkdownPage(expected)) return noError(LAW_SUMMARY, trace) ?? pass
  const doc = docOf(trace)
  return noError(LAW_SUMMARY, trace) ??
    differs("summary", LAW_SUMMARY, doc?.summary ?? null, expected.final.doc.summary) ??
    differs("description", LAW_SUMMARY, doc?.description ?? null, expected.final.doc.description) ??
    pass
}

// The Markdown body renders its headings and the opening words of its first paragraph.
const checkBody = (_target: string, trace: ReadonlyArray<Observation>, expected: Expected): Verdict => {
  if (!isMarkdownPage(expected)) return noError(LAW_BODY, trace) ?? pass
  const doc = docOf(trace)
  const opening = expected.final.doc.opening ?? ""
  return noError(LAW_BODY, trace) ??
    differs("headings", LAW_BODY, doc?.headings ?? null, expected.final.doc.headings) ??
    differs("opening", LAW_BODY, (doc?.text ?? "").includes(opening), true) ??
    pass
}

// The header nav links the home page and each listed page, once each.
const checkNav = (_target: string, trace: ReadonlyArray<Observation>, expected: Expected): Verdict =>
  noError(LAW_NAV, trace) ??
  differs("nav", LAW_NAV, docOf(trace)?.nav ?? null, expected.final.doc.nav) ??
  pass

// The listing on the home page: its heading, and each listed page's title link and summary.
const checkListing = (_target: string, trace: ReadonlyArray<Observation>, expected: Expected): Verdict => {
  if (expected.final.doc.listing === null) return noError(LAW_LISTING, trace) ?? pass
  return noError(LAW_LISTING, trace) ??
    differs("listing", LAW_LISTING, docOf(trace)?.listing ?? null, expected.final.doc.listing) ??
    pass
}

// The pure safe-target function: a target whose path decodes is unchanged; any other target gets a path
// that decodes, with its query string kept.
const decodesPath = (path: string): boolean => {
  try {
    decodeURI(path)
    return true
  } catch {
    return false
  }
}
const splitQuery = (target: string): { readonly path: string; readonly query: string } => {
  const cut = target.indexOf("?")
  return cut < 0 ? { path: target, query: "" } : { path: target.slice(0, cut), query: target.slice(cut) }
}

// ---------------------------------------------------------------------------------------------------
// Histories: generated targets, constructed ones that reach each state, and the enumerated lists.
// ---------------------------------------------------------------------------------------------------

const page = ROUTABLE[0]
if (page === undefined) throw new Error("unreachable: ROUTABLE is not empty")

const constructed: ReadonlyArray<ConstructedHistory<Target>> = [
  { name: "home", enters: ["home"], build: (): Target => at([]) },
  { name: "page", enters: ["page"], build: (): Target => at([page.slug]) },
  { name: "findings", enters: ["findings"], build: (): Target => at(["findings"]) },
  { name: "prospects", enters: ["prospects"], build: (): Target => at(["findings", "prospects"]) },
  { name: "method", enters: ["method"], build: (): Target => at(["findings", "method"]) },
  { name: "why-tilbury", enters: ["why-tilbury"], build: (): Target => at(["findings", "why-tilbury"]) },
  { name: "project overview", enters: ["room"], build: (): Target => at(["project"]) },
  { name: "trailing slash", enters: ["redirect", "page"], build: (): Target => at([page.slug], { trailing: true }) },
  { name: "double slash", enters: ["redirect", "page"], build: (): Target => at([page.slug], { lead: "//" }) },
  { name: "percent-encoded slug", enters: ["percent-encoded", "page"], build: (): Target => at([percentFirst(page.slug)]) },
  { name: "query string", enters: ["query", "page"], build: (): Target => at([page.slug], { query: "?x=1" }) },
  { name: "upper-case slug", enters: ["upper-case", "not-found"], build: (): Target => at([page.slug.toUpperCase()]) },
  { name: "index file", enters: ["index", "not-found"], build: (): Target => at(["index"]) },
  { name: "malformed escape", enters: ["malformed", "not-found"], build: (): Target => at(["%zz"]) },
  { name: "unknown slug", enters: ["not-found"], build: (): Target => at(["nope"]) }
]

const campaign = (runs: number) => ({
  arbitrary: targetArbitrary,
  runs,
  fixedSeeds: [1],
  constructed,
  states: STATES
})

// The upper-case spelling of every content file's slug, including `index`, which is not a page either.
const caseVariants: ReadonlyArray<Target> = files
  .filter((file) => file.slug !== file.slug.toUpperCase())
  .map((file) => at([file.slug.toUpperCase()]))

// The listed links on the home page, each answering 200 with the page's title.
const listedLinks = (): ReadonlyArray<{ readonly href: string; readonly status: number; readonly title: string | null }> =>
  ROUTABLE.map((file) => ({ href: link(`/${file.slug}`), status: 200, title: pageTitle(file.title) })).sort(byHref)

interface DraftHistory {
  readonly pages: ReadonlyArray<{ readonly slug: string; readonly draft: boolean }>
  readonly slug: string
}
interface SafeHistory {
  readonly parts: ReadonlyArray<string>
}
interface SafeExpected {
  readonly target: string
  readonly query: string
}

const toPage = (entry: { readonly slug: string; readonly draft: boolean }): Page => ({
  slug: entry.slug,
  title: entry.slug,
  summary: "",
  date: undefined,
  tags: [],
  draft: entry.draft
})

// ---------------------------------------------------------------------------------------------------
// The laws. One law per property, so a failure names the law it breaks.
// ---------------------------------------------------------------------------------------------------

oracleProperty<Target, Expected, string>({
  id: "routes/canonical-link",
  law: {
    statement:
      "For every routable page and for the home page, the request for its canonical path answers 200 with exactly one canonical link, and that link names the canonical path.",
    authority:
      "Owner decision, Christopher Chalcraft (cchalc), 2026-12-19: one canonical URL per page, `/<slug>`, and `/` for the home page; every rendered content page and the home page carries exactly one canonical link.",
    limits: "The law covers the canonical path only; the spellings are checked by routes/canonical-spelling."
  },
  histories: [...ROUTABLE.map((file) => at([file.slug])), at([])],
  label: (target) => targetText(target),
  resolve: (target) => targetText(target),
  model: (plan) => expectedFor(plan),
  driver: (plan, observe) => observeResponse(plan, observe),
  check: checkCanonicalLink,
  calibrations: [
    {
      name: "canonical link dropped from the first page",
      law: LAW_CANONICAL_LINK,
      history: { enumerated: 0 },
      corrupt: (trace) => corruptFinal(trace, (final) => withDoc(final, (doc) => ({ ...doc, canonical: [] })))
    }
  ],
  owns: [
    "src/routes.ts",
    "src/entry.server.ts",
    "src/App.ts",
    "src/pages/ContentPage.ts",
    "src/pages/HomePage.ts",
    "src/pages/NotFoundPage.ts",
    "src/pages/FindingsPage.ts",
    "src/pages/FindingsProspectsPage.ts",
    "src/components/Layout.ts",
    "src/content/Content.ts#findEntry",
    "scripts/request-target.mjs"
  ]
})

oracleProperty<Target, Expected, string>({
  id: "routes/canonical-spelling",
  law: {
    statement:
      "For every request that reaches a routable page, the answer is a 301 to that page's canonical path, or it is the page with exactly one canonical link to that path.",
    authority:
      "Owner decision, Christopher Chalcraft (cchalc), 2026-12-19: a non-canonical spelling that resolves to a real page may keep rendering it, but it must carry the canonical link; a 301 to the canonical path is preferred where the server layer supports it.",
    limits: "A request that reaches no routable page is judged by routes/not-found."
  },
  histories: campaign(40),
  label: (target) => targetText(target),
  resolve: (target) => targetText(target),
  model: (plan) => expectedFor(plan),
  reached: (plan) => statesOf(plan),
  driver: (plan, observe) => observeResponse(plan, observe),
  check: checkCanonicalSpelling,
  calibrations: [
    {
      name: "percent-encoded page answered without its canonical link",
      law: LAW_CANONICAL_SPELLING,
      history: { constructed: "percent-encoded slug" },
      corrupt: (trace) => corruptFinal(trace, (final) => withDoc(final, (doc) => ({ ...doc, canonical: ["/nope"] })))
    }
  ],
  owns: [
    "src/routes.ts",
    "src/entry.server.ts",
    "src/App.ts",
    "src/pages/ContentPage.ts",
    "src/pages/HomePage.ts",
    "src/pages/NotFoundPage.ts",
    "src/pages/FindingsPage.ts",
    "src/pages/FindingsProspectsPage.ts",
    "src/components/Layout.ts",
    "src/content/Content.ts#findEntry",
    "scripts/request-target.mjs"
  ]
})

oracleProperty<Target, Expected, string>({
  id: "routes/not-found",
  law: {
    statement:
      "For every request that reaches no routable page, the answer is the not-found page with status 404, its own title, and one h1, after at most one 301 to the normalized path.",
    authority:
      "Owner decision, Christopher Chalcraft (cchalc), 2026-12-19: a path that does not resolve to a routable page renders the not-found page with status 404, its own title, and exactly one h1; src/entry.server.ts and src/pages/NotFoundPage.ts state the same rule.",
    limits: "The not-found page's copy and home link are not judged here; a request that is only a 301 is followed once."
  },
  histories: campaign(40),
  label: (target) => targetText(target),
  resolve: (target) => targetText(target),
  model: (plan) => expectedFor(plan),
  reached: (plan) => statesOf(plan),
  driver: (plan, observe) => observeResponse(plan, observe),
  check: checkNotFound(LAW_NOT_FOUND),
  calibrations: [
    {
      name: "unknown slug answered with status 200",
      law: LAW_NOT_FOUND,
      history: { constructed: "unknown slug" },
      corrupt: (trace) => corruptFinal(trace, (final) => ({ ...final, status: 200 }))
    }
  ],
  owns: [
    "src/routes.ts",
    "src/entry.server.ts",
    "src/App.ts",
    "src/pages/ContentPage.ts",
    "src/pages/HomePage.ts",
    "src/pages/NotFoundPage.ts",
    "src/pages/FindingsPage.ts",
    "src/pages/FindingsProspectsPage.ts",
    "src/components/Layout.ts",
    "src/content/Content.ts#findEntry",
    "scripts/request-target.mjs"
  ]
})

oracleProperty<Target, Expected, string>({
  id: "routes/routable-document",
  law: {
    statement:
      "For every request that reaches a routable page or the home page, the final answer has status 200, the title `<page title> · Project notes`, and exactly one h1 whose text is the page title.",
    authority:
      "src/components/MarkdownBody.ts and src/components/Layout.ts: each page has one h1 of its own, and the page title is set by each page's head; src/App.ts wraps it as `${title} · ${siteTitle}`.",
    limits:
      "The page body's own headings are checked by routes/body-rendered, not here. The method page's title and h1 are not judged: owner question. The Project room's pages (the room and its sections) are judged for status 200 and one h1 only: their title and copy are not part of the approved law."
  },
  histories: campaign(40),
  label: (target) => targetText(target),
  resolve: (target) => targetText(target),
  model: (plan) => expectedFor(plan),
  reached: (plan) => statesOf(plan),
  driver: (plan, observe) => observeResponse(plan, observe),
  check: checkRoutableDocument,
  calibrations: [
    {
      name: "page answered with another title",
      law: LAW_ROUTABLE_DOCUMENT,
      history: { constructed: "page" },
      corrupt: (trace) => corruptFinal(trace, (final) => withDoc(final, (doc) => ({ ...doc, title: "Wrong title" })))
    },
    {
      name: "room page with two h1s",
      law: LAW_ROUTABLE_DOCUMENT,
      history: { constructed: "project overview" },
      corrupt: (trace) => corruptFinal(trace, (final) => withDoc(final, (doc) => ({ ...doc, h1: ["Room", "Room"] })))
    }
  ],
  owns: [
    "src/routes.ts",
    "src/entry.server.ts",
    "src/App.ts",
    "src/pages/ContentPage.ts",
    "src/pages/HomePage.ts",
    "src/pages/NotFoundPage.ts",
    "src/pages/FindingsPage.ts",
    "src/pages/FindingsProspectsPage.ts",
    "src/components/Layout.ts",
    "src/content/Content.ts#findEntry",
    "scripts/request-target.mjs"
  ]
})

oracleProperty<Target, Expected, string>({
  id: "routes/document-head",
  law: {
    statement:
      "For every response that renders a page, the document declares the language `en` and one inline SVG icon, so no request goes to `/favicon.ico`.",
    authority:
      "src/App.ts: the head sets `lang` to en, and its icon is inline, because the browser must not request /favicon.ico, which the server would answer with the not-found page.",
    limits: "The icon's drawing is not judged, only that it is an inline SVG."
  },
  histories: campaign(40),
  label: (target) => targetText(target),
  resolve: (target) => targetText(target),
  model: (plan) => expectedFor(plan),
  reached: (plan) => statesOf(plan),
  driver: (plan, observe) => observeResponse(plan, observe),
  check: checkHead,
  calibrations: [
    {
      name: "document language changed",
      law: LAW_HEAD,
      history: { constructed: "page" },
      corrupt: (trace) => corruptFinal(trace, (final) => withDoc(final, (doc) => ({ ...doc, lang: "fr" })))
    }
  ],
  owns: [
    "src/routes.ts",
    "src/entry.server.ts",
    "src/App.ts",
    "src/pages/ContentPage.ts",
    "src/pages/HomePage.ts",
    "src/pages/NotFoundPage.ts",
    "src/pages/FindingsPage.ts",
    "src/pages/FindingsProspectsPage.ts",
    "src/components/Layout.ts",
    "src/content/Content.ts#findEntry",
    "scripts/request-target.mjs"
  ]
})

oracleProperty<Target, Expected, string>({
  id: "routes/page-summary",
  law: {
    statement:
      "For every routable page and the home page, the summary paragraph under its title is its frontmatter summary, and its meta description is that summary too.",
    authority:
      "src/pages/ContentPage.ts: each file is its title, summary and body; AGENTS.md (Content): `summary` is a frontmatter field. The meta description is the summary (decided under delegation, 2026-12-19).",
    limits: "Only the first summary paragraph in the article is judged."
  },
  histories: campaign(40),
  label: (target) => targetText(target),
  resolve: (target) => targetText(target),
  model: (plan) => expectedFor(plan),
  reached: (plan) => statesOf(plan),
  driver: (plan, observe) => observeResponse(plan, observe),
  check: checkSummary,
  calibrations: [
    {
      name: "summary paragraph shows another text",
      law: LAW_SUMMARY,
      history: { constructed: "page" },
      corrupt: (trace) => corruptFinal(trace, (final) => withDoc(final, (doc) => ({ ...doc, summary: "Wrong summary" })))
    }
  ],
  owns: [
    "src/routes.ts",
    "src/entry.server.ts",
    "src/App.ts",
    "src/pages/ContentPage.ts",
    "src/pages/HomePage.ts",
    "src/pages/NotFoundPage.ts",
    "src/pages/FindingsPage.ts",
    "src/pages/FindingsProspectsPage.ts",
    "src/components/Layout.ts",
    "src/content/Content.ts#findEntry",
    "scripts/request-target.mjs"
  ]
})

oracleProperty<Target, Expected, string>({
  id: "routes/body-rendered",
  law: {
    statement:
      "For every routable page and the home page, the Markdown body renders each of its headings as a heading element below the title, and its text begins with the opening words of its first paragraph.",
    authority:
      "src/components/MarkdownBody.ts: the body renders with the default views, and a level-1 heading renders as h2; test/content/Content.test.ts: the body compiles to a Markdown document with its headings.",
    limits: "Only the headings and the opening words are judged; the rest of the body's markup is the Markdown views' law."
  },
  histories: campaign(40),
  label: (target) => targetText(target),
  resolve: (target) => targetText(target),
  model: (plan) => expectedFor(plan),
  reached: (plan) => statesOf(plan),
  driver: (plan, observe) => observeResponse(plan, observe),
  check: checkBody,
  calibrations: [
    {
      name: "a body heading dropped",
      law: LAW_BODY,
      history: { constructed: "page" },
      corrupt: (trace) => corruptFinal(trace, (final) => withDoc(final, (doc) => ({ ...doc, headings: (doc.headings ?? 0) + 1 })))
    }
  ],
  owns: [
    "src/routes.ts",
    "src/entry.server.ts",
    "src/App.ts",
    "src/pages/ContentPage.ts",
    "src/pages/HomePage.ts",
    "src/pages/NotFoundPage.ts",
    "src/pages/FindingsPage.ts",
    "src/pages/FindingsProspectsPage.ts",
    "src/components/Layout.ts",
    "src/content/Content.ts#findEntry",
    "scripts/request-target.mjs"
  ]
})

oracleProperty<Target, Expected, string>({
  id: "routes/navigation",
  law: {
    statement:
      "For every response that renders a page, the header nav links the home page, the findings overview and each listed page, once each.",
    authority:
      "src/components/Layout.ts: a header with the site title and a nav of pages; test/ui/Site.play.test.ts: the example page is linked from the nav and from the listing. Decided by Christopher Chalcraft (cchalc), 2026-12-20: the site header nav gains exactly one link, to `/findings`.",
    limits:
      "The nav's order is the listing's law (test/oracle-listing), so the links are compared as a sorted set. Open question for the owner: the title anchor's href is observed, not adopted. The site title's link target is not decided, so no law compares it."
  },
  histories: campaign(40),
  label: (target) => targetText(target),
  resolve: (target) => targetText(target),
  model: (plan) => expectedFor(plan),
  reached: (plan) => statesOf(plan),
  driver: (plan, observe) => observeResponse(plan, observe),
  check: checkNav,
  calibrations: [
    {
      name: "nav without its links",
      law: LAW_NAV,
      history: { constructed: "home" },
      corrupt: (trace) => corruptFinal(trace, (final) => withDoc(final, (doc) => ({ ...doc, nav: [] })))
    }
  ],
  owns: [
    "src/routes.ts",
    "src/entry.server.ts",
    "src/App.ts",
    "src/pages/ContentPage.ts",
    "src/pages/HomePage.ts",
    "src/pages/NotFoundPage.ts",
    "src/pages/FindingsPage.ts",
    "src/pages/FindingsProspectsPage.ts",
    "src/components/Layout.ts",
    "src/content/Content.ts#findEntry",
    "scripts/request-target.mjs"
  ]
})

oracleProperty<Target, Expected, string>({
  id: "routes/case-sensitive-slugs",
  law: {
    statement:
      "For every routable slug, the request for its upper-case spelling answers the not-found page with status 404.",
    authority:
      "Owner decision, Christopher Chalcraft (cchalc), 2026-12-19: slugs are case-sensitive, so `/EXAMPLE` is a 404. src/domain/Page.ts requires slugs to be lower-case ASCII.",
    limits: "Slugs with no letters have no upper-case spelling, and are not generated here."
  },
  histories: caseVariants,
  label: (target) => targetText(target),
  resolve: (target) => targetText(target),
  model: (plan) => expectedFor(plan),
  driver: (plan, observe) => observeResponse(plan, observe),
  check: checkNotFound(LAW_CASE),
  calibrations: [
    {
      name: "upper-case slug answered with status 200",
      law: LAW_CASE,
      history: { enumerated: 0 },
      corrupt: (trace) => corruptCheckpoint(corruptFinal(trace, (final) => ({ ...final, status: 200 })), "status", 200)
    }
  ],
  owns: [
    "src/routes.ts",
    "src/entry.server.ts",
    "src/App.ts",
    "src/pages/ContentPage.ts",
    "src/pages/HomePage.ts",
    "src/pages/NotFoundPage.ts",
    "src/pages/FindingsPage.ts",
    "src/pages/FindingsProspectsPage.ts",
    "src/components/Layout.ts",
    "src/content/Content.ts#findEntry",
    "scripts/request-target.mjs"
  ]
})

oracleProperty<Target, Expected, string>({
  id: "routes/index-is-not-a-page",
  law: {
    statement:
      "For the request `/index`, and for `/index/` after its redirect, the answer is the not-found page with status 404.",
    authority:
      "Owner decision, Christopher Chalcraft (cchalc), 2026-12-19: `/index` is a 404, because the home page lives at `/`; src/domain/Page.ts states that the index file has no page of its own.",
    limits: "The index file's own body is the home page's body, which routes/body-rendered checks through `/`."
  },
  histories: [at(["index"]), at(["index"], { trailing: true })],
  label: (target) => targetText(target),
  resolve: (target) => targetText(target),
  model: (plan) => expectedFor(plan),
  driver: (plan, observe) => observeResponse(plan, observe),
  check: checkNotFound(LAW_INDEX),
  calibrations: [
    {
      name: "index answered with status 200",
      law: LAW_INDEX,
      history: { enumerated: 0 },
      corrupt: (trace) => corruptCheckpoint(corruptFinal(trace, (final) => ({ ...final, status: 200 })), "status", 200)
    }
  ],
  owns: [
    "src/routes.ts",
    "src/entry.server.ts",
    "src/App.ts",
    "src/pages/ContentPage.ts",
    "src/pages/HomePage.ts",
    "src/pages/NotFoundPage.ts",
    "src/pages/FindingsPage.ts",
    "src/pages/FindingsProspectsPage.ts",
    "src/components/Layout.ts",
    "src/content/Content.ts#findEntry",
    "scripts/request-target.mjs"
  ]
})

oracleProperty<Target, Expected, string>({
  id: "routes/listing",
  law: {
    statement:
      "For the home page, the listing under a `Pages` heading shows each routable page once, as a link to its canonical path with its title and its summary.",
    authority:
      "src/pages/HomePage.ts: the body of content/index.md, then every listed page; test/ui/Site.play.test.ts: the home page has a `Pages` heading and links each page.",
    limits: "The order is the listing's law (test/oracle-listing); the items are compared as a sorted set. The empty listing is not reachable with this content."
  },
  histories: [at([])],
  label: (target) => targetText(target),
  resolve: (target) => targetText(target),
  model: (plan) => expectedFor(plan),
  driver: (plan, observe) => observeResponse(plan, observe),
  check: checkListing,
  calibrations: [
    {
      name: "listing without its items",
      law: LAW_LISTING,
      history: { enumerated: 0 },
      corrupt: (trace) => corruptFinal(trace, (final) => withDoc(final, (doc) => ({ ...doc, listing: doc.listing === null ? null : { ...doc.listing, items: [] } })))
    }
  ],
  owns: [
    "src/routes.ts",
    "src/entry.server.ts",
    "src/App.ts",
    "src/pages/ContentPage.ts",
    "src/pages/HomePage.ts",
    "src/pages/NotFoundPage.ts",
    "src/pages/FindingsPage.ts",
    "src/pages/FindingsProspectsPage.ts",
    "src/components/Layout.ts",
    "src/content/Content.ts#findEntry",
    "scripts/request-target.mjs"
  ]
})

oracleProperty<Target, ReadonlyArray<{ readonly href: string; readonly status: number; readonly title: string | null }>, string>({
  id: "routes/listed-links",
  law: {
    statement:
      "For every listed page, its link on the home page leads to its canonical path, and that path answers 200 with the page's title.",
    authority:
      "Owner decision, Christopher Chalcraft (cchalc), 2026-12-19: for every listed page, its link leads to that page with 200. src/pages/HomePage.ts renders the links.",
    limits: "The links are followed from the listing on the home page, so a listed page that is not linked is a gap of routes/listing."
  },
  histories: [at([])],
  label: (target) => targetText(target),
  resolve: (target) => targetText(target),
  model: () => listedLinks(),
  driver: async (_plan, observe) => {
    try {
      const home = await requestOnce(link("/"))
      // Every href the listing names, as written. The model rejects any that it does not expect, so none is dropped.
      const hrefs = [...new Set(
        [...(await home.text()).matchAll(/<section\b[^>]*class="listing"[^>]*>([\s\S]*?)<\/section>/g)]
          .flatMap((section) => [...(section[1] ?? "").matchAll(/<a\b[^>]*>/g)].map((match) => attrOf(match[0], "href") ?? ""))
      )].sort()
      const links = []
      for (const href of hrefs) {
        // A browser resolves a listing href against the home page's URL, so the driver requests it the same way.
        const url = new URL(href, `http://localhost${link("/")}`)
        const response = await requestOnce(`${url.pathname}${url.search}`)
        links.push({ href, status: response.status, title: documentOf(await response.text()).title })
      }
      observe("error", null)
      observe("links", links.sort(byHref))
    } catch (error) {
      observe("error", errorText(error))
    }
  },
  check: (_plan, trace, expected) =>
    noError(LAW_LISTED_LINKS, trace) ??
    differs("links", LAW_LISTED_LINKS, observed(trace, "links"), expected) ??
    pass,
  calibrations: [
    {
      name: "a listed page without its link",
      law: LAW_LISTED_LINKS,
      history: { enumerated: 0 },
      corrupt: (trace) =>
        corruptCheckpoint(trace, "links", (observed(trace, "links") as ReadonlyArray<unknown>).slice(1))
    },
    {
      name: "a listing link the model does not expect",
      law: LAW_LISTED_LINKS,
      history: { enumerated: 0 },
      corrupt: (trace) =>
        corruptCheckpoint(trace, "links", [
          ...(observed(trace, "links") as ReadonlyArray<unknown>),
          { href: "/unlisted-extra", status: 200, title: null }
        ])
    }
  ],
  owns: [
    "src/routes.ts",
    "src/entry.server.ts",
    "src/App.ts",
    "src/pages/ContentPage.ts",
    "src/pages/HomePage.ts",
    "src/pages/NotFoundPage.ts",
    "src/pages/FindingsPage.ts",
    "src/pages/FindingsProspectsPage.ts",
    "src/components/Layout.ts",
    "src/content/Content.ts#findEntry",
    "scripts/request-target.mjs"
  ]
})

oracleProperty<DraftHistory, { readonly flags: ReadonlyArray<boolean>; readonly routable: string | null }, DraftHistory>({
  id: "routes/draft-has-no-url",
  law: {
    statement:
      "For every page list and every slug, the routable test is true exactly for a page that is neither a draft nor the index file, and the slug lookup returns that page only.",
    authority:
      "Owner decision, Christopher Chalcraft (cchalc), 2026-12-19: drafts have no URL; src/domain/Page.ts: a page has its own URL unless it is a draft or the home file.",
    limits: "Checked on the pure predicates, not over HTTP: no content file is a draft, so the HTTP response to a draft is not reachable in this tree."
  },
  histories: {
    arbitrary: fc.record({
      pages: fc.array(fc.record({ slug: fc.constantFrom("index", "a", "b", "c"), draft: fc.boolean() }), { maxLength: 4 }),
      slug: fc.constantFrom("index", "a", "b", "c", "d")
    }),
    runs: 100,
    fixedSeeds: [1],
    fixed: [{ name: "draft slug", history: { pages: [{ slug: "a", draft: true }], slug: "a" } }]
  },
  model: (history) => ({
    flags: history.pages.map((entry) => !entry.draft && entry.slug !== "index"),
    routable:
      history.pages.find((entry) => entry.slug === history.slug && !entry.draft && entry.slug !== "index")?.slug ?? null
  }),
  driver: (history, observe) => {
    try {
      const pages = history.pages.map(toPage)
      observe("error", null)
      observe("flags", pages.map((item) => isRoutable(item)))
      observe("routable", findRoutablePage(pages, history.slug)?.slug ?? null)
    } catch (error) {
      observe("error", errorText(error))
    }
  },
  check: (_plan, trace, expected) =>
    noError(LAW_DRAFT, trace) ??
    differs("flags", LAW_DRAFT, observed(trace, "flags"), expected.flags) ??
    differs("routable", LAW_DRAFT, observed(trace, "routable"), expected.routable) ??
    pass,
  calibrations: [
    {
      name: "a draft found by slug",
      law: LAW_DRAFT,
      history: { fixed: "draft slug" },
      corrupt: (trace) => corruptCheckpoint(trace, "routable", "a")
    }
  ],
  owns: ["src/domain/Page.ts#isRoutable", "src/domain/Page.ts#findRoutablePage"]
})

oracleProperty<SafeHistory, SafeExpected, string>({
  id: "routes/safe-target",
  law: {
    statement:
      "For every request target, the safe target keeps the target unchanged when its path decodes, and otherwise returns a target whose path decodes and whose query string is the same.",
    authority:
      "Owner decision, Christopher Chalcraft (cchalc), 2026-12-19: a malformed percent escape renders the not-found page; scripts/request-target.mjs: the router rejects a path whose escapes do not decode.",
    limits: "The host's use of the function (scripts/serve.mjs) is checked by hand, not here."
  },
  histories: {
    arbitrary: fc.record({
      parts: fc.array(fc.constantFrom("/", "%", "%25", "%2F", "%zz", "%E0", "%A4", "z", "E0", "?", "=", "x", "a", "/x", "%E0%A4%A"), { maxLength: 8 })
    }),
    runs: 200,
    fixedSeeds: [1],
    fixed: [{ name: "malformed escape", history: { parts: ["%zz"] } }]
  },
  resolve: (history) => history.parts.join(""),
  model: (plan) => ({ target: plan, query: splitQuery(plan).query }),
  driver: (plan, observe) => {
    try {
      observe("error", null)
      observe("output", safeTarget(plan))
    } catch (error) {
      observe("error", errorText(error))
    }
  },
  check: (plan, trace, expected) => {
    const output = observed(trace, "output")
    const outputPath = typeof output === "string" ? splitQuery(output) : { path: "", query: "" }
    return noError(LAW_SAFE_TARGET, trace) ??
      differs("output", LAW_SAFE_TARGET, decodesPath(outputPath.path), true) ??
      differs("output", LAW_SAFE_TARGET, outputPath.query, expected.query) ??
      (decodesPath(splitQuery(plan).path) ? differs("output", LAW_SAFE_TARGET, output, plan) : pass) ??
      pass
  },
  calibrations: [
    {
      name: "malformed path left undecoded",
      law: LAW_SAFE_TARGET,
      history: { fixed: "malformed escape" },
      corrupt: (trace) => corruptCheckpoint(trace, "output", "/%zz")
    }
  ],
  owns: ["scripts/request-target.mjs#safeTarget"]
})

// Decided by Christopher Chalcraft (cchalc), 2026-12-20: `/findings` renders the findings overview with
// status 200 and exactly one canonical link. The other findings routes join this check as their tickets land.
oracleProperty<Target, Expected, string>({
  id: "routes/findings-route",
  law: {
    statement:
      "For the request `/findings`, the answer is the findings overview with status 200, its title `Findings · Project notes`, one h1 `Findings`, and exactly one canonical link to `/findings`. For the request `/findings/method`, the answer is the method page with status 200 and exactly one canonical link to `/findings/method`. For the request `/findings/why-tilbury`, the answer is the why-tilbury page with status 200 and exactly one canonical link to `/findings/why-tilbury`, and under a base path its local canonical, nav and asset links begin with the base path.",
    authority:
      "Decided by Christopher Chalcraft (cchalc), 2026-12-20: `/findings` renders a findings page with status 200 and exactly one canonical link, like every other page of the site. The method page is `/findings/method`, under the same decision (ticket #33). The owner's approval covers the status and the one canonical link; it does not name the method page's title or h1. Approved by Christopher Chalcraft (cchalc), 2026-12-20, for #34: `/findings/why-tilbury` returns 200 with one canonical link, and base-path law (4) applies to its links; the approval names no title or h1.",
    limits:
      "This law has three pinned histories, `/findings`, `/findings/method` and `/findings/why-tilbury`. The findings route is also a generated target in the other route laws, which check its status, head and nav. The prospects routes are checked by routes/prospects-route and routes/prospect-route, not here. The method page's title and h1 are not judged: owner question. The why-tilbury page's title and h1 are not judged: the approval names none. The overview's numbers and answers, and the why-tilbury view's content, are checked by the unit and scene tests, not here. The replay's cards and counts are checked by the unit, scene and play tests, not here.",
  },
  histories: [at(["findings"]), at(["findings", "method"]), at(["findings", "why-tilbury"])],
  label: (target) => targetText(target),
  resolve: (target) => targetText(target),
  model: (plan) => expectedFor(plan),
  driver: (plan, observe) => observeResponse(plan, observe),
  check: checkFindingsRoute,
  calibrations: [
    {
      name: "findings page without its canonical link",
      law: LAW_FINDINGS,
      history: { enumerated: 0 },
      corrupt: (trace) => corruptFinal(trace, (final) => withDoc(final, (doc) => ({ ...doc, canonical: [] })))
    },
    {
      name: "findings page with two canonical links",
      law: LAW_FINDINGS,
      history: { enumerated: 0 },
      corrupt: (trace) =>
        corruptFinal(trace, (final) => withDoc(final, (doc) => ({ ...doc, canonical: [link("/findings"), link("/findings")] })))
    },
    {
      name: "findings answered as not found",
      law: LAW_FINDINGS,
      history: { enumerated: 0 },
      corrupt: (trace) => corruptCheckpoint(corruptFinal(trace, (final) => ({ ...final, status: 404 })), "status", 404)
    },
    {
      name: "method page without its canonical link",
      law: LAW_FINDINGS,
      history: { enumerated: 1 },
      corrupt: (trace) => corruptFinal(trace, (final) => withDoc(final, (doc) => ({ ...doc, canonical: [] })))
    },
    {
      name: "method page answered as not found",
      law: LAW_FINDINGS,
      history: { enumerated: 1 },
      corrupt: (trace) => corruptCheckpoint(corruptFinal(trace, (final) => ({ ...final, status: 404 })), "status", 404)
    },

    {
      name: "why-tilbury page without its canonical link",
      law: LAW_FINDINGS,
      history: { enumerated: 2 },
      corrupt: (trace) => corruptFinal(trace, (final) => withDoc(final, (doc) => ({ ...doc, canonical: [] })))
    },
    {
      name: "why-tilbury page with two canonical links",
      law: LAW_FINDINGS,
      history: { enumerated: 2 },
      corrupt: (trace) =>
        corruptFinal(trace, (final) => withDoc(final, (doc) => ({ ...doc, canonical: [link(WHY_TILBURY), link(WHY_TILBURY)] })))
    },
    {
      name: "why-tilbury answered as not found",
      law: LAW_FINDINGS,
      history: { enumerated: 2 },
      corrupt: (trace) => corruptCheckpoint(corruptFinal(trace, (final) => ({ ...final, status: 404 })), "status", 404)
    },
    ...(BASE === ""
      ? []
      : [
        {
          name: "why-tilbury link without the base path",
          law: LAW_FINDINGS,
          history: { enumerated: 2 },
          corrupt: (trace: ReadonlyArray<Observation>) =>
            corruptFinal(trace, (final) =>
              withDoc(final, (doc) => ({ ...doc, urls: doc.urls.map((url) => (url === link(WHY_TILBURY) ? WHY_TILBURY : url)) }))
            )
        },
        {
          name: "why-tilbury link with a relative spelling",
          law: LAW_FINDINGS,
          history: { enumerated: 2 },
          corrupt: (trace: ReadonlyArray<Observation>) =>
            corruptFinal(trace, (final) =>
              withDoc(final, (doc) => ({ ...doc, urls: doc.urls.map((url) => (url === link(WHY_TILBURY) ? WHY_TILBURY.slice(1) : url)) }))
            )
        }
      ])

  ],
  owns: [
    "src/routes.ts",
    "src/entry.server.ts",
    "src/App.ts",
    "src/pages/ContentPage.ts",
    "src/pages/HomePage.ts",
    "src/pages/NotFoundPage.ts",
    "src/pages/FindingsPage.ts",
    "src/pages/FindingsProspectsPage.ts",
    "src/pages/MethodPage.ts",
    "src/pages/WhyTilburyPage.ts",
    "src/components/Layout.ts",
    "src/content/Content.ts#findEntry",
    "scripts/request-target.mjs"
  ]
})

// Decided by Christopher Chalcraft (cchalc), 2026-12-20, law 4: under a deploy base path, every canonical,
// nav and asset link carries that prefix. A local URL is any URL that is not a scheme (`https:`, `data:`), not
// protocol-relative (`//host`), not a fragment and not empty. Every chrome link the router prints is absolute,
// so a relative spelling of one is a defect and is judged here. Under no base path the prefix is empty, so the law
// holds of every local URL and has no calibration there; its calibration is under `BASE_PATH`.
const isLocalUrl = (url: string): boolean => url !== "" && !/^([a-z][a-z0-9+.-]*:|\/\/|#)/i.test(url)
const underBasePath = (url: string): boolean => url.startsWith(`${BASE}/`)
oracleProperty<Target, Expected, string>({
  id: "routes/base-path",
  law: {
    statement:
      "Under a deploy base path (BASE_PATH set), for every response that renders a page, every local canonical link, nav link and icon or stylesheet link in its document begins with the base path followed by `/`.",
    authority:
      "Decided by Christopher Chalcraft (cchalc), 2026-12-20: under a deploy base path, every canonical, nav and asset link carries that prefix. The base path is `BASE_PATH`, set by the GitHub Pages build (`/holms-mechanical/`).",
    limits:
      "Judged under a base path only: at the root the prefix is empty and every local URL passes. The home page's own URL is `<base>/`. Not judged here: the Markdown body's links (open question L1, whether to extend the law to them; `scripts/check-pages.mjs` judges their root-relative links on the built site); the home listing's links (followed by routes/listed-links); and the `<script>` elements. Vitest renders only the dev document, whose scripts name the dev client and the client entry, so the scripts of the production document are judged on `dist/` by `scripts/check-pages.mjs` and `just test-ui-static`. The default export is `serverLayer(import.meta.env.BASE_URL)`, and vitest forces `BASE_URL` to `/`, so this file judges the base-path layer it builds itself, not the default export; the static build gate covers that under the Pages base."
  },
  histories: campaign(40),
  label: (target) => targetText(target),
  resolve: (target) => targetText(target),
  model: (plan) => expectedFor(plan),
  reached: (plan) => statesOf(plan),
  driver: (plan, observe) => observeResponse(plan, observe),
  check: (_target, trace) => {
    const outside = (docOf(trace)?.urls ?? []).filter((url) => isLocalUrl(url) && !underBasePath(url))
    return noError(LAW_BASE_PATH, trace) ?? differs("urls", LAW_BASE_PATH, outside, []) ?? pass
  },
  calibrations: BASE === ""
    ? []
    : [
      {
        name: "nav link without the base path",
        law: LAW_BASE_PATH,
        history: { constructed: "home" },
        corrupt: (trace) =>
          corruptFinal(trace, (final) =>
            withDoc(final, (doc) => ({ ...doc, urls: doc.urls.map((url) => (url === link("/findings") ? "/findings" : url)) }))
          )
      },
      {
        name: "nav link with a relative spelling",
        law: LAW_BASE_PATH,
        history: { constructed: "home" },
        corrupt: (trace) =>
          corruptFinal(trace, (final) =>
            withDoc(final, (doc) => ({ ...doc, urls: doc.urls.map((url) => (url === link("/findings") ? "undefined/findings" : url)) }))
          )
      }
    ],
  owns: [
    "src/routes.ts",
    "src/entry.server.ts",
    "src/App.ts",
    "src/pages/ContentPage.ts",
    "src/pages/HomePage.ts",
    "src/pages/NotFoundPage.ts",
    "src/pages/FindingsPage.ts",
    "src/components/Layout.ts",
    "src/components/MarkdownBody.ts",
    "src/content/Content.ts#findEntry",
    "scripts/request-target.mjs"
  ]
})

// Decided by Christopher Chalcraft (cchalc), 2026-12-20: "findings" is a reserved slug, so no content file
// may use it. A content file with a reserved name fails the build (src/content/Content.ts); this law is
// checked on the predicate that decides it.
interface ReservedHistory {
  readonly slug: string
}
// The route names of the site: the findings overview and the Project room (decided 2026-12-20).
const RESERVED_SLUGS: ReadonlyArray<string> = ["findings", "project"]
oracleProperty<ReservedHistory, boolean, ReservedHistory>({
  id: "routes/reserved-slug",
  law: {
    statement: "For every slug, the reserved-slug test is true exactly for `findings` and `project`, the slugs that no content file may use.",
    authority:
      "Decided by Christopher Chalcraft (cchalc), 2026-12-20: \"findings\" is a reserved slug: no content file may use it. Decided by Christopher Chalcraft (cchalc), 2026-12-20, for the Project room: \"For every path in the client-app route table, the server returns 200, the page has exactly one canonical link and one h1, and the nav links to it. Its name is a reserved slug, and unknown paths under it return 404.\" So `project` is reserved too. Slugs are case-sensitive (routes/case-sensitive-slugs), so `Findings` and `Project` are not reserved by this law.",
    limits:
      "The model restates the predicate's one name, so this law checks only that the predicate names exactly that slug. It names both reserved slugs, `findings` and `project`. The guard against a content file is the loader's check, `toEntry` in src/content/Content.ts, which reads files with import.meta.glob and so is not driven here. test/content/Content.test.ts drives `toEntry` on a fixture module: a file named findings throws the reserved-slug message, and no file is written into content/."
  },
  histories: {
    arbitrary: fc.record({ slug: fc.constantFrom("findings", "project", "Findings", "Project", "findings-2", "projects", "finding", "index", "a", "") }),
    runs: 100,
    fixedSeeds: [1],
    fixed: [
      { name: "reserved slug", history: { slug: "findings" } },
      { name: "room name", history: { slug: "project" } }
    ]
  },
  model: (history) => RESERVED_SLUGS.includes(history.slug),
  driver: (history, observe) => {
    try {
      observe("error", null)
      observe("reserved", isReservedSlug(history.slug))
    } catch (error) {
      observe("error", errorText(error))
    }
  },
  check: (_plan, trace, expected) =>
    noError(LAW_RESERVED, trace) ?? differs("reserved", LAW_RESERVED, observed(trace, "reserved"), expected) ?? pass,
  calibrations: [
    {
      name: "reserved slug accepted as a content slug",
      law: LAW_RESERVED,
      history: { fixed: "reserved slug" },
      corrupt: (trace) => corruptCheckpoint(trace, "reserved", false)
    },
    {
      name: "room name accepted as a content slug",
      law: LAW_RESERVED,
      history: { fixed: "room name" },
      corrupt: (trace) => corruptCheckpoint(trace, "reserved", false)
    }
  ],
  owns: ["src/domain/Page.ts#isReservedSlug"]
})

// Decided by Christopher Chalcraft (cchalc), 2026-12-20: `/findings/prospects` and `/findings/prospects/<id>`
// render with status 200 and exactly one canonical link each, and an unknown prospect id renders the not-found
// page with status 404. The prospects are the ranked ones in research/fleet-universe, so each id history
// reads the ranking the site reads.
const LAW_PROSPECTS = "prospects-route"
const LAW_PROSPECT = "prospect-route"

// A findings page that answers 200 with exactly one canonical link to its own path.
const checkCanonicalAnswer = (law: string) =>
(_target: string, trace: ReadonlyArray<Observation>, expected: Expected): Verdict =>
  noError(law, trace) ??
  differs("status", law, observed(trace, "status"), 200) ??
  differs("final", law, docOf(trace)?.canonical ?? null, expected.final.doc.canonical) ??
  pass

oracleProperty<Target, Expected, string>({
  id: "routes/prospects-route",
  law: {
    statement:
      "For the request `/findings/prospects`, the answer is the ranked prospects page with status 200 and exactly one canonical link to `/findings/prospects`.",
    authority:
      "Decided by Christopher Chalcraft (cchalc), 2026-12-20: `/findings/prospects` renders a findings page with status 200 and exactly one canonical link, like every other page of the site.",
    limits:
      "The list's rows, filters and drawer are checked by the page's story, scene and play tests in test/ui. The list answers the same with no prospect on record. The filter parsers (`areaOf`, `wholeNumber`, `searchPatchOf`) live in src/domain/Prospects.ts, which this oracle does not own: they are covered by ordinary property tests, not by a law, and they are not counted as killed mutants until an owner-approved law for filter URL round-trips exists. Open, pending #81 and the owner: the page's update wiring (pages/FindingsProspectsPage.ts, 32 gaps at 407 mutants, including the filter and drawer message handlers and the message schema) and the App's client-side wiring (src/App.ts, 9 gaps, including the route subscription). These HTML laws do not observe client-side update wiring; the owner decides between a client-side law and recorded open gaps."
  },
  histories: [at(["findings", "prospects"])],
  label: (target) => targetText(target),
  resolve: (target) => targetText(target),
  model: (plan) => expectedFor(plan),
  driver: (plan, observe) => observeResponse(plan, observe),
  check: checkCanonicalAnswer(LAW_PROSPECTS),
  calibrations: [
    {
      name: "prospects page without its canonical link",
      law: LAW_PROSPECTS,
      history: { enumerated: 0 },
      corrupt: (trace) => corruptFinal(trace, (final) => withDoc(final, (doc) => ({ ...doc, canonical: [] })))
    },
    {
      name: "prospects page with two canonical links",
      law: LAW_PROSPECTS,
      history: { enumerated: 0 },
      corrupt: (trace) =>
        corruptFinal(trace, (final) => withDoc(final, (doc) => ({ ...doc, canonical: [link("/findings/prospects"), link("/findings/prospects")] })))
    },
    {
      name: "prospects page answered as not found",
      law: LAW_PROSPECTS,
      history: { enumerated: 0 },
      corrupt: (trace) => corruptCheckpoint(corruptFinal(trace, (final) => ({ ...final, status: 404 })), "status", 404)
    }
  ],
  owns: [
    "src/routes.ts",
    "src/entry.server.ts",
    "src/App.ts",
    "src/pages/ContentPage.ts",
    "src/pages/HomePage.ts",
    "src/pages/NotFoundPage.ts",
    "src/pages/FindingsPage.ts",
    "src/pages/FindingsProspectsPage.ts",
    "src/components/Layout.ts",
    "src/content/Content.ts#findEntry",
    "scripts/request-target.mjs"
  ]
})

// The histories: each known prospect by its id, in plain and percent-encoded spelling, then an unknown id
// with and without a trailing slash.
const PROSPECT_HISTORIES: ReadonlyArray<Target> = [
  ...KNOWN.flatMap((prospect) => [
    at(["findings", "prospects", prospect.id]),
    at(["findings", "prospects", percentFirst(prospect.id)])
  ]),
  at(["findings", "prospects", "nope"]),
  at(["findings", "prospects", "nope"], { trailing: true })
]
const UNKNOWN_PROSPECT_AT = PROSPECT_HISTORIES.length - 2

oracleProperty<Target, Expected, string>({
  id: "routes/prospect-route",
  law: {
    statement:
      "For every prospect id the research names, the request `/findings/prospects/<id>` answers with status 200 and exactly one canonical link to that path; for an unknown id (one with no record), the answer is the not-found page with status 404.",
    authority:
      "Decided by Christopher Chalcraft (cchalc), 2026-12-20: `/findings/prospects/<id>` renders a findings page with status 200 and exactly one canonical link, and an unknown prospect id renders the not-found page with status 404.",
    limits:
      "A prospect flagged as a likely existing account has a record, so it is answered as known, with status 200, and its page says only that it is not ranked. No record in research/fleet-universe is flagged yet, so no history reaches that case over HTTP. That case is covered by plain tests, not by an oracle history: the predicate in test/domain/Prospects.test.ts, and the page in test/ui/FindingsProspectsPage.scene.test.ts with a fixture that flags one. The owner has not decided what such a page may say publicly; until then it says only that the prospect is not ranked."
  },
  histories: PROSPECT_HISTORIES,
  label: (target) => targetText(target),
  resolve: (target) => targetText(target),
  model: (plan) => expectedFor(plan),
  driver: (plan, observe) => observeResponse(plan, observe),
  check: (target, trace, expected) =>
    expected.final.kind === "not-found"
      ? checkNotFound(LAW_PROSPECT)(target, trace, expected)
      : checkCanonicalAnswer(LAW_PROSPECT)(target, trace, expected),
  calibrations: [
    {
      name: "unknown prospect id answered with status 200",
      law: LAW_PROSPECT,
      history: { enumerated: UNKNOWN_PROSPECT_AT },
      corrupt: (trace) => corruptCheckpoint(corruptFinal(trace, (final) => ({ ...final, status: 200 })), "status", 200)
    },
    ...(KNOWN.length === 0
      ? []
      : [
        {
          name: "prospect page without its canonical link",
          law: LAW_PROSPECT,
          history: { enumerated: 0 },
          corrupt: (trace: ReadonlyArray<Observation>) =>
            corruptFinal(trace, (final) => withDoc(final, (doc) => ({ ...doc, canonical: [] })))
        }
      ])
  ],
  owns: [
    "src/routes.ts",
    "src/entry.server.ts",
    "src/App.ts",
    "src/pages/ContentPage.ts",
    "src/pages/HomePage.ts",
    "src/pages/NotFoundPage.ts",
    "src/pages/FindingsPage.ts",
    "src/pages/FindingsProspectsPage.ts",
    "src/components/Layout.ts",
    "src/content/Content.ts#findEntry",
    "scripts/request-target.mjs"
  ]
})
