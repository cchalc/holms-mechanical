// This oracle owns the promise that a URL answers with the page it names: the status, the redirect,
// and the document head that the server sends back. It is checked on the response of the site's
// server entry (`src/entry.server.ts`), the handler that `scripts/serve.mjs` serves in production, and
// the expected response is computed from the files in `content/`, the simple way. A request is a
// target: a leading slash or two, segments drawn from the real slugs and from the spellings that
// matter (upper case, percent-encoded, malformed, `index`), an optional trailing slash, and a query.
// It owns `src/routes.ts`, `src/entry.server.ts`, the page components in `src/App.ts` and
// `src/pages/*`, `Content.findEntry`, and the routable test in `src/domain/Page.ts`.
//
// The rules come from the owner's decisions of 2026-12-19 (recorded below), from the comments in the
// owned files, and from `AGENTS.md`. A canonical path is `/<slug>`, and `/` for the home page. Every
// rendered content page and the home page carries exactly one `<link rel="canonical">` to its
// canonical path. A spelling that reaches a page but is not canonical either gets a 301 to the
// canonical path (the server does this for repeated and trailing slashes) or renders the page with
// that canonical link. Slugs are case-sensitive, so `/EXAMPLE` is not found. `index` is not a page,
// because the home page lives at `/`. A draft has no URL. Every other path renders the not-found page
// with status 404, its own title, and one `h1`. A listed page's link on the home page leads to that
// page with status 200. Each rendered page has the title `<title> · Project notes` and exactly one
// `h1`, which is the page's title.
//
// The laws are checked against responses from the entry's Layer, built into a web handler exactly as
// `vite` builds it. The driver makes at most two requests per history: the target, and the redirect
// location, if the first answer is a redirect. The check compares status, redirect location, and the
// final document (title, `h1` text, canonical links) with the model. The model reads the content
// files on disk, and it knows nothing about the router, so a wrong route, status, or head cannot be
// copied from production.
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
//   normalized path (the law allows at most one 301).
// - Decided under delegation from Christopher Chalcraft (cchalc), 2026-12-19: a not-found page owes no
//   canonical link.
// - Decided under delegation from Christopher Chalcraft (cchalc), 2026-12-19: a percent escape that does
//   not decode is a path that reaches no page, and it must render the not-found page. The host escapes
//   the stray `%` before routing (`scripts/request-target.mjs`), which the driver applies too.
//
// Limits: the content has no draft file, so the draft law is checked on the pure functions over
// generated page lists (`isRoutable`, `findRoutablePage`), not over HTTP. Dot segments are never
// generated: the URL parser removes them before a request is sent. The production host
// (`scripts/serve.mjs`) is not started here: the driver applies the same `safeTarget` function the host
// applies, and the host's wiring of that function is checked by hand, not by this file. The Vite dev
// server is not driven.

import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { afterAll } from "vitest"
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
import entry from "#entry.server"
import { findRoutablePage, isRoutable, type Page } from "#domain/Page"
import { safeTarget } from "../../scripts/request-target.mjs"

const { handler, dispose } = HttpRouter.toWebHandler(entry, { disableLogger: true })
afterAll(() => dispose())

// The site title in src/components/Layout.ts (`siteTitle`), which every page title is wrapped with.
const SITE = "Project notes"
const pageTitle = (title: string): string => `${title} · ${SITE}`
const NOT_FOUND_TITLE = pageTitle("Page not found")

// ---------------------------------------------------------------------------------------------------
// The content list, read from disk the simple way: the file name is the slug, `draft: true` in the
// frontmatter is a draft, and `index` is the home page.
// ---------------------------------------------------------------------------------------------------

interface ContentFile {
  readonly slug: string
  readonly title: string
  readonly draft: boolean
}

const contentDir = join(fileURLToPath(new URL("../..", import.meta.url)), "content")
const files: ReadonlyArray<ContentFile> = readdirSync(contentDir)
  .filter((name) => name.endsWith(".md"))
  .sort()
  .map((name) => {
    const [, frontmatter = ""] = readFileSync(join(contentDir, name), "utf8").split(/^---$/m)
    const title = /^title:\s*(.*)$/m.exec(frontmatter)?.[1]?.trim() ?? ""
    return {
      slug: name.slice(0, -".md".length),
      title: title.replace(/^"(.*)"$/, "$1"),
      draft: /^draft:\s*true\s*$/m.test(frontmatter)
    }
  })

const HOME = files.find((file) => file.slug === "index")
if (HOME === undefined) throw new Error("content/index.md is required for the routes oracle")
const ROUTABLE: ReadonlyArray<ContentFile> = files.filter((file) => file.slug !== "index" && !file.draft)
if (ROUTABLE.length === 0) throw new Error("the routes oracle needs at least one routable page")

const routableBySlug = (slug: string | undefined): ContentFile | undefined =>
  slug === undefined ? undefined : ROUTABLE.find((file) => file.slug === slug)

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

// A canonical of `null` means the document owes no canonical link (a not-found page).
interface Doc {
  readonly title: string
  readonly h1: ReadonlyArray<string>
  readonly canonical: ReadonlyArray<string> | null
}
interface Final {
  readonly kind: "home" | "page" | "not-found"
  readonly status: number
  readonly doc: Doc
}
interface Expected {
  readonly status: number
  readonly location: string | null
  readonly final: Final
}

// A segment is a percent-encoded string; a malformed escape decodes to nothing.
const decodeSegment = (raw: string): string | undefined => {
  try {
    return decodeURIComponent(raw)
  } catch {
    return undefined
  }
}

const finalFor = (parts: ReadonlyArray<string>): Final => {
  if (parts.length === 0) {
    return {
      kind: "home",
      status: 200,
      doc: { title: pageTitle(HOME.title), h1: [HOME.title], canonical: ["/"] }
    }
  }
  if (parts.length === 1) {
    const page = routableBySlug(decodeSegment(parts[0] ?? ""))
    if (page !== undefined) {
      return {
        kind: "page",
        status: 200,
        doc: { title: pageTitle(page.title), h1: [page.title], canonical: [`/${page.slug}`] }
      }
    }
  }
  return {
    kind: "not-found",
    status: 404,
    doc: { title: NOT_FOUND_TITLE, h1: ["Page not found"], canonical: null }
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
  const location = path === slashes ? null : parts.length === 0 ? "/" : `/${parts.map(normalizedSegment).join("/")}`
  const final = finalFor(parts)
  return { status: location === null ? final.status : 301, location, final }
}

// The states a target enters, from the target alone (the framework's reach).
const STATES = [
  "home",
  "page",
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
// what the response shows: status, location, and the final document.
// ---------------------------------------------------------------------------------------------------

interface ObservedDoc {
  readonly title: string | null
  readonly h1: ReadonlyArray<string>
  readonly canonical: ReadonlyArray<string>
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

const documentOf = (html: string): ObservedDoc => {
  const rawTitle = /<title\b[^>]*>([\s\S]*?)<\/title>/.exec(html)?.[1]
  return {
    title: rawTitle === undefined ? null : decodeEntities(rawTitle.trim()),
    h1: [...html.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/g)].map((match) =>
      decodeEntities((match[1] ?? "").replace(/<[^>]+>/g, "").trim())
    ),
    canonical: [...html.matchAll(/<link\b[^>]*>/g)]
      .map((match) => match[0])
      .filter((tag) => /\brel="canonical"/.test(tag))
      .map((tag) => decodeEntities(/\bhref="([^"]*)"/.exec(tag)?.[1] ?? ""))
  }
}

// The host (scripts/serve.mjs) makes each target safe before the router reads it, so the driver does too.
const requestOnce = (target: string): Promise<Response> =>
  handler(new Request(`http://localhost${safeTarget(target)}`, { redirect: "manual" }))

const observeResponse = async (target: string, observe: (checkpoint: string, value: unknown) => void) => {
  const first = await requestOnce(target)
  const firstBody = await first.text()
  const location = first.headers.get("location")
  const locationPath = location === null ? null : new URL(location, "http://localhost").pathname
  observe("status", first.status)
  observe("location", locationPath)
  if (locationPath === null) {
    observe("final", { status: first.status, doc: documentOf(firstBody) } satisfies FinalObservation)
    return
  }
  const second = await requestOnce(locationPath)
  observe("final", { status: second.status, doc: documentOf(await second.text()) } satisfies FinalObservation)
}

// ---------------------------------------------------------------------------------------------------
// The check: compares each observation with the model.
// ---------------------------------------------------------------------------------------------------

const observed = (trace: ReadonlyArray<Observation>, checkpoint: string): unknown =>
  trace.find((observation) => observation.checkpoint === checkpoint)?.value
const finalOf = (trace: ReadonlyArray<Observation>): FinalObservation | undefined =>
  observed(trace, "final") as FinalObservation | undefined
const docOf = (trace: ReadonlyArray<Observation>): ObservedDoc | null => finalOf(trace)?.doc ?? null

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
const LAW_CASE = "case-sensitive-slugs"
const LAW_INDEX = "index-is-not-a-page"
const LAW_LISTED = "listed-links"
const LAW_DRAFT = "draft-has-no-url"

// The canonical link of a routable page (a 200 at its own path).
const checkCanonicalLink = (_target: string, trace: ReadonlyArray<Observation>, expected: Expected): Verdict =>
  differs("status", LAW_CANONICAL_LINK, observed(trace, "status"), 200) ??
  differs("final", LAW_CANONICAL_LINK, docOf(trace)?.canonical ?? null, expected.final.doc.canonical) ??
  pass

// A non-canonical spelling of a page gets a 301 to its canonical path, or the page with that link.
const checkCanonicalSpelling = (
  _target: string,
  trace: ReadonlyArray<Observation>,
  expected: Expected
): Verdict => {
  if (expected.final.kind === "not-found") return pass
  const canonical = expected.final.doc.canonical
  if (observed(trace, "status") === 301) {
    return differs("location", LAW_CANONICAL_SPELLING, observed(trace, "location"), canonical?.[0]) ??
      differs("final", LAW_CANONICAL_SPELLING, docOf(trace)?.canonical ?? null, canonical) ??
      pass
  }
  return differs("status", LAW_CANONICAL_SPELLING, observed(trace, "status"), 200) ??
    differs("final", LAW_CANONICAL_SPELLING, docOf(trace)?.canonical ?? null, canonical) ??
    pass
}

// Not found: the first answer is either the not-found page's 404 itself, or one 301 to the normalized
// path (the law allows at most one 301). The final answer is the not-found page with status 404.
const checkNotFound = (law: string) =>
(_target: string, trace: ReadonlyArray<Observation>, expected: Expected): Verdict => {
  if (expected.final.kind !== "not-found") return pass
  const final = finalOf(trace)
  const first = observed(trace, "status")
  const firstAnswer = first === 301
    ? differs("location", law, observed(trace, "location"), expected.location) ?? differs("status", law, first, 301)
    : differs("status", law, first, 404) ?? differs("location", law, observed(trace, "location"), null)
  return firstAnswer ??
    differs(
      "final",
      law,
      { status: final?.status ?? null, title: final?.doc?.title ?? null, h1: final?.doc?.h1 ?? null },
      { status: 404, title: expected.final.doc.title, h1: expected.final.doc.h1 }
    ) ??
    pass
}

// A page or the home page: its title and its one h1, with status 200.
const checkRoutableDocument = (_target: string, trace: ReadonlyArray<Observation>, expected: Expected): Verdict => {
  if (expected.final.kind === "not-found") return pass
  const final = finalOf(trace)
  return differs(
    "final",
    LAW_ROUTABLE_DOCUMENT,
    { status: final?.status ?? null, title: final?.doc?.title ?? null, h1: final?.doc?.h1 ?? null },
    { status: 200, title: expected.final.doc.title, h1: expected.final.doc.h1 }
  ) ?? pass
}

// ---------------------------------------------------------------------------------------------------
// Histories: generated targets, constructed ones that reach each state, and the enumerated lists.
// ---------------------------------------------------------------------------------------------------

const page = ROUTABLE[0]
if (page === undefined) throw new Error("unreachable: ROUTABLE is not empty")

const constructed: ReadonlyArray<ConstructedHistory<Target>> = [
  { name: "home", enters: ["home"], build: (): Target => at([]) },
  { name: "page", enters: ["page"], build: (): Target => at([page.slug]) },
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

// The home page's listed links and their targets.
const listedLinks = (): ReadonlyArray<{ readonly href: string; readonly status: number; readonly title: string | null }> =>
  ROUTABLE.map((file) => ({ href: `/${file.slug}`, status: 200, title: pageTitle(file.title) })).sort((a, b) =>
    a.href < b.href ? -1 : 1
  )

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
    limits: "The redirect for a repeated or trailing slash is judged by its location; a request that is only a 301 is followed once."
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
    limits: "The page body's own headings are checked as h2 by the Markdown views and are not part of this law."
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
    }
  ],
  owns: [
    "src/routes.ts",
    "src/entry.server.ts",
    "src/App.ts",
    "src/pages/ContentPage.ts",
    "src/pages/HomePage.ts",
    "src/pages/NotFoundPage.ts",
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
    limits: "The index file's own body is the home page's body, which routes/routable-document checks through `/`."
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
    "src/content/Content.ts#findEntry",
    "scripts/request-target.mjs"
  ]
})

oracleProperty<Target, ReadonlyArray<ReturnType<typeof listedLinks>[number]>, string>({
  id: "routes/listed-links",
  law: {
    statement:
      "For every listed page, the home page links to its canonical path, and that link answers 200 with the page's title; the home page has no other single-segment link.",
    authority:
      "Owner decision, Christopher Chalcraft (cchalc), 2026-12-19: for every listed page, its link leads to that page with 200. src/components/Layout.ts and src/pages/HomePage.ts render the links.",
    limits: "The order of the listed pages is the listing's law, not this one; the links are compared as a sorted set."
  },
  histories: [at([])],
  label: (target) => targetText(target),
  resolve: (target) => targetText(target),
  model: () => listedLinks(),
  driver: async (_plan, observe) => {
    const home = await requestOnce("/")
    const html = await home.text()
    const hrefs = [...new Set([...html.matchAll(/<a\b[^>]*\bhref="([^"]*)"/g)].map((match) => decodeEntities(match[1] ?? "")))]
      .filter((href) => /^\/[^/?#]+$/.test(href))
      .sort()
    const links = []
    for (const href of hrefs) {
      const response = await requestOnce(href)
      links.push({ href, status: response.status, title: documentOf(await response.text()).title })
    }
    observe("links", links.sort((a, b) => (a.href < b.href ? -1 : 1)))
  },
  check: (_plan, trace, expected) => differs("links", LAW_LISTED, observed(trace, "links"), expected) ?? pass,
  calibrations: [
    {
      name: "a listed page without its link",
      law: LAW_LISTED,
      history: { enumerated: 0 },
      corrupt: (trace) =>
        corruptCheckpoint(trace, "links", (observed(trace, "links") as ReadonlyArray<unknown>).slice(1))
    }
  ],
  owns: [
    "src/routes.ts",
    "src/entry.server.ts",
    "src/App.ts",
    "src/pages/ContentPage.ts",
    "src/pages/HomePage.ts",
    "src/pages/NotFoundPage.ts",
    "src/content/Content.ts#findEntry",
    "scripts/request-target.mjs"
  ]
})

// Drafts have no URL, and `index` is not routable. The content has no draft file yet, so the law is
// checked on the pure predicates that the content list uses.
interface DraftHistory {
  readonly pages: ReadonlyArray<{ readonly slug: string; readonly draft: boolean }>
  readonly slug: string
}

const toPage = (entry: { readonly slug: string; readonly draft: boolean }): Page => ({
  slug: entry.slug,
  title: entry.slug,
  summary: "",
  date: undefined,
  tags: [],
  draft: entry.draft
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
    const pages = history.pages.map(toPage)
    observe("flags", pages.map((page) => isRoutable(page)))
    observe("routable", findRoutablePage(pages, history.slug)?.slug ?? null)
  },
  check: (_plan, trace, expected) =>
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
