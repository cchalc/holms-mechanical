// This oracle owns the Project room's promise to a visitor, which is the approved law: for every path in the
// client-app route table the server answers 200, the page has exactly one canonical link and one h1, and the
// nav links to it. Every unknown path under the room answers not found, and the room's name is a reserved
// slug. The promise is checked on the responses of the site's server entry, built as `serverLayer` under the
// base path the tests provide (`BASE_PATH`, as the Pages build sets it), and on the reserved-slug predicate.
// It owns `src/routes.ts`, `src/App.ts`, `src/entry.server.ts`, `src/pages/ProjectPage.ts`,
// `src/components/Layout.ts`, and `src/domain/Page.ts#isReservedSlug`.
//
// The route table is the five paths below. A room path answers 200 at its own path, and its document carries
// exactly one canonical link to that path, exactly one h1, and a nav link to the path. The canonical and nav
// links carry the base path, as every link on the site does. Every other path under `/project` answers the
// not-found page with status 404: the section route takes exactly one of four section names, so a path such
// as `/project/overview` is not a section, and the overview lives at `/project`. The unknown request paths are
// generated from their segments under the room, not listed by hand.
//
// Contract, one line per law:
//   GET /project                  // → 200, one h1, one canonical link to /project, a nav link to it
//   GET /project/choose           // → 200, one h1, one canonical link to /project/choose, a nav link to it
//   GET /project/overview         // → 404, not found: the overview is /project, not a section
//
// The hook: `/project/overview` looks like a room page and is not one. A route that takes any segment after
// `/project` would answer it with the room. The mechanism is the route table: `Project` and `ProjectSection`
// are matched before the page route, so `/project` is never taken for a content slug, and the section
// parameter is a literal union, so an unknown section falls through to the catch-all. The status is decided
// in `src/entry.server.ts`, which answers 200 for both room routes and 404 for the catch-all.
//
// Decision by Christopher Chalcraft (cchalc), 2026-12-20: "For every path in the client-app route table, the
// server returns 200, the page has exactly one canonical link and one h1, and the nav links to it. Its name is
// a reserved slug, and unknown paths under it return 404." The route table is `/project`, `/project/timeline`,
// `/project/workstreams`, `/project/decisions` and `/project/choose`.
//
// Limits: the h1 is judged by its count, and its text is not pinned, because the approved law says "one h1".
// The room's copy is not judged here. The nav is read as every `<nav>` element on the page taken together, so
// a room section is linked from the room's section nav and the overview from the site header; the approved
// law does not say which nav. Percent-escaped spellings of room paths (for example `/project/%74imeline`) are
// not generated here; the routes oracle generates percent spellings of content slugs only. The reserved-name
// law judges spellings of the room's name, and the other reserved name (findings) is the routes oracle's law.
// The build refusal of a content file named `project.md` is in `src/content/Content.ts`, which reads files
// with import.meta.glob and is checked by hand. The production host (`scripts/serve.mjs`) is not started: the
// driver applies `safeTarget` the way the host does.

import { afterAll, inject } from "vitest"
import fc from "fast-check"
import { HttpRouter } from "effect/http"
import { differs, oracleProperty, pass, type Observation, type Verdict } from "@tanstack/oracles"
import { isReservedSlug } from "#domain/Page"
import { safeTarget } from "../../scripts/request-target.mjs"

// The base path the site is served under, which vite.config.ts provides from BASE_PATH: "" at the root, or
// "/name" with no trailing slash. A target is written relative to it; `link` adds it to a printed path.
const BASE = inject("basePath")
const link = (path: string): string => `${BASE}${path}`

// The server entry is loaded inside the driver, not at import: a mutant that breaks its module then fails a
// test, instead of failing the whole file to load. It is built under the base path, as the build serves it.
type WebHandler = (request: Request) => Promise<Response>
interface Served {
  readonly handler: WebHandler
  readonly dispose: () => Promise<void>
}
let served: Promise<Served> | undefined
const webHandler = () => {
  served ??= import("#entry.server").then(({ serverLayer }) =>
    HttpRouter.toWebHandler(serverLayer(`${BASE}/`), { disableLogger: true }) as unknown as Served
  )
  return served
}
afterAll(async () => {
  if (served !== undefined) await served.then((web) => web.dispose(), () => undefined)
})

// ---------------------------------------------------------------------------------------------------
// The route table, by hand: the room's five paths. Nothing here is read from production.
// ---------------------------------------------------------------------------------------------------

const ROOM: ReadonlyArray<string> = ["/project", "/project/timeline", "/project/workstreams", "/project/decisions", "/project/choose"]

// Under the room, the second segment is one of these heads, and the third (if any) one of these tails. No
// head is a lower-case section name, and every combination is a path the room does not own: a made-up
// section, a wrong case, an escape, or a tail on a section.
const HEADS: ReadonlyArray<string> = ["nope", "TIMELINE", "Timeline", "PROJECT", "overview", "Choose", "%zz", "%6Eope", "%2561"]
const TAILS: ReadonlyArray<string> = ["", "/x", "/timeline", "/%zz"]

// The spellings of the room's name that the reserved-name law judges: the name, its case variants and near
// misses. The name is reserved only in lower case, so every other spelling is not.
const SPELLINGS: ReadonlyArray<string> = ["project", "Project", "PROJECT", "pRoject", "projects", "project-room", "project-2"]

// ---------------------------------------------------------------------------------------------------
// The model: what each path owes. A room path owes a 200 with one canonical link to itself, one h1, and a
// nav link to itself. Any other path under the room owes a 404.
// ---------------------------------------------------------------------------------------------------

interface Owed {
  readonly status: number
  readonly canonical: ReadonlyArray<string>
  readonly h1Count: number
  readonly nav: ReadonlyArray<string>
}

const owedFor = (path: string): Owed =>
  ROOM.includes(path)
    ? { status: 200, canonical: [link(path)], h1Count: 1, nav: [link(path)] }
    : { status: 404, canonical: [], h1Count: 0, nav: [] }

// ---------------------------------------------------------------------------------------------------
// The driver: one request. It observes the status, the canonical links, the h1 count and the nav links.
// ---------------------------------------------------------------------------------------------------

const named: Readonly<Record<string, string>> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" }
const decodeEntities = (text: string): string =>
  text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, ref: string) => {
    if (/^#x/i.test(ref)) return String.fromCodePoint(parseInt(ref.slice(2), 16))
    if (ref.startsWith("#")) return String.fromCodePoint(Number(ref.slice(1)))
    return named[ref.toLowerCase()] ?? match
  })
const attrOf = (tag: string, name: string): string | undefined => {
  const raw = new RegExp(`\\b${name}="([^"]*)"`).exec(tag)?.[1]
  return raw === undefined ? undefined : decodeEntities(raw)
}
const tagsOf = (html: string, name: string): ReadonlyArray<string> =>
  [...html.matchAll(new RegExp(`<${name}\\b[^>]*>`, "g"))].map((match) => match[0])

// Every link inside any nav element of the document, as the href it names.
const navLinks = (html: string): ReadonlyArray<string> =>
  [...html.matchAll(/<nav\b[^>]*>([\s\S]*?)<\/nav>/g)]
    .flatMap((nav) => tagsOf(nav[1] ?? "", "a"))
    .map((anchor) => attrOf(anchor, "href") ?? "")
    .sort()

const serve = async (path: string): Promise<{ readonly status: number; readonly html: string }> => {
  const { handler } = await webHandler()
  // The host (scripts/serve.mjs) makes each target safe before the router reads it, so the driver does too.
  const response = await handler(new Request(`http://localhost${safeTarget(path)}`, { redirect: "manual" }))
  return { status: response.status, html: await response.text() }
}

const errorText = (error: unknown): string => (error instanceof Error ? error.message : String(error))

const observeRoom = async (path: string, observe: (checkpoint: string, value: unknown) => void) => {
  try {
    const { status, html } = await serve(path)
    observe("error", null)
    observe("status", status)
    observe("canonical", tagsOf(html, "link").filter((tag) => /\brel="canonical"/.test(tag)).map((tag) => attrOf(tag, "href") ?? ""))
    observe("h1Count", (html.match(/<h1\b/g) ?? []).length)
    observe("nav", navLinks(html))
  } catch (error) {
    observe("error", errorText(error))
  }
}

// ---------------------------------------------------------------------------------------------------
// The check: each law compares its checkpoint with the model. A production error fails every law first.
// ---------------------------------------------------------------------------------------------------

type Trace = ReadonlyArray<Observation>

const observed = (trace: Trace, checkpoint: string): unknown =>
  trace.find((observation) => observation.checkpoint === checkpoint)?.value
const noError = (law: string, trace: Trace): Verdict | undefined =>
  differs("error", law, observed(trace, "error") ?? null, null)
const corrupt = (trace: Trace, checkpoint: string, value: unknown): Trace =>
  trace.map((observation) => (observation.checkpoint === checkpoint ? { checkpoint, value } : observation))

const LAW_ROOM_200 = "room-answers-200"
const LAW_CANONICAL = "room-canonical-link"
const LAW_H1 = "room-one-h1"
const LAW_NAV = "room-nav-links"
const LAW_UNKNOWN_404 = "unknown-under-room-404"
const LAW_RESERVED = "reserved-room-name"

// ---------------------------------------------------------------------------------------------------
// Histories. The room's paths are enumerated. The unknown paths are generated from their segments: a head and
// a tail, drawn from the lists above, so every request is a path the room does not own.
// ---------------------------------------------------------------------------------------------------

interface UnknownHistory {
  readonly head: string
  readonly tail: string
}
const unknownPath = (history: UnknownHistory): string => `/project/${history.head}${history.tail}`

const unknownArbitrary: fc.Arbitrary<UnknownHistory> = fc.record({
  head: fc.constantFrom(...HEADS),
  tail: fc.constantFrom(...TAILS)
})

oracleProperty<string, Owed>({
  id: "project/room-answers-200",
  law: {
    statement: "For every path in the client-app route table, the server answers the request with status 200.",
    authority:
      "Decision by Christopher Chalcraft (cchalc), 2026-12-20: \"For every path in the client-app route table, the server returns 200, the page has exactly one canonical link and one h1, and the nav links to it.\" The table is /project, /project/timeline, /project/workstreams, /project/decisions and /project/choose.",
    limits: "The status of a path outside the table is the unknown-path law's."
  },
  histories: ROOM,
  label: (path) => path,
  model: (path) => owedFor(path),
  driver: (path, observe) => observeRoom(path, observe),
  check: (_path, trace, expected) =>
    noError(LAW_ROOM_200, trace) ?? differs("status", LAW_ROOM_200, observed(trace, "status"), expected.status) ?? pass,
  calibrations: [
    {
      name: "room overview answered as not found",
      law: LAW_ROOM_200,
      history: { enumerated: 0 },
      corrupt: (trace) => corrupt(trace, "status", 404)
    }
  ],
  owns: ["src/routes.ts", "src/entry.server.ts", "src/App.ts", "src/pages/ProjectPage.ts", "src/components/Layout.ts", "scripts/request-target.mjs"]
})

oracleProperty<string, Owed>({
  id: "project/room-canonical-link",
  law: {
    statement: "For every path in the client-app route table, the page has exactly one canonical link, and it names that path.",
    authority:
      "Decision by Christopher Chalcraft (cchalc), 2026-12-20: the page has exactly one canonical link, the same rule every page of the site follows (routes/canonical-link).",
    limits: "The canonical link's position in the head is not checked."
  },
  histories: ROOM,
  label: (path) => path,
  model: (path) => owedFor(path),
  driver: (path, observe) => observeRoom(path, observe),
  check: (_path, trace, expected) =>
    noError(LAW_CANONICAL, trace) ?? differs("canonical", LAW_CANONICAL, observed(trace, "canonical"), expected.canonical) ?? pass,
  calibrations: [
    {
      name: "overview without its canonical link",
      law: LAW_CANONICAL,
      history: { enumerated: 0 },
      corrupt: (trace) => corrupt(trace, "canonical", [])
    },
    {
      name: "choose page with two canonical links",
      law: LAW_CANONICAL,
      history: { enumerated: 4 },
      corrupt: (trace) => corrupt(trace, "canonical", [link("/project/choose"), link("/project/choose")])
    }
  ],
  owns: ["src/routes.ts", "src/entry.server.ts", "src/App.ts", "src/pages/ProjectPage.ts", "src/components/Layout.ts", "scripts/request-target.mjs"]
})

oracleProperty<string, Owed>({
  id: "project/room-one-h1",
  law: {
    statement: "For every path in the client-app route table, the page has exactly one h1.",
    authority:
      "Decision by Christopher Chalcraft (cchalc), 2026-12-20: the page has exactly one h1. The h1's text is not part of the approved law.",
    limits: "The h1 is judged by its count only. The headings below it are not judged."
  },
  histories: ROOM,
  label: (path) => path,
  model: (path) => owedFor(path),
  driver: (path, observe) => observeRoom(path, observe),
  check: (_path, trace, expected) =>
    noError(LAW_H1, trace) ?? differs("h1Count", LAW_H1, observed(trace, "h1Count"), expected.h1Count) ?? pass,
  calibrations: [
    {
      name: "overview with two h1s",
      law: LAW_H1,
      history: { enumerated: 0 },
      corrupt: (trace) => corrupt(trace, "h1Count", 2)
    }
  ],
  owns: ["src/routes.ts", "src/entry.server.ts", "src/App.ts", "src/pages/ProjectPage.ts", "src/components/Layout.ts", "scripts/request-target.mjs"]
})

oracleProperty<string, Owed>({
  id: "project/room-nav-links",
  law: {
    statement: "For every path in the client-app route table, a nav element of the page links to that path.",
    authority:
      "Decision by Christopher Chalcraft (cchalc), 2026-12-20: \"and the nav links to it\". The site header links the overview; the room's section nav links each section.",
    limits: "A nav is any `<nav>` element of the page; the law does not say which one must link the path."
  },
  histories: ROOM,
  label: (path) => path,
  model: (path) => owedFor(path),
  driver: (path, observe) => observeRoom(path, observe),
  check: (_path, trace, expected) =>
    noError(LAW_NAV, trace) ??
    differs("nav", LAW_NAV, expected.nav.every((href) => (observed(trace, "nav") as ReadonlyArray<string>).includes(href)), true) ??
    pass,
  calibrations: [
    {
      name: "nav without the overview link",
      law: LAW_NAV,
      history: { enumerated: 0 },
      corrupt: (trace) =>
        corrupt(trace, "nav", (observed(trace, "nav") as ReadonlyArray<string>).filter((href) => href !== link("/project")))
    }
  ],
  owns: ["src/routes.ts", "src/entry.server.ts", "src/App.ts", "src/pages/ProjectPage.ts", "src/components/Layout.ts", "scripts/request-target.mjs"]
})

oracleProperty<UnknownHistory, Owed, string>({
  id: "project/unknown-under-room-404",
  law: {
    statement: "For every path under `/project` that is not in the client-app route table, the server answers with status 404.",
    authority:
      "Decision by Christopher Chalcraft (cchalc), 2026-12-20: \"unknown paths under it return 404\" (the room's name, `/project`).",
    limits:
      "The generated paths are `/project/<head>` and `/project/<head>/<tail>`: one or two segments under the room. Percent-escaped spellings of room paths (for example `/project/%74imeline`) are not generated here; the routes oracle generates percent spellings of content slugs only. The not-found page's copy is the routes oracle's."
  },
  histories: {
    arbitrary: unknownArbitrary,
    runs: 60,
    fixedSeeds: [1],
    fixed: [
      { name: "made-up section", history: { head: "nope", tail: "" } },
      { name: "overview as a section", history: { head: "overview", tail: "" } }
    ]
  },
  resolve: (history) => unknownPath(history),
  model: (path) => owedFor(path),
  driver: (path, observe) => observeRoom(path, observe),
  check: (_path, trace, expected) =>
    noError(LAW_UNKNOWN_404, trace) ?? differs("status", LAW_UNKNOWN_404, observed(trace, "status"), expected.status) ?? pass,
  calibrations: [
    {
      name: "/project/nope answered with status 200",
      law: LAW_UNKNOWN_404,
      history: { fixed: "made-up section" },
      corrupt: (trace) => corrupt(trace, "status", 200)
    }
  ],
  owns: ["src/routes.ts", "src/entry.server.ts", "src/App.ts", "src/pages/ProjectPage.ts", "src/components/Layout.ts", "scripts/request-target.mjs"]
})

// Decision by Christopher Chalcraft (cchalc), 2026-12-20: "project" is a reserved slug, so no content file may
// use it. The build refusal in src/content/Content.ts is checked by hand; this property checks the predicate
// that decides it, over the spellings of the room's name.
oracleProperty<string, boolean>({
  id: "project/reserved-name",
  law: {
    statement: "For every spelling of the room's name, the reserved-slug test is true exactly for `project`, the name in lower case.",
    authority:
      "Decision by Christopher Chalcraft (cchalc), 2026-12-20: \"project\" is a reserved slug: no content file may use it. Slugs are case-sensitive, so `Project` and `PROJECT` are not reserved by this law.",
    limits: "The build refusal for a content file named project.md is in src/content/Content.ts, checked by hand."
  },
  histories: SPELLINGS,
  label: (slug) => slug,
  model: (slug) => slug === "project",
  driver: (slug, observe) => {
    try {
      observe("error", null)
      observe("reserved", isReservedSlug(slug))
    } catch (error) {
      observe("error", errorText(error))
    }
  },
  check: (_slug, trace, expected) =>
    noError(LAW_RESERVED, trace) ?? differs("reserved", LAW_RESERVED, observed(trace, "reserved"), expected) ?? pass,
  calibrations: [
    {
      name: "room name accepted as a content slug",
      law: LAW_RESERVED,
      history: { enumerated: 0 },
      corrupt: (trace) => corrupt(trace, "reserved", false)
    }
  ],
  owns: ["src/domain/Page.ts#isReservedSlug"]
})
