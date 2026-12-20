// This oracle owns the Project room's promise to a visitor: each path of the room's route table answers
// with its own page, and each unknown path under the room answers not found. The promise is checked on the
// responses of the site's server entry (`src/entry.server.ts`), built into a web handler the way the Vite
// plugin builds it, and on the reserved-slug predicate that keeps a content file off the room's name. It
// owns `src/routes.ts`, `src/App.ts`, `src/entry.server.ts`, `src/pages/ProjectPage.ts`,
// `src/components/Layout.ts`, and `src/domain/Page.ts#isReservedSlug`.
//
// The route table is the five paths below, written out by hand with the h1 each page shows. A room path
// answers 200 at its own path, and its document carries exactly one canonical link to that path and
// exactly one h1, whose text is the table's. A visitor reaches each room path from a nav on the page: the
// site header links the room's overview, and the room's section nav links each of the five. Every other
// path under `/project` answers the not-found page with status 404, because the route for a section takes
// only the four section names: `/project/overview` is not a section, and the overview lives at `/project`.
// `project` is a reserved slug, so no content file may take it (decided 2026-12-20).
//
// Contract, one line per law:
//   GET /project                  // → 200, h1 "Keep moving. See everything.", canonical /project
//   GET /project/choose           // → 200, h1 "Choose what goes ahead", canonical /project/choose
//   GET /project/overview         // → 404, not found: the overview is /project, not a section
//
// The hook: `/project/overview` looks like a room page and is not one. A route that takes any segment
// after `/project` would answer it with the room, and the section check would then find no h1 to match.
// The mechanism is the route table: `Project` and `ProjectSection` are matched before the page route, so
// `/project` is never taken for a content slug, and the section parameter is a literal union, so an
// unknown section falls through to the catch-all. The status is decided in `src/entry.server.ts`, which
// answers 200 for both room routes and 404 for the catch-all.
//
// Decision by Christopher Chalcraft (cchalc), 2026-12-20: "For every path in the client-app route table,
// the server returns 200, the page has exactly one canonical link and one h1, and the nav links to it. Its
// name is a reserved slug, and unknown paths under it return 404." The route table is `/project`,
// `/project/timeline`, `/project/workstreams`, `/project/decisions` and `/project/choose`.
//
// Limits: the nav is read as every `<nav>` element on the page taken together, so a room section is linked
// from the room's section nav and the overview from the site header; the owner's text does not say which
// nav. The check does not read the page's copy beyond the h1, and the content build's refusal of a file
// named `project.md` is in `src/content/Content.ts`, which reads files with import.meta.glob and is checked
// by hand. The trailing-slash and percent-encoded spellings of room paths are the routes oracle's, which
// carries the same five paths in its model. Slugs are case-sensitive, so `/PROJECT` is not a room path and
// is checked by the unknown-path law. The production host (`scripts/serve.mjs`) is not started: the driver
// applies `safeTarget` the way the host does.

import { afterAll } from "vitest"
import { HttpRouter } from "effect/http"
import { differs, oracleProperty, pass, type Observation, type Verdict } from "@tanstack/oracles"
import { isReservedSlug } from "#domain/Page"
import { safeTarget } from "../../scripts/request-target.mjs"

// The server entry is loaded inside the driver, not at import: a mutant that breaks its module then
// fails a test, instead of failing the whole file to load.
type WebHandler = (request: Request) => Promise<Response>
interface Served {
  readonly handler: WebHandler
  readonly dispose: () => Promise<void>
}
let served: Promise<Served> | undefined
const webHandler = () => {
  served ??= import("#entry.server").then(
    ({ default: entry }) => HttpRouter.toWebHandler(entry, { disableLogger: true }) as unknown as Served
  )
  return served
}
afterAll(async () => {
  if (served !== undefined) await served.then((web) => web.dispose(), () => undefined)
})

// ---------------------------------------------------------------------------------------------------
// The route table, by hand. Each path and the h1 its page shows. Nothing here is read from production.
// ---------------------------------------------------------------------------------------------------

interface RoomPath {
  readonly path: string
  readonly h1: string
}

const ROOM: ReadonlyArray<RoomPath> = [
  { path: "/project", h1: "Keep moving. See everything." },
  { path: "/project/timeline", h1: "Timeline" },
  { path: "/project/workstreams", h1: "Workstreams" },
  { path: "/project/decisions", h1: "Decisions" },
  { path: "/project/choose", h1: "Choose what goes ahead" }
]

// Paths under the room that are not in the table: a made-up section, a wrong case, a section with a tail,
// a malformed escape, and the overview's name as a section.
const UNKNOWN: ReadonlyArray<string> = [
  "/project/nope",
  "/project/TIMELINE",
  "/project/choose/x",
  "/project/%zz",
  "/project/overview",
  "/project/timeline/x",
  "/project/nope/timeline"
]

// Slugs that the reserved-name law judges: the room's own name, its spellings and near-misses. The other
// reserved names (findings) are the routes oracle's law, so they are not judged here.
const SLUGS: ReadonlyArray<string> = ["project", "Project", "projects", "project-room"]

// ---------------------------------------------------------------------------------------------------
// The model: what each path owes. A room path owes a 200 with its canonical link and h1. Any other path
// under the room owes a 404.
// ---------------------------------------------------------------------------------------------------

interface Owed {
  readonly status: number
  readonly canonical: ReadonlyArray<string>
  readonly h1: ReadonlyArray<string>
  readonly nav: ReadonlyArray<string>
}

const roomPage = (path: string): RoomPath | undefined => ROOM.find((room) => room.path === path)

const owedFor = (path: string): Owed => {
  const room = roomPage(path)
  return room === undefined
    ? { status: 404, canonical: [], h1: [], nav: [] }
    : { status: 200, canonical: [room.path], h1: [room.h1], nav: [room.path] }
}

// ---------------------------------------------------------------------------------------------------
// The driver: one request, the status, and the document's canonical links, h1s and nav links.
// ---------------------------------------------------------------------------------------------------

const named: Readonly<Record<string, string>> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" }
const decodeEntities = (text: string): string =>
  text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, ref: string) => {
    if (/^#x/i.test(ref)) return String.fromCodePoint(parseInt(ref.slice(2), 16))
    if (ref.startsWith("#")) return String.fromCodePoint(Number(ref.slice(1)))
    return named[ref.toLowerCase()] ?? match
  })
const textOf = (html: string): string => decodeEntities(html.replace(/<[^>]+>/g, "").trim())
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
    observe("h1", [...html.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/g)].map((match) => textOf(match[1] ?? "")))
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

// Each property below carries one law, so a failure names the law it breaks.
const roomPaths: ReadonlyArray<string> = ROOM.map((room) => room.path)
const unknownPaths: ReadonlyArray<string> = UNKNOWN

oracleProperty<string, Owed>({
  id: "project/room-answers-200",
  law: {
    statement: "For every path in the client-app route table, the server answers the request with status 200.",
    authority:
      "Decision by Christopher Chalcraft (cchalc), 2026-12-20: \"For every path in the client-app route table, the server returns 200, the page has exactly one canonical link and one h1, and the nav links to it.\" The table is /project, /project/timeline, /project/workstreams, /project/decisions and /project/choose.",
    limits: "The status of a path outside the table is the unknown-path law's."
  },
  histories: roomPaths,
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
  histories: roomPaths,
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
      corrupt: (trace) => corrupt(trace, "canonical", ["/project/choose", "/project/choose"])
    }
  ],
  owns: ["src/routes.ts", "src/entry.server.ts", "src/App.ts", "src/pages/ProjectPage.ts", "src/components/Layout.ts", "scripts/request-target.mjs"]
})

oracleProperty<string, Owed>({
  id: "project/room-one-h1",
  law: {
    statement: "For every path in the client-app route table, the page has exactly one h1, and its text is the table's h1 for that path.",
    authority:
      "Decision by Christopher Chalcraft (cchalc), 2026-12-20: the page has exactly one h1. The h1 text is the table's, written by hand in test/oracles/project.oracle.test.ts.",
    limits: "The h1 is the only heading the law counts: the headings below it are not judged."
  },
  histories: roomPaths,
  label: (path) => path,
  model: (path) => owedFor(path),
  driver: (path, observe) => observeRoom(path, observe),
  check: (_path, trace, expected) =>
    noError(LAW_H1, trace) ?? differs("h1", LAW_H1, observed(trace, "h1"), expected.h1) ?? pass,
  calibrations: [
    {
      name: "overview with two h1s",
      law: LAW_H1,
      history: { enumerated: 0 },
      corrupt: (trace) => corrupt(trace, "h1", ["Keep moving. See everything.", "Keep moving. See everything."])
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
  histories: roomPaths,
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
      corrupt: (trace) => corrupt(trace, "nav", (observed(trace, "nav") as ReadonlyArray<string>).filter((href) => href !== "/project"))
    }
  ],
  owns: ["src/routes.ts", "src/entry.server.ts", "src/App.ts", "src/pages/ProjectPage.ts", "src/components/Layout.ts", "scripts/request-target.mjs"]
})

oracleProperty<string, Owed>({
  id: "project/unknown-under-room-404",
  law: {
    statement: "For every path under `/project` that is not in the client-app route table, the server answers with status 404.",
    authority:
      "Decision by Christopher Chalcraft (cchalc), 2026-12-20: \"unknown paths under it return 404\" (the room's name, `/project`).",
    limits: "The not-found page's copy is the routes oracle's. The section-name list is the four non-overview sections."
  },
  histories: unknownPaths,
  label: (path) => path,
  model: (path) => owedFor(path),
  driver: (path, observe) => observeRoom(path, observe),
  check: (_path, trace, expected) =>
    noError(LAW_UNKNOWN_404, trace) ?? differs("status", LAW_UNKNOWN_404, observed(trace, "status"), expected.status) ?? pass,
  calibrations: [
    {
      name: "/project/nope answered with status 200",
      law: LAW_UNKNOWN_404,
      history: { enumerated: 0 },
      corrupt: (trace) => corrupt(trace, "status", 200)
    }
  ],
  owns: ["src/routes.ts", "src/entry.server.ts", "src/App.ts", "src/pages/ProjectPage.ts", "src/components/Layout.ts", "scripts/request-target.mjs"]
})

// Decision by Christopher Chalcraft (cchalc), 2026-12-20: "project" is a reserved slug, so no content file
// may use it. The build refusal in src/content/Content.ts is checked by hand; this property checks the
// predicate that decides it, on the same slug list the routes oracle uses.
oracleProperty<string, boolean>({
  id: "project/reserved-name",
  law: {
    statement: "For every slug, the reserved-slug test is true exactly for `project`, the room's own name.",
    authority:
      "Decision by Christopher Chalcraft (cchalc), 2026-12-20: \"project\" is a reserved slug: no content file may use it. Slugs are case-sensitive, so `Project` is not reserved by this law.",
    limits: "The build refusal for a content file named project.md is in src/content/Content.ts, checked by hand."
  },
  histories: SLUGS,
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
