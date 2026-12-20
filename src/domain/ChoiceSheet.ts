import { Option, Schema } from "effect"
import { Areas, type Initiative, StrictDecode } from "#domain/Project"

// The client's answers on the choose screen: one choice and one optional note per initiative. The
// sheet lives in the browser (the URL hash and local storage) and travels as a string, so a client
// can share it, and the export script can read it. No server holds it.

export const Choices = ["proceed", "not-now", "discuss"] as const
export const Choice = Schema.Literals(Choices)
export type Choice = typeof Choice.Type

// The most a note may hold, in characters. Longer text is cut, never refused in the UI.
export const NOTE_LIMIT = 500

const Kebab = Schema.String.check(Schema.isPattern(/^[a-z0-9]+(?:-[a-z0-9]+)*$/))

export const Entry = Schema.Struct({
  choice: Schema.optionalKey(Choice),
  note: Schema.optionalKey(Schema.String.check(Schema.isMaxLength(NOTE_LIMIT)))
})
export type Entry = typeof Entry.Type

export const Sheet = Schema.Struct({
  version: Schema.Literal(1),
  entries: Schema.Record(Kebab, Entry)
})
export type Sheet = typeof Sheet.Type

// ---------------------------------------------------------------------------------------------------
// Operations. Each returns a new sheet; an entry with neither a choice nor a note is removed, so a
// sheet holds only the answers that were given.
// ---------------------------------------------------------------------------------------------------

export const empty = (): Sheet => ({ version: 1, entries: {} })

export const reset = (): Sheet => empty()

// The longest prefix of the text, in whole characters, whose UTF-16 length is within the limit. The
// schema counts UTF-16 units, so a cut never splits a surrogate pair.
const capText = (text: string, limit: number): string => {
  let out = ""
  for (const character of text) {
    if (out.length + character.length > limit) break
    out += character
  }
  return out
}

const withEntry = (sheet: Sheet, id: string, entry: Entry): Sheet => {
  const entries: Record<string, Entry> = { ...sheet.entries }
  if (entry.choice === undefined && entry.note === undefined) delete entries[id]
  else entries[id] = entry
  return { version: 1, entries }
}

const entryOf = (choice: Choice | undefined, note: string | undefined): Entry => ({
  ...(choice === undefined ? {} : { choice }),
  ...(note === undefined ? {} : { note })
})

export const set = (sheet: Sheet, id: string, choice: Choice): Sheet =>
  withEntry(sheet, id, entryOf(choice, sheet.entries[id]?.note))

// Removes the answer and keeps the note.
export const clear = (sheet: Sheet, id: string): Sheet =>
  withEntry(sheet, id, entryOf(undefined, sheet.entries[id]?.note))

// Trims the text and caps it at NOTE_LIMIT. Blank text removes the note and keeps the choice.
export const note = (sheet: Sheet, id: string, text: string): Sheet => {
  const kept = capText(text.trim(), NOTE_LIMIT).trimEnd()
  return withEntry(sheet, id, entryOf(sheet.entries[id]?.choice, kept === "" ? undefined : kept))
}

// ---------------------------------------------------------------------------------------------------
// The share string: "v1." then the base64url of the sheet's JSON. Entries are written in id order, so
// one sheet has one string.
// ---------------------------------------------------------------------------------------------------

const toBase64Url = (bytes: Uint8Array): string => {
  let binary = ""
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")
}

const fromBase64Url = (text: string): Uint8Array | undefined => {
  if (!/^[A-Za-z0-9_-]*$/.test(text) || text.length % 4 === 1) return undefined
  const padded = text.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (text.length % 4)) % 4)
  try {
    return Uint8Array.from(atob(padded), (character) => character.charCodeAt(0))
  } catch {
    return undefined
  }
}

export const encode = (sheet: Sheet): string => {
  const entries: Record<string, Entry> = {}
  for (const id of Object.keys(sheet.entries).sort()) {
    const entry = sheet.entries[id]
    if (entry !== undefined && (entry.choice !== undefined || entry.note !== undefined)) entries[id] = entry
  }
  return `v1.${toBase64Url(new TextEncoder().encode(JSON.stringify({ version: 1, entries })))}`
}

// Drops entries with no answer, and ids the catalogue does not name when one is given.
const prune = (sheet: Sheet, catalogue: ReadonlyArray<string> | undefined): Sheet => {
  const known = catalogue === undefined ? undefined : new Set(catalogue)
  const entries: Record<string, Entry> = {}
  for (const [id, entry] of Object.entries(sheet.entries)) {
    if (known !== undefined && !known.has(id)) continue
    if (entry.choice === undefined && entry.note === undefined) continue
    entries[id] = entry
  }
  return { version: 1, entries }
}

// Nothing or a valid sheet, never a throw: a hand-edited or old link is simply ignored.
export const decode = (text: string, catalogue?: ReadonlyArray<string>): Option.Option<Sheet> => {
  if (!text.startsWith("v1.")) return Option.none()
  const bytes = fromBase64Url(text.slice(3))
  if (bytes === undefined) return Option.none()
  let json: unknown
  try {
    json = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes))
  } catch {
    return Option.none()
  }
  return Option.map(Schema.decodeUnknownOption(Sheet)(json, StrictDecode), (sheet) => prune(sheet, catalogue))
}

// The JSON schema of the export file, for anyone who reads it outside the site.
export const sheetJsonSchema = () => Schema.toJsonSchemaDocument(Sheet)

// ---------------------------------------------------------------------------------------------------
// Export and the technical-problem link
// ---------------------------------------------------------------------------------------------------

const ANSWER: Record<Choice, string> = {
  proceed: "Go ahead",
  "not-now": "Not now",
  discuss: "Talk it through first"
}

const AREA_HEADING: Record<(typeof Areas)[number], string> = { marketing: "Marketing", operations: "Operations" }

const oneLine = (text: string): string => text.replace(/\s+/g, " ").trim()

// The sheet as Markdown: one line per initiative, grouped by area, with the client's note under it.
// Initiatives come in the order given, so the same sheet and catalogue always give the same text.
export const toMarkdown = (sheet: Sheet, initiatives: ReadonlyArray<Initiative>): string => {
  const lines = ["# Project room choices", "", "One line per initiative. Notes are the client's own words.", ""]
  for (const area of Areas) {
    const items = initiatives.filter((item) => item.area === area)
    if (items.length === 0) continue
    lines.push(`## ${AREA_HEADING[area]}`, "")
    for (const item of items) {
      const entry = sheet.entries[item.id]
      const answer = entry?.choice === undefined ? "No answer yet" : ANSWER[entry.choice]
      lines.push(`- **${oneLine(item.title)}**: ${answer}`)
      if (entry?.note !== undefined) lines.push(`  - Note: ${oneLine(entry.note)}`)
    }
    lines.push("")
  }
  return lines.join("\n").trimEnd() + "\n"
}

export const ISSUE_URL = "https://github.com/cchalc/holms-mechanical/issues/new"
const TITLE_LIMIT = 100
const PATH_LIMIT = 80

// A GitHub issue form for a technical problem on one page. The link carries the page path and a title
// the reader wrote, never a note, a choice or anything else from the sheet. The label is the triage
// label, so the issue is triaged like any other.
export const issueUrl = ({ path, title }: { readonly path: string; readonly title?: string | undefined }): string => {
  const page = /^\/[a-z0-9/-]*$/.test(path) && path.length <= PATH_LIMIT ? path : "/project"
  const words = (title ?? "").replace(/\s+/g, " ").trim()
  const headline = capText(words === "" ? `Technical problem on ${page}` : words, TITLE_LIMIT)
  const body = `Page: ${page}\n\nWhat happened:\n\nWhat you expected:\n`
  return `${ISSUE_URL}?${new URLSearchParams({ labels: "needs-triage", title: headline, body }).toString()}`
}
