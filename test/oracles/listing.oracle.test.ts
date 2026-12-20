// This oracle owns the home page's list: `listedPages`, and the order `newestFirst` gives every page,
// checked on the arrays of pages that each call returns. It owns src/domain/Page.ts#listedPages and
// src/domain/Page.ts#newestFirst, and the isRoutable and isHome checks their call trees reach.
//
// The contract at a glance:
//
// listedPages(pages) // → each routable page once: no draft, and not the index page
// listedPages(pages) // → dated pages newest first, then undated pages by title, then by slug
// listedPages(pages) // → the same sequence for any order of the same pages
// listedPages(listedPages(pages)) // → the same sequence as listedPages(pages)
// newestFirst(pages) // → every page, drafts included; pages is left unchanged
//
// The hook is a title. Two pages dated the same day, titled "a-b" and "a_b", are listed in the order
// the ICU collator gives the runtime's locale, and the same pages in another runtime can come out
// the other way round. Two pages titled "Café" and "Cafe" plus a combining accent compare equal
// under that collator, so their order depends on the order of the input. The order here does not
// use a collator: it compares UTF-16 code units, after folding only ASCII capitals to lower case.
//
// The mechanism has three moving parts. The grammar generates a page list with slugs that are
// distinct (the content store reads each file once, so a slug is unique), titles and dates from
// small pools, and a seed for a shuffle of the same pages. The model computes the listing by
// selecting the smallest page under an explicit key, one field after another, so it shares no code
// with the sort in production. The driver calls both functions on the list, on a shuffled copy,
// on the listing of a listing, and records whether the input changed.
//
// Laws, in the order the file checks them. A page is listed exactly when it is routable, once. The
// listing and the newest-first list follow one order: dated pages before undated ones, newer dates
// first, then the title with ASCII capitals folded, then the raw title, then the slug, each compared
// in UTF-16 code-unit order. The order does not depend on the order the input arrives in, and
// listing a listing changes nothing. Neither call changes its input, and each returns a new array.
// Decided under delegation from Christopher Chalcraft (cchalc), 2026-12-19: the total order above,
// including the tie-breaks and the no-locale rule. Dates are compared as the strings they are, so an
// impossible date such as 2026-02-30 orders as its string.
//
// Limits: the grammar never gives two pages the same slug, so a repeated slug is not checked. Titles
// that differ only by non-ASCII case, or accents, sort by their code units: an accented capital sorts
// after every ASCII letter. That is the rule decided above, not what a reader of one language may
// expect. The check uses no locale, so its result does not depend on the runtime's locale: the
// oracle is run under the default and a Swedish locale to show this, and the run does not compare the
// two in one process. HomePage renders the list in order, but it reads the fixed content store, so
// its rendering is not generated; the presence of each link is covered by test/ui/Site.play.test.ts.

import {
  type ConstructedHistory,
  differs,
  type GeneratedHistories,
  type Observation,
  oracleProperty,
  pass
} from "@tanstack/oracles"
import * as fc from "fast-check"
import { listedPages, newestFirst, type Page } from "#domain/Page"

// One generated page, before it becomes a Page. Pools are small so that shared dates, equal and
// case-only titles, and punctuation differences come up often.
interface PageSpec {
  readonly slug: string
  readonly title: string
  readonly date: string | undefined
  readonly draft: boolean
}

// A history: the pages, and a seed for the shuffle that the relation laws compare against.
interface Listing {
  readonly pages: ReadonlyArray<PageSpec>
  readonly shuffle: number
}

// What the model predicts for each checkpoint.
interface Expected {
  readonly listed: ReadonlyArray<string>
  readonly newest: ReadonlyArray<string>
  readonly inputSnapshot: ReadonlyArray<ReadonlyArray<unknown>>
}

const LAW_MEMBERSHIP = "listing membership"
const LAW_ORDER = "listing order"
const LAW_INPUT_ORDER = "listing input order"
const LAW_IDEMPOTENT = "listing idempotent"
const LAW_NO_MUTATION = "input unchanged"

// The states a history can enter, each read off the plan.
const STATES = [
  "dated-and-undated",
  "same-date-and-title",
  "canonical-equal-titles",
  "punctuation-in-title",
  "non-ascii-title",
  "case-only-titles",
  "draft-page",
  "home-page",
  "surrogate-title"
] as const

const slugs = ["index", "alpha", "beta", "gamma", "delta", "x-1", "x-2"]
const titles = [
  "Zebra",
  "apple",
  "Apple",
  "alpha",
  "Alpha",
  "Örebro",
  "Ångström",
  "a-b",
  "a_b",
  "Café",
  "Cafe\u0301",
  "a",
  "a\u200b",
  "10",
  "9",
  "",
  "a b",
  "\uD800"
]
const dates: ReadonlyArray<string | undefined> = [undefined, "2025-06-01", "2026-01-01", "2026-06-01"]

const pageSpec = fc.record({
  slug: fc.constantFrom(...slugs),
  title: fc.oneof(fc.constantFrom(...titles), fc.string({ maxLength: 3 })),
  date: fc.constantFrom(...dates),
  draft: fc.boolean()
})

const listing = fc.record({
  pages: fc.uniqueArray(pageSpec, { selector: (page) => page.slug, maxLength: 6 }),
  shuffle: fc.integer({ min: 0, max: 1_000_000 })
})

const spec = (slug: string, title: string, date?: string, draft = false): PageSpec => ({
  slug,
  title,
  date,
  draft
})

// Each state that a law needs is entered by a history written here, so every run reaches it. Every
// title, slug and date is one the generator can produce, or the framework cannot take the history
// back into the generator.
const CONSTRUCTED: ReadonlyArray<ConstructedHistory<Listing>> = [
  {
    name: "dated and undated pages",
    enters: ["dated-and-undated"],
    build: () => ({
      pages: [spec("alpha", "Zebra", "2026-01-01"), spec("beta", "apple"), spec("gamma", "Apple", "2025-06-01")],
      shuffle: 3
    })
  },
  {
    name: "same date and title, two slugs",
    enters: ["same-date-and-title"],
    build: () => ({
      pages: [spec("alpha", "apple", "2026-01-01"), spec("beta", "apple", "2026-01-01"), spec("x-1", "9")],
      shuffle: 5
    })
  },
  {
    name: "undated pages with the same title",
    enters: ["same-date-and-title"],
    build: () => ({
      pages: [spec("beta", "a"), spec("gamma", "a"), spec("alpha", "Zebra", "2025-06-01")],
      shuffle: 9
    })
  },
  {
    name: "canonically equal titles",
    enters: ["canonical-equal-titles"],
    build: () => ({
      pages: [spec("alpha", "Caf\u00e9", "2026-01-01"), spec("beta", "Cafe\u0301", "2026-01-01")],
      shuffle: 11
    })
  },
  {
    name: "punctuation in titles",
    enters: ["punctuation-in-title"],
    build: () => ({
      pages: [spec("alpha", "a_b", "2026-01-01"), spec("beta", "a-b", "2026-01-01"), spec("gamma", "a b")],
      shuffle: 13
    })
  },
  {
    name: "non-ASCII title beside ASCII titles",
    enters: ["non-ascii-title"],
    build: () => ({
      pages: [spec("alpha", "\u00d6rebro", "2026-01-01"), spec("beta", "Zebra", "2026-01-01"), spec("gamma", "apple")],
      shuffle: 17
    })
  },
  {
    name: "titles that differ only by case",
    enters: ["case-only-titles"],
    build: () => ({
      pages: [spec("alpha", "Alpha", "2026-01-01"), spec("beta", "alpha", "2026-01-01"), spec("gamma", "Apple")],
      shuffle: 19
    })
  },
  {
    name: "draft page and home page",
    enters: ["draft-page", "home-page"],
    build: () => ({
      pages: [spec("index", "apple", "2026-06-01"), spec("beta", "Apple", "2026-06-01", true), spec("alpha", "alpha", "2025-06-01")],
      shuffle: 23
    })
  },
  {
    name: "lone surrogate in a title",
    enters: ["surrogate-title"],
    build: () => ({
      pages: [spec("alpha", "\uD800", "2026-01-01"), spec("beta", "a", "2026-01-01")],
      shuffle: 29
    })
  }
]

// Which states a history enters, read from the plan alone.
const statesOf = (history: Listing): ReadonlyArray<string> => {
  const pages = history.pages
  const pairs: Array<[PageSpec, PageSpec]> = []
  for (let i = 0; i < pages.length; i++) {
    for (let j = i + 1; j < pages.length; j++) pairs.push([pages[i]!, pages[j]!])
  }
  const titlesOf = pages.map((page) => page.title)
  const entered: string[] = []
  if (pages.some((p) => p.date !== undefined) && pages.some((p) => p.date === undefined)) entered.push("dated-and-undated")
  if (pairs.some(([a, b]) => a.title === b.title && a.date === b.date)) entered.push("same-date-and-title")
  if (pairs.some(([a, b]) => a.title !== b.title && a.title.normalize("NFC") === b.title.normalize("NFC"))) {
    entered.push("canonical-equal-titles")
  }
  if (titlesOf.some((t) => /[-_]/.test(t))) entered.push("punctuation-in-title")
  if (titlesOf.some((t) => /[^\x00-\x7f]/.test(t))) entered.push("non-ascii-title")
  if (pairs.some(([a, b]) => a.title !== b.title && a.title.toLowerCase() === b.title.toLowerCase())) {
    entered.push("case-only-titles")
  }
  if (pages.some((p) => p.draft)) entered.push("draft-page")
  if (pages.some((p) => p.slug === "index")) entered.push("home-page")
  if (titlesOf.some((t) => /[\uD800-\uDFFF]/.test(t))) entered.push("surrogate-title")
  return entered
}

const toPage = (page: PageSpec): Page => ({
  slug: page.slug,
  title: page.title,
  summary: "",
  date: page.date,
  tags: [],
  draft: page.draft
})

// A seeded shuffle, with 32-bit integer arithmetic only, so every runtime shuffles the same way.
const shuffled = <T>(items: ReadonlyArray<T>, seed: number): Array<T> => {
  const out = [...items]
  let state = seed >>> 0
  for (let i = out.length - 1; i > 0; i--) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    const j = state % (i + 1)
    const held = out[i]!
    out[i] = out[j]!
    out[j] = held
  }
  return out
}

const slugsOf = (pages: ReadonlyArray<Page>): ReadonlyArray<string> => pages.map((page) => page.slug)

// Each page as plain data, so that a change to any field shows in the snapshot.
const snapshot = (pages: ReadonlyArray<Page>): ReadonlyArray<ReadonlyArray<unknown>> =>
  pages.map((page) => [page.slug, page.title, page.date ?? null, page.summary, page.draft, [...page.tags]])

// The model. Each page gets a key of five fields, read in turn: undated after dated, then the newer
// date first (a negated number), then the title with ASCII capitals folded, then the raw title, then
// the slug. Keys compare in UTF-16 code-unit order. The listing is the smallest remaining page,
// taken again and again, so it does not use Array.prototype.sort.
interface Key {
  readonly undated: number
  readonly newer: number
  readonly folded: string
  readonly raw: string
  readonly slug: string
}

const foldAsciiCapitals = (text: string): string =>
  Array.from(text, (char) => (char >= "A" && char <= "Z" ? char.toLowerCase() : char)).join("")

const keyOf = (page: Page): Key => ({
  undated: page.date === undefined ? 1 : 0,
  newer: page.date === undefined ? 0 : -Number(page.date.replaceAll("-", "")),
  folded: foldAsciiCapitals(page.title),
  raw: page.title,
  slug: page.slug
})

const compareText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0)

const compareKeys = (a: Key, b: Key): number =>
  a.undated - b.undated ||
  a.newer - b.newer ||
  compareText(a.folded, b.folded) ||
  compareText(a.raw, b.raw) ||
  compareText(a.slug, b.slug)

const orderedSlugs = (pages: ReadonlyArray<Page>): ReadonlyArray<string> => {
  const left = [...pages]
  const out: Array<string> = []
  while (left.length > 0) {
    let best = 0
    for (let i = 1; i < left.length; i++) {
      if (compareKeys(keyOf(left[i]!), keyOf(left[best]!)) < 0) best = i
    }
    out.push(left.splice(best, 1)[0]!.slug)
  }
  return out
}

const model = (history: Listing): Expected => {
  const pages = history.pages.map(toPage)
  return {
    listed: orderedSlugs(pages.filter((page) => !page.draft && page.slug !== "index")),
    newest: orderedSlugs(pages),
    inputSnapshot: snapshot(pages)
  }
}

// The driver calls the real functions and records what they return. A call that throws is recorded
// as an observation, so that the check rejects it; the driver itself does not fail.
const driver = (history: Listing, observe: (checkpoint: string, value: unknown) => void): void => {
  const record = (checkpoint: string, produce: () => unknown): void => {
    try {
      observe(checkpoint, produce())
    } catch (error) {
      observe(checkpoint, { threw: error instanceof Error ? error.message : String(error) })
    }
  }
  const pages = history.pages.map(toPage)
  let listed: ReadonlyArray<Page> = []
  let newest: ReadonlyArray<Page> = []
  record("listed", () => {
    listed = listedPages(pages)
    return slugsOf(listed)
  })
  record("newest", () => {
    newest = newestFirst(pages)
    return slugsOf(newest)
  })
  record("returned-new-arrays", () => listed !== pages && newest !== pages)
  record("input-after", () => snapshot(pages))
  record("listed-twice", () => slugsOf(listedPages(listed)))

  const reordered = shuffled(history.pages, history.shuffle).map(toPage)
  record("listed-shuffled", () => slugsOf(listedPages(reordered)))
  record("newest-shuffled", () => slugsOf(newestFirst(reordered)))
}

const valueAt = (trace: ReadonlyArray<Observation>, checkpoint: string): unknown =>
  trace.find((entry) => entry.checkpoint === checkpoint)?.value

const slugsAt = (trace: ReadonlyArray<Observation>, checkpoint: string): ReadonlyArray<string> =>
  valueAt(trace, checkpoint) as ReadonlyArray<string>

// Replaces one observation's value, for a calibration's corrupted trace.
const replaceValue = (
  trace: ReadonlyArray<Observation>,
  checkpoint: string,
  value: unknown
): ReadonlyArray<Observation> => trace.map((entry) => (entry.checkpoint === checkpoint ? { ...entry, value } : entry))

const histories: GeneratedHistories<Listing> = {
  arbitrary: listing,
  states: STATES,
  runs: 100,
  fixedSeeds: [7],
  constructed: CONSTRUCTED
}

const reached = (history: Listing) => statesOf(history)

oracleProperty<Listing, Expected>({
  id: "listing-membership",
  law: {
    statement:
      "For every array of pages with distinct slugs, `listedPages` returns each page that is not a draft and whose slug is not `index`, exactly once, and no other page.",
    authority:
      "src/domain/Page.ts: the `isRoutable` comment (\"A page has its own URL unless it is a draft or the home file.\") and the `listedPages` comment (\"What the home page lists: routable pages, newest first.\").",
    limits:
      "Compared as a multiset, so the order is left to the order law. Slugs are distinct by construction: the content store reads each file once."
  },
  histories,
  reached,
  model,
  driver,
  check: (_history, trace, expected) =>
    differs(
      "listed",
      LAW_MEMBERSHIP,
      [...slugsAt(trace, "listed")].sort(),
      [...expected.listed].sort()
    ) ?? pass,
  calibrations: [
    {
      name: "a draft is listed",
      law: LAW_MEMBERSHIP,
      history: { constructed: "draft page and home page" },
      corrupt: (trace) => replaceValue(trace, "listed", [...slugsAt(trace, "listed"), "beta"])
    }
  ],
  owns: ["src/domain/Page.ts#newestFirst", "src/domain/Page.ts#listedPages"]
})

oracleProperty<Listing, Expected>({
  id: "listing-order",
  law: {
    statement:
      "For every array of pages with distinct slugs, `newestFirst` returns every page in one order, and `listedPages` returns the routable pages in that same order: a dated page before every undated page, newer dates first, then by title with ASCII capitals folded, then by the raw title, then by slug, each compared in UTF-16 code-unit order.",
    authority:
      "src/domain/Page.ts: the `newestFirst` comment (\"Dated pages first, newest first. Undated pages follow, by title.\") and the `PageFrontmatter` comment (\"YYYY-MM-DD, so string order is date order\"). The title fold, the raw-title and slug tie-breaks, and the code-unit rule: Decided under delegation from Christopher Chalcraft (cchalc), 2026-12-19: the order must not depend on locale or ICU version, and no two distinct pages compare equal.",
    limits:
      "Accented capitals and other non-ASCII letters are not folded, so they sort after every ASCII letter. Dates are compared as strings; impossible dates that match the pattern order as strings."
  },
  histories,
  reached,
  model,
  driver,
  check: (_history, trace, expected) =>
    differs("newest", LAW_ORDER, slugsAt(trace, "newest"), expected.newest) ??
    differs("listed", LAW_ORDER, slugsAt(trace, "listed"), expected.listed) ??
    pass,
  calibrations: [
    {
      name: "the first two listed pages are swapped",
      law: LAW_ORDER,
      history: { constructed: "dated and undated pages" },
      corrupt: (trace) => {
        const [first, second, ...rest] = slugsAt(trace, "listed")
        return replaceValue(trace, "listed", [second!, first!, ...rest])
      }
    }
  ],
  owns: ["src/domain/Page.ts#newestFirst", "src/domain/Page.ts#listedPages"]
})

oracleProperty<Listing, Expected>({
  id: "listing-input-order",
  law: {
    statement:
      "For every array of pages with distinct slugs and every reordering of it, `listedPages` and `newestFirst` return the same sequences for the reordering as for the array.",
    authority:
      "Decided under delegation from Christopher Chalcraft (cchalc), 2026-12-19: the order is total and deterministic, so the input order never shows in the list.",
    limits: "Checked for one reordering per history, chosen by the history's seed."
  },
  histories,
  reached,
  model,
  driver,
  check: (_history, trace) =>
    differs("listed-shuffled", LAW_INPUT_ORDER, slugsAt(trace, "listed-shuffled"), slugsAt(trace, "listed")) ??
    differs("newest-shuffled", LAW_INPUT_ORDER, slugsAt(trace, "newest-shuffled"), slugsAt(trace, "newest")) ??
    pass,
  calibrations: [
    {
      name: "the reordered listing is reversed",
      law: LAW_INPUT_ORDER,
      history: { constructed: "same date and title, two slugs" },
      corrupt: (trace) => replaceValue(trace, "listed-shuffled", [...slugsAt(trace, "listed")].reverse())
    }
  ],
  owns: ["src/domain/Page.ts#newestFirst", "src/domain/Page.ts#listedPages"]
})

oracleProperty<Listing, Expected>({
  id: "listing-idempotent",
  law: {
    statement:
      "For every array of pages with distinct slugs, `listedPages(listedPages(pages))` returns the same sequence as `listedPages(pages)`.",
    authority:
      "Decided under delegation from Christopher Chalcraft (cchalc), 2026-12-19: listing is idempotent, so a listing can be listed again without change.",
    limits: "Compares the two calls' results with each other, not with the model."
  },
  histories,
  reached,
  model,
  driver,
  check: (_history, trace) =>
    differs("listed-twice", LAW_IDEMPOTENT, slugsAt(trace, "listed-twice"), slugsAt(trace, "listed")) ?? pass,
  calibrations: [
    {
      name: "listing the listing reverses it",
      law: LAW_IDEMPOTENT,
      history: { constructed: "dated and undated pages" },
      corrupt: (trace) => replaceValue(trace, "listed-twice", [...slugsAt(trace, "listed")].reverse())
    }
  ],
  owns: ["src/domain/Page.ts#newestFirst", "src/domain/Page.ts#listedPages"]
})

oracleProperty<Listing, Expected>({
  id: "listing-no-mutation",
  law: {
    statement:
      "For every array of pages, calling `listedPages` or `newestFirst` leaves the array and each page in it unchanged, and each call returns an array that is not the input array.",
    authority:
      "src/domain/Page.ts: the `newestFirst` comment (\"Returns a new array.\").",
    limits: "Compares a snapshot of each page's fields, so a change to a field that is not a snapshot field would not show."
  },
  histories,
  reached,
  model,
  driver,
  check: (_history, trace, expected) =>
    differs("input-after", LAW_NO_MUTATION, valueAt(trace, "input-after"), expected.inputSnapshot) ??
    differs("returned-new-arrays", LAW_NO_MUTATION, valueAt(trace, "returned-new-arrays"), true) ??
    pass,
  calibrations: [
    {
      name: "the call returns the input array itself",
      law: LAW_NO_MUTATION,
      history: { constructed: "dated and undated pages" },
      corrupt: (trace) => replaceValue(trace, "returned-new-arrays", false)
    }
  ],
  owns: ["src/domain/Page.ts#newestFirst", "src/domain/Page.ts#listedPages"]
})
