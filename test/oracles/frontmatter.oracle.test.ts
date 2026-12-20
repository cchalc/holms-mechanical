// This oracle owns the promise that a content file's name and frontmatter become a page: the slug
// that `slugFromFileName` gives a path, and the page that `PageFrontmatter`, `parseTags` and
// `pageFromFrontmatter` make of the frontmatter block. It is checked where the site reads that
// promise: the slug, each of title, summary, date and draft decoded on its own, the tag list, the
// whole page, and whether the Markdown build accepts the file. It owns
// `src/domain/Page.ts#slugFromFileName`, `#PageFrontmatter` (with the calendar check it uses,
// `#isCalendarDate`), `#parseTags` and `#pageFromFrontmatter`.
//
// The contract at a glance:
//
// ```ts
// slugFromFileName('content/field-notes-2.md') // → some 'field-notes-2': the lower-case name without .md
// slugFromFileName('content/-notes.md') // → none: a slug does not start with a hyphen
// slugFromFileName('content/notes/') // → none: the last path segment must end in .md
// parseTags('[seo, a, a, , b]') // → ['seo', 'a', 'b']: trimmed, empty entries dropped, repeats kept once
// decode({ title: '   ', summary: 'S' }) // → rejected: a title that is blank after trimming is not a page
// ```
//
// Each law is a property of its own, so a failure names the law it breaks. The model gives the
// expected answer for each checkpoint from the plan alone: the file name, the field values and the
// rules below. It never calls `Page.ts`. The driver calls the production functions, and the build
// through the Markdown parser that `vite.config.ts` uses, and records what they return.
//
// Authorities: `src/domain/Page.ts` comments (flat string frontmatter; `draft` is the literal
// "true" or "false"; `tags` comma-separated; `date` YYYY-MM-DD "so string order is date order"; the
// slug "must be lower case, digits and hyphens, so every slug is a plain URL segment"; an unknown
// field fails the build); `AGENTS.md` Content ("The file name is the slug"); `bombadil/specification.ts`
// (every page has a non-empty title); and the existing tests in `test/domain/Page.test.ts`. Where
// nothing states a rule, the rule is a decision, recorded in its law's authority.

import { differs, type Observation, oracleProperty, pass } from "@tanstack/oracles"
import { Option, Schema } from "effect"
import { parseMarkdownWithFrontmatter } from "effect/ui/html/MarkdownParser"
import fc from "fast-check"

// The production module is loaded here, once, and a failed load is not thrown at import: the
// driver records it as an observation, so a mutant that breaks the module is judged by the laws.
type Production = typeof import("#domain/Page")
const loaded: Production | Error = await import("#domain/Page").catch((error: unknown) =>
  error instanceof Error ? error : new Error(String(error)),
)

// ---------------------------------------------------------------------------------------------
// Histories. A history is one file: its path, and the frontmatter fields as written (null when the
// key is absent). Each field's text is drawn from a small alphabet that still covers every character
// the site's own content uses, so a fixed example from `content/` can be generated too.

type Field = string | null

interface Front {
  readonly path: string
  readonly title: Field
  readonly summary: Field
  readonly date: Field
  readonly tags: Field
  readonly draft: Field
  // A key that PageFrontmatter does not declare, or null.
  readonly extra: string | null
}

const letters = "abcdefghijklmnopqrstuvwxyz"
const textChars = [...letters, "A", "Z", "0", "9", " ", "\t", " ", " ", ",", "[", "]", ":", ".", "-", "é"]
const pathChars = [...letters, "0", "9", "-", ".", "/", " ", "é"]
const slugShape = /^[a-z0-9][a-z0-9-]{0,6}$/

const asString = (value: unknown): string => {
  if (typeof value !== "string") throw new Error(`${String(value)} is not a string of the grammar`)
  return value
}

const takeBackText = (value: unknown): string[] => {
  const text = asString(value)
  const chars = [...text]
  for (const char of chars)
    if (!textChars.includes(char)) throw new Error(`${JSON.stringify(text)} has a character outside the grammar`)
  return chars
}

const textArb = fc
  .array(fc.constantFrom(...textChars), { maxLength: 6 })
  .map((chars) => chars.join(""), takeBackText)

const pad = (value: number, width: number) => String(value).padStart(width, "0")

const dateText = fc
  .tuple(
    fc.oneof(fc.constantFrom(0, 1, 2000, 2024, 2025, 2026, 2028, 2100, 9999), fc.integer({ min: 0, max: 9999 })),
    fc.integer({ min: 0, max: 13 }),
    fc.integer({ min: 0, max: 32 }),
  )
  .map(
    ([year, month, day]) => `${pad(year, 4)}-${pad(month, 2)}-${pad(day, 2)}`,
    (value) => {
      const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(asString(value))
      if (match === null) throw new Error(`${String(value)} is not shaped YYYY-MM-DD`)
      return [Number(match[1]), Number(match[2]), Number(match[3])]
    },
  )


// A slug the grammar generates: a lower-case letter or digit, then letters, digits and hyphens.
const slugHead = [...letters, "0", "9"]
const slugTail = [...letters, "0", "9", "-"]
const slugText = fc
  .tuple(fc.constantFrom(...slugHead), fc.array(fc.constantFrom(...slugTail), { maxLength: 6 }))
  .map(
    ([head, tail]) => head + tail.join(""),
    (value) => {
      const text = asString(value)
      if (!slugShape.test(text)) throw new Error(`${JSON.stringify(text)} is not a generated slug`)
      return [text.slice(0, 1), [...text.slice(1)]]
    },
  )

const directories: ReadonlyArray<string> = ["", "content/", "a/b/"]

const validPath = fc
  .tuple(fc.constantFrom(...directories), slugText)
  .map(
    ([dir, slug]) => `${dir}${slug}.md`,
    (value) => {
      const path = asString(value)
      const match = /^((?:content|a\/b)\/|)([^/]*)\.md$/.exec(path)
      if (match === null || !slugShape.test(match[2] ?? "")) throw new Error(`${JSON.stringify(path)} is not a generated path`)
      return [match[1] ?? "", match[2] ?? ""]
    },
  )

const anyPath = fc
  .array(fc.constantFrom(...pathChars), { maxLength: 16 })
  .map((chars) => chars.join(""), (value) => {
    const path = asString(value)
    const chars = [...path]
    for (const char of chars) if (!pathChars.includes(char)) throw new Error(`${JSON.stringify(path)} has a character outside the grammar`)
    return chars
  })

const field = <T>(arb: fc.Arbitrary<T>) => fc.option(arb, { nil: null })

const frontArb: fc.Arbitrary<Front> = fc.record({
  path: fc.oneof(validPath, anyPath),
  title: field(textArb),
  summary: field(textArb),
  date: field(fc.oneof(dateText, textArb)),
  tags: field(textArb),
  draft: field(fc.constantFrom("true", "false", "True", "yes", "", " true", "1")),
  extra: fc.option(fc.constantFrom("author", "tagline"), { nil: null }),
})

// ---------------------------------------------------------------------------------------------
// The model. It is written from the rules, and it shares no code with Page.ts.

interface Outcome {
  readonly accepted: boolean
  readonly value: string | null
}

const rejected: Outcome = { accepted: false, value: null }
const accepted = (value: string | null): Outcome => ({ accepted: true, value })

const isLowerAlnum = (char: string) => (char >= "a" && char <= "z") || (char >= "0" && char <= "9")
const isDigit = (char: string | undefined) => char !== undefined && char >= "0" && char <= "9"

// The name is the last path segment. A slug is lower-case ASCII letters, digits and hyphens, not
// starting with a hyphen, followed by .md. Directories before the name do not count.
const modelSlug = (path: string): string | null => {
  const name = path.slice(path.lastIndexOf("/") + 1)
  if (!name.endsWith(".md")) return null
  const slug = name.slice(0, -3)
  if (slug.length === 0 || !isLowerAlnum(slug[0] ?? "")) return null
  for (const char of slug) if (!(isLowerAlnum(char) || char === "-")) return null
  return slug
}

const daysInMonth = (year: number, month: number): number => {
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)
  return [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1] ?? 0
}

// YYYY-MM-DD and a day that exists in that month. Year 0000 is a leap year, as in ISO 8601.
const modelDate = (text: string): boolean => {
  if (text.length !== 10 || text[4] !== "-" || text[7] !== "-") return false
  if (![0, 1, 2, 3, 5, 6, 8, 9].every((index) => isDigit(text[index]))) return false
  const year = Number(text.slice(0, 4))
  const month = Number(text.slice(5, 7))
  const day = Number(text.slice(8, 10))
  return month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth(year, month)
}

// Title and summary: present, and not blank once the white space at each end is removed. The
// stored value is that trimmed text.
const modelField = (name: "title" | "summary" | "date" | "draft", value: Field): Outcome => {
  if (value === null) return name === "title" || name === "summary" ? rejected : accepted(null)
  if (name === "title" || name === "summary") {
    const trimmed = value.trim()
    return trimmed === "" ? rejected : accepted(trimmed)
  }
  if (name === "date") return modelDate(value) ? accepted(value) : rejected
  return value === "true" || value === "false" ? accepted(value) : rejected
}

// Every field at once, the way a whole frontmatter block decodes.
type Whole =
  | { readonly accepted: false }
  | { readonly accepted: true; readonly title: string; readonly summary: string; readonly date: string | null; readonly draft: string | null }

const modelWhole = (front: Front): Whole => {
  const title = modelField("title", front.title)
  const summary = modelField("summary", front.summary)
  const date = modelField("date", front.date)
  const draft = modelField("draft", front.draft)
  if (!title.accepted || !summary.accepted || !date.accepted || !draft.accepted) return { accepted: false }
  return { accepted: true, title: title.value ?? "", summary: summary.value ?? "", date: date.value, draft: draft.value }
}

// The comma-separated entries: trimmed, empty ones dropped, and a repeat kept only at its first place.
// A value that begins with [ and ends with ] has those two brackets removed first.
const modelTags = (raw: Field): ReadonlyArray<string> => {
  if (raw === null) return []
  let text = raw.trim()
  if (text.length >= 2 && text.startsWith("[") && text.endsWith("]")) text = text.slice(1, -1)
  const tags: Array<string> = []
  for (const piece of text.split(",")) {
    const tag = piece.trim()
    if (tag !== "" && !tags.includes(tag)) tags.push(tag)
  }
  return tags
}

interface PageView {
  readonly slug: string
  readonly title: string
  readonly summary: string
  readonly date: string | null
  readonly tags: ReadonlyArray<string>
  readonly draft: boolean
}

const modelPage = (front: Front): PageView | null => {
  const slug = modelSlug(front.path)
  const whole = modelWhole(front)
  if (slug === null || !whole.accepted) return null
  return {
    slug,
    title: whole.title,
    summary: whole.summary,
    date: whole.date,
    tags: modelTags(front.tags),
    draft: whole.draft === "true",
  }
}

// The Markdown build reads only the fields the block has, so a file with an undeclared key fails.
const modelBuild = (front: Front): boolean => front.extra === null && modelWhole(front).accepted

interface Expected {
  readonly slug: string | null
  readonly title: Outcome
  readonly summary: Outcome
  readonly date: Outcome
  readonly draft: Outcome
  readonly tags: ReadonlyArray<string>
  readonly page: PageView | null
  readonly build: boolean
}

const expectedOf = (front: Front): Expected => ({
  slug: modelSlug(front.path),
  title: modelField("title", front.title),
  summary: modelField("summary", front.summary),
  date: modelField("date", front.date),
  draft: modelField("draft", front.draft),
  tags: modelTags(front.tags),
  page: modelPage(front),
  build: modelBuild(front),
})

// ---------------------------------------------------------------------------------------------
// The driver. It calls the production entry points and records what they return, as data. A call
// that throws is recorded as `{ threw }`, so the check rejects it instead of the run crashing.

interface Threw {
  readonly threw: string
}

const threwOf = (error: unknown): Threw => ({
  threw: error instanceof Error ? `${error.name}: ${error.message}` : String(error),
})

const ranOrThrew = <T>(call: (page: Production) => T): T | Threw => {
  if (loaded instanceof Error) return threwOf(loaded)
  try {
    return call(loaded)
  } catch (error) {
    return threwOf(error)
  }
}

// A field decoded on its own: the other two required fields hold a valid value, so the outcome
// is about this field alone.
const decodedAlone = (name: "title" | "summary" | "date" | "draft", value: Field): Outcome | Threw =>
  ranOrThrew((page) => {
    const fields: Record<string, string> = { title: "Title", summary: "Summary" }
    if (value === null) delete fields[name]
    else fields[name] = value
    const decoded = Schema.decodeUnknownOption(page.PageFrontmatter)(fields)
    if (Option.isNone(decoded)) return rejected
    return { accepted: true, value: decoded.value[name] ?? null }
  })

const fieldsOf = (front: Front): Record<string, string> => {
  const fields: Record<string, string> = {}
  for (const name of ["title", "summary", "date", "tags", "draft"] as const) {
    const value = front[name]
    if (value !== null) fields[name] = value
  }
  return fields
}

const pageOf = (front: Front): PageView | null | Threw =>
  ranOrThrew((page) => {
    const slug = page.slugFromFileName(front.path)
    const decoded = Schema.decodeUnknownOption(page.PageFrontmatter)(fieldsOf(front))
    if (Option.isNone(slug) || Option.isNone(decoded)) return null
    const built = page.pageFromFrontmatter(slug.value, decoded.value)
    return {
      slug: built.slug,
      title: built.title,
      summary: built.summary,
      date: built.date ?? null,
      tags: [...built.tags],
      draft: built.draft,
    }
  })

// The file as the build reads it: one `key: "value"` line per field, between the fences.
const fileText = (front: Front): string => {
  const lines = ["---"]
  for (const name of ["title", "summary", "date", "tags", "draft"] as const) {
    const value = front[name]
    if (value !== null) lines.push(`${name}: "${value}"`)
  }
  if (front.extra !== null) lines.push(`${front.extra}: "x"`)
  lines.push("---", "", "# Body", "")
  return lines.join("\n")
}

// The build rejects a file with a frontmatter error; any other failure is production's, and it is
// recorded as a throw.
const buildAccepts = (front: Front): boolean | Threw =>
  ranOrThrew((page) => {
    try {
      return Option.isSome(
        parseMarkdownWithFrontmatter(fileText(front), { frontmatter: page.PageFrontmatter }).frontmatter,
      )
    } catch (error) {
      if (error instanceof Error && /frontmatter/i.test(error.message)) return false
      throw error
    }
  })

const driver = (front: Front, observe: (checkpoint: string, value: unknown) => void): void => {
  observe(
    "slug",
    ranOrThrew((page) => {
      const slug = page.slugFromFileName(front.path)
      return Option.isSome(slug) ? slug.value : null
    }),
  )
  observe("title", decodedAlone("title", front.title))
  observe("summary", decodedAlone("summary", front.summary))
  observe("date", decodedAlone("date", front.date))
  observe("draft", decodedAlone("draft", front.draft))
  observe("tags", ranOrThrew((page) => page.parseTags(front.tags ?? undefined)))
  observe("page", pageOf(front))
  observe("build", buildAccepts(front))
  for (const state of STATES) if (state.enters(front)) observe("reach", state.name)
}

// ---------------------------------------------------------------------------------------------
// Declared states (reach). Each one has a constructed history that enters it.

interface StateDef {
  readonly name: string
  readonly enters: (front: Front) => boolean
  readonly force: (front: Front) => Front
}

const lastSegment = (path: string) => path.slice(path.lastIndexOf("/") + 1)

const STATES: ReadonlyArray<StateDef> = [
  {
    name: "slug-leading-hyphen",
    enters: (front) => lastSegment(front.path).startsWith("-"),
    force: (front) => ({ ...front, path: "-a.md" }),
  },
  {
    name: "slug-trailing-hyphen",
    enters: (front) => (modelSlug(front.path) ?? "").endsWith("-"),
    force: (front) => ({ ...front, path: "a-.md" }),
  },
  {
    name: "slug-double-hyphen",
    enters: (front) => (modelSlug(front.path) ?? "").includes("--"),
    force: (front) => ({ ...front, path: "a--b.md" }),
  },
  {
    name: "slug-in-directory",
    enters: (front) => front.path.includes("/") && modelSlug(front.path) !== null,
    force: (front) => ({ ...front, path: "content/a.md" }),
  },
  {
    name: "draft-true",
    enters: (front) => front.draft === "true",
    force: (front) => ({ ...front, draft: "true" }),
  },
  {
    name: "draft-other",
    enters: (front) => front.draft !== null && front.draft !== "true" && front.draft !== "false",
    force: (front) => ({ ...front, draft: "True" }),
  },
  {
    name: "title-blank",
    enters: (front) => front.title !== null && front.title.trim() === "",
    force: (front) => ({ ...front, title: "   " }),
  },
  {
    name: "title-padded",
    enters: (front) => front.title !== null && front.title.trim() !== "" && front.title.trim() !== front.title,
    force: (front) => ({ ...front, title: " a " }),
  },
  {
    name: "summary-blank",
    enters: (front) => front.summary !== null && front.summary.trim() === "",
    force: (front) => ({ ...front, summary: "" }),
  },
  {
    name: "tags-duplicate",
    enters: (front) => {
      const entries = entriesOf(front.tags)
      return new Set(entries).size !== entries.length
    },
    force: (front) => ({ ...front, tags: "a, a" }),
  },
  {
    name: "tags-bracketed",
    enters: (front) => front.tags !== null && front.tags.trim().startsWith("[") && front.tags.trim().endsWith("]"),
    force: (front) => ({ ...front, tags: "[a, b]" }),
  },
  {
    name: "tags-case-variant",
    enters: (front) => {
      const tags = modelTags(front.tags)
      return tags.some((tag) => tags.some((other) => other !== tag && other.toLowerCase() === tag.toLowerCase()))
    },
    force: (front) => ({ ...front, tags: "A, a" }),
  },
  {
    name: "page-built",
    enters: (front) => modelSlug(front.path) !== null && modelWhole(front).accepted,
    force: (front) => ({ ...front, path: "content/a.md", title: "a", summary: "a", date: null, draft: null }),
  },
  {
    name: "build-unknown-field",
    enters: (front) => front.extra !== null,
    force: (front) => ({ ...front, extra: "author" }),
  },
  {
    name: "date-leap-day",
    enters: (front) => front.date === "2028-02-29",
    force: (front) => ({ ...front, date: "2028-02-29" }),
  },
  {
    name: "date-leap-century",
    enters: (front) => front.date === "2000-02-29",
    force: (front) => ({ ...front, date: "2000-02-29" }),
  },
  {
    name: "date-common-century",
    enters: (front) => front.date === "2100-02-29",
    force: (front) => ({ ...front, date: "2100-02-29" }),
  },
  {
    name: "date-common-year-leap-day",
    enters: (front) => front.date === "2026-02-29",
    force: (front) => ({ ...front, date: "2026-02-29" }),
  },
  {
    name: "date-impossible-day",
    enters: (front) => shapedDate(front.date) && monthOf(front.date) >= 1 && monthOf(front.date) <= 12 && !modelDate(front.date ?? ""),
    force: (front) => ({ ...front, date: "2026-02-30" }),
  },
  {
    name: "date-impossible-month",
    enters: (front) => shapedDate(front.date) && (monthOf(front.date) < 1 || monthOf(front.date) > 12),
    force: (front) => ({ ...front, date: "2026-13-01" }),
  },
]

// The month of a value shaped YYYY-MM-DD (its last two digits before the day), for reach only.
const shapedDate = (value: Field): boolean => value !== null && /^\d{4}-\d{2}-\d{2}$/.test(value)
const monthOf = (value: Field): number => (value === null ? 0 : Number(value.slice(5, 7)))

const constructedFor = (names: ReadonlyArray<string>) =>
  STATES.filter((state) => names.includes(state.name)).map((state) => ({
    name: state.name,
    enters: [state.name],
    build: (generated: Front): Front => state.force(generated),
  }))

// Reach: the states this law declares that the history entered. The driver reports every state,
// so the property keeps only its own.
const reachedWithin = (names: ReadonlyArray<string>) => (_plan: Front, trace: ReadonlyArray<Observation>) =>
  trace.flatMap((observation) =>
    observation.checkpoint === "reach" && names.includes(String(observation.value)) ? [String(observation.value)] : [],
  )

const observed = (trace: ReadonlyArray<Observation>, checkpoint: string): unknown =>
  trace.find((observation) => observation.checkpoint === checkpoint)?.value

const replaced = (trace: ReadonlyArray<Observation>, checkpoint: string, value: unknown): Array<Observation> =>
  trace.map((observation) => (observation.checkpoint === checkpoint ? { checkpoint, value } : observation))

// ---------------------------------------------------------------------------------------------
// Laws. One property per law, with its authority and its limits.

const SLUG_LAW = "frontmatter-slug-from-file-name"
const DRAFT_LAW = "frontmatter-draft"

const slugStates = ["slug-leading-hyphen", "slug-trailing-hyphen", "slug-double-hyphen", "slug-in-directory"]
const draftStates = ["draft-true", "draft-other"]

oracleProperty<Front, Expected>({
  id: SLUG_LAW,
  law: {
    statement:
      "For every path `p`, `slugFromFileName(p)` is `some(s)` exactly when the last segment of `p` is `s` followed by `.md`, where `s` is one or more lower-case ASCII letters, digits and hyphens that does not start with a hyphen; the directories before that segment never change the answer.",
    authority:
      "`src/domain/Page.ts`: \"must be lower case, digits and hyphens, so every slug is a plain URL segment. Anything else is not a page\"; `test/domain/Page.test.ts`: `-leading.md` is rejected; `AGENTS.md` Content: \"The file name is the slug\". Decided under delegation from Christopher Chalcraft (cchalc), 2026-12-19: a trailing hyphen and a double hyphen are valid (`a-`, `a--b`), because the rule names the characters, not the shape; the slug stays ASCII because a plain URL segment is ASCII.",
    limits:
      "Names are drawn from a short alphabet and at most seven characters after the first. Non-ASCII letters are generated only inside names that are rejected. Path separators other than `/` are not generated.",
  },
  histories: {
    arbitrary: frontArb,
    states: slugStates,
    runs: 100,
    fixedSeeds: [1, 2026],
    constructed: constructedFor(slugStates),
    bases: 5,
  },
  model: expectedOf,
  driver,
  reached: reachedWithin(slugStates),
  check: (_plan, trace, expected) => differs("slug", SLUG_LAW, observed(trace, "slug"), expected.slug) ?? pass,
  calibrations: [
    {
      name: "accepts a file name that starts with a hyphen",
      law: SLUG_LAW,
      history: { constructed: "slug-leading-hyphen" },
      corrupt: (trace) => replaced(trace, "slug", "a"),
    },
  ],
  owns: ["src/domain/Page.ts#slugFromFileName"],
})

oracleProperty<Front, Expected>({
  id: DRAFT_LAW,
  law: {
    statement:
      "For every `draft` value, the frontmatter block decodes exactly when the value is the literal string `true` or `false`, and the absent field decodes as absent; `pageFromFrontmatter` marks the page as a draft exactly when the value is `true`.",
    authority:
      "`src/domain/Page.ts` comment: `draft` is the literal \"true\" or \"false\"; `test/domain/Page.test.ts`: \"reads draft only from the literal string true\".",
    limits:
      "The Markdown build's own reading of the value (its quoting and spacing) is outside this law; the driver writes the value in double quotes.",
  },
  histories: {
    arbitrary: frontArb,
    states: draftStates,
    runs: 100,
    fixedSeeds: [1, 2026],
    constructed: constructedFor(draftStates),
    bases: 5,
  },
  model: expectedOf,
  driver,
  reached: reachedWithin(draftStates),
  check: (_plan, trace, expected) => differs("draft", DRAFT_LAW, observed(trace, "draft"), expected.draft) ?? pass,
  calibrations: [
    {
      name: "accepts a draft value that is not the literal true or false",
      law: DRAFT_LAW,
      history: { constructed: "draft-other" },
      corrupt: (trace) => replaced(trace, "draft", { accepted: true, value: "True" }),
    },
  ],
  owns: ["src/domain/Page.ts#PageFrontmatter"],
})

const DATE_LAW = "frontmatter-date"
const dateStates = [
  "date-leap-day",
  "date-leap-century",
  "date-common-century",
  "date-common-year-leap-day",
  "date-impossible-day",
  "date-impossible-month",
]

oracleProperty<Front, Expected>({
  id: DATE_LAW,
  law: {
    statement:
      "For every `date` value, the frontmatter block decodes exactly when the value is YYYY-MM-DD and names a day that exists in the proleptic Gregorian calendar, leap days included; a block without a date decodes with the date absent.",
    authority:
      "`src/domain/Page.ts` comment: \"YYYY-MM-DD, so string order is date order\". Decided under delegation from Christopher Chalcraft (cchalc), 2026-12-19: the value must name a real calendar day, so 2026-02-30, 2026-13-01 and 0000-00-00 are rejected; year 0000 is a leap year, as ISO 8601 has it.",
    limits:
      "Years are the four digits 0000 to 9999, the only years the grammar draws. Dates are checked as written: the law says nothing about which day a date means.",
  },
  histories: {
    arbitrary: frontArb,
    states: dateStates,
    runs: 100,
    fixedSeeds: [1, 2026],
    constructed: constructedFor(dateStates),
    bases: 5,
  },
  model: expectedOf,
  driver,
  reached: reachedWithin(dateStates),
  check: (_plan, trace, expected) => differs("date", DATE_LAW, observed(trace, "date"), expected.date) ?? pass,
  calibrations: [
    {
      name: "accepts a day that does not exist in its month",
      law: DATE_LAW,
      history: { constructed: "date-impossible-day" },
      corrupt: (trace) => replaced(trace, "date", { accepted: true, value: "2026-02-30" }),
    },
  ],
  owns: ["src/domain/Page.ts#PageFrontmatter", "src/domain/Page.ts#isCalendarDate"],
})

const TEXT_LAW = "frontmatter-title-and-summary"
const textStates = ["title-blank", "title-padded", "summary-blank"]

oracleProperty<Front, Expected>({
  id: TEXT_LAW,
  law: {
    statement:
      "For every `title` and every `summary` in a frontmatter block, the block decodes exactly when that field is present and not blank once the white space at each end is removed, and the decoded field is that text with the white space removed.",
    authority:
      "`bombadil/specification.ts`: every page has a non-empty title (`pageTitle.current.length > 0`), and `src/domain/Page.ts` requires both fields. Decided under delegation from Christopher Chalcraft (cchalc), 2026-12-19: a blank title or summary is refused, since an empty `<title>` or `<h1>` is not a page, and the stored text is trimmed.",
    limits:
      "White space is what `String.prototype.trim` removes. The grammar draws spaces, tabs, no-break spaces and em spaces, and no line breaks, which a frontmatter line cannot hold. Text is at most six characters.",
  },
  histories: {
    arbitrary: frontArb,
    states: textStates,
    runs: 100,
    fixedSeeds: [1, 2026],
    constructed: constructedFor(textStates),
    bases: 5,
  },
  model: expectedOf,
  driver,
  reached: reachedWithin(textStates),
  check: (_plan, trace, expected) =>
    differs("title", TEXT_LAW, observed(trace, "title"), expected.title) ??
    differs("summary", TEXT_LAW, observed(trace, "summary"), expected.summary) ??
    pass,
  calibrations: [
    {
      name: "accepts a blank title",
      law: TEXT_LAW,
      history: { constructed: "title-blank" },
      corrupt: (trace) => replaced(trace, "title", { accepted: true, value: "   " }),
    },
    {
      name: "keeps the white space around a title",
      law: TEXT_LAW,
      history: { constructed: "title-padded" },
      corrupt: (trace) => replaced(trace, "title", { accepted: true, value: " a " }),
    },
  ],
  owns: ["src/domain/Page.ts#PageFrontmatter"],
})

const TAGS_LAW = "frontmatter-tags"
const tagStates = ["tags-duplicate", "tags-bracketed", "tags-case-variant"]

// The entries of a tag list, split and trimmed with the empty ones dropped, and no more: the wrong
// answer that the calibrations feed in (repeats kept, brackets kept).
const entriesOf = (raw: Field): ReadonlyArray<string> =>
  raw === null ? [] : raw.split(",").map((tag) => tag.trim()).filter((tag) => tag !== "")

oracleProperty<Front, Expected>({
  id: TAGS_LAW,
  law: {
    statement:
      "For every tags string, `parseTags` returns the comma-separated entries of the string, each trimmed, with the empty entries dropped and each repeated entry kept at its first place only, in the order written and case-sensitively; a value that begins with `[` and ends with `]` has those two brackets removed first.",
    authority:
      "`src/domain/Page.ts` comment: `tags` is a comma-separated list; `test/domain/Page.test.ts`: \"splits on commas, trims and drops empty entries\". Decided under delegation from Christopher Chalcraft (cchalc), 2026-12-19: a repeated tag is kept once, at its first place; tags are case-sensitive, with no folding (`SEO` and `seo` are two tags). Also decided under delegation, 2026-12-19: one pair of surrounding square brackets is the YAML flow form that eight files in `content/` write (`tags: [seo, content]`), so it is removed, not read as part of the first and last tag.",
    limits:
      "Tags are drawn from the same short alphabet as the other fields, so a tag is at most six characters. Brackets are removed only as a surrounding pair; a bracket inside a tag is text. Nothing on the site displays tags yet.",
  },
  histories: {
    arbitrary: frontArb,
    states: tagStates,
    runs: 100,
    fixedSeeds: [1, 2026],
    constructed: constructedFor(tagStates),
    bases: 5,
  },
  model: expectedOf,
  driver,
  reached: reachedWithin(tagStates),
  check: (_plan, trace, expected) => differs("tags", TAGS_LAW, observed(trace, "tags"), expected.tags) ?? pass,
  calibrations: [
    {
      name: "keeps a repeated tag",
      law: TAGS_LAW,
      history: { constructed: "tags-duplicate" },
      corrupt: (trace, plan) => replaced(trace, "tags", entriesOf(plan.tags)),
    },
    {
      name: "keeps the brackets around a tag list",
      law: TAGS_LAW,
      history: { constructed: "tags-bracketed" },
      corrupt: (trace, plan) => replaced(trace, "tags", entriesOf(plan.tags)),
    },
  ],
  owns: ["src/domain/Page.ts#parseTags"],
})

const PAGE_LAW = "frontmatter-page"
const pageStates = ["page-built", "draft-true", "tags-bracketed", "tags-duplicate", "title-padded"]

oracleProperty<Front, Expected>({
  id: PAGE_LAW,
  law: {
    statement:
      "For every slug and every frontmatter block that decodes, `pageFromFrontmatter(slug, fields)` gives the page with that slug, the decoded title and summary, the decoded date (absent when the block has none), the tags that `parseTags` gives for the tags field, and `draft` true exactly when the draft field is `true`; a file whose name gives no slug, or whose block does not decode, gives no page.",
    authority:
      "`src/domain/Page.ts`: the `Page` record and \"Anything else is not a page\" on the slug; `src/content/Content.ts`: each file becomes an entry from its slug and its decoded frontmatter, so `pageFromFrontmatter` is called only on a decoded block.",
    limits:
      "The driver decodes with the schema the build uses and calls `pageFromFrontmatter` only on a decoded value, as `Content.ts` does. Loading the content directory, and the order of pages, are outside this law.",
  },
  histories: {
    arbitrary: frontArb,
    states: pageStates,
    runs: 100,
    fixedSeeds: [1, 2026],
    constructed: constructedFor(pageStates),
    bases: 5,
  },
  model: expectedOf,
  driver,
  reached: reachedWithin(pageStates),
  check: (_plan, trace, expected) => differs("page", PAGE_LAW, observed(trace, "page"), expected.page) ?? pass,
  calibrations: [
    {
      name: "reports a page without a draft flag as a draft",
      law: PAGE_LAW,
      history: { constructed: "page-built" },
      corrupt: (trace, plan) => {
        const page = modelPage(plan)
        return page === null ? undefined : replaced(trace, "page", { ...page, draft: !page.draft })
      },
    },
    {
      name: "keeps the white space around a title",
      law: PAGE_LAW,
      history: { constructed: "page-built" },
      corrupt: (trace, plan) => {
        const page = modelPage(plan)
        return page === null ? undefined : replaced(trace, "page", { ...page, title: ` ${page.title} ` })
      },
    },
  ],
  owns: ["src/domain/Page.ts#pageFromFrontmatter"],
})

const BUILD_LAW = "frontmatter-build-accepts"
const buildStates = ["build-unknown-field", "title-blank", "date-impossible-day"]

oracleProperty<Front, Expected>({
  id: BUILD_LAW,
  law: {
    statement:
      "For every Markdown file whose frontmatter block is `key: \"value\"` lines, the Markdown build accepts the file exactly when the block names no field that PageFrontmatter does not declare, and PageFrontmatter decodes the fields the block gives.",
    authority:
      "`src/domain/Page.ts`: \"The Markdown plugin checks the block against this struct ... A field the struct does not know fails the build\"; `vite.config.ts`: \"Frontmatter is checked against PageFrontmatter\".",
    limits:
      "The driver writes every value in double quotes, so the plugin's reading of unquoted values, escapes and single quotes is outside this law. Blocks with a missing or repeated key are not generated.",
  },
  histories: {
    arbitrary: frontArb,
    states: buildStates,
    runs: 100,
    fixedSeeds: [1, 2026],
    constructed: constructedFor(buildStates),
    bases: 5,
  },
  model: expectedOf,
  driver,
  reached: reachedWithin(buildStates),
  check: (_plan, trace, expected) => differs("build", BUILD_LAW, observed(trace, "build"), expected.build) ?? pass,
  calibrations: [
    {
      name: "accepts a file with a field the struct does not declare",
      law: BUILD_LAW,
      history: { constructed: "build-unknown-field" },
      corrupt: (trace) => replaced(trace, "build", true),
    },
    {
      name: "accepts a file with a blank title",
      law: BUILD_LAW,
      history: { constructed: "title-blank" },
      corrupt: (trace) => replaced(trace, "build", true),
    },
  ],
  owns: ["src/domain/Page.ts#PageFrontmatter"],
})
