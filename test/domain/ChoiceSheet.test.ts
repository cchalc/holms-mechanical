import { describe, expect, it } from "vitest"
import { Option } from "effect"
import {
  clear,
  decode,
  empty,
  encode,
  ISSUE_URL,
  issueUrl,
  NOTE_LIMIT,
  note,
  reset,
  set,
  toMarkdown
} from "#domain/ChoiceSheet"

const initiatives = [
  { id: "mkt-reels", area: "marketing", title: "Reels from real inspections", pitch: "Show the work.", tier: 1, source: "content-calendar" },
  { id: "ops-cvse-board", area: "operations", title: "CVSE compliance calendar", pitch: "Due dates per unit.", tier: 1, source: "use-cases-fleet" }
] as const

describe("ChoiceSheet operations", () => {
  it("sets, clears and annotates one initiative at a time, and leaves the others alone", () => {
    const sheet = set(set(empty(), "mkt-reels", "proceed"), "ops-cvse-board", "discuss")
    expect(sheet.entries["mkt-reels"]).toEqual({ choice: "proceed" })
    const cleared = clear(note(sheet, "mkt-reels", "  Film on Fridays.  "), "mkt-reels")
    expect(cleared.entries["mkt-reels"]).toEqual({ note: "Film on Fridays." })
    expect(cleared.entries["ops-cvse-board"]).toEqual({ choice: "discuss" })
  })

  it("drops an entry once it has neither a choice nor a note", () => {
    const sheet = set(empty(), "mkt-reels", "not-now")
    expect(clear(sheet, "mkt-reels").entries).toEqual({})
    expect(note(sheet, "mkt-reels", "").entries["mkt-reels"]).toEqual({ choice: "not-now" })
  })

  it("cuts a note to the limit, and reset empties the sheet", () => {
    const long = note(empty(), "mkt-reels", "x".repeat(NOTE_LIMIT + 40))
    expect(long.entries["mkt-reels"]?.note?.length).toBe(NOTE_LIMIT)
    expect(reset()).toEqual(empty())
  })
})

describe("ChoiceSheet encode and decode", () => {
  it("round-trips a sheet through the share string", () => {
    const sheet = note(set(set(empty(), "mkt-reels", "proceed"), "ops-cvse-board", "not-now"), "ops-cvse-board", "Next year.")
    const text = encode(sheet)
    expect(text.startsWith("v1.")).toBe(true)
    expect(decode(text)).toEqual(Option.some(sheet))
  })

  it("refuses text that is not a sheet", () => {
    expect(Option.isNone(decode(""))).toBe(true)
    expect(Option.isNone(decode("v2.e30"))).toBe(true)
    expect(Option.isNone(decode("v1.!!!"))).toBe(true)
    const wrongVersion = "v1." + Buffer.from('{"version":2,"entries":{}}').toString("base64url")
    expect(Option.isNone(decode(wrongVersion))).toBe(true)
    const extraKey = "v1." + Buffer.from('{"version":1,"entries":{},"author":"x"}').toString("base64url")
    expect(Option.isNone(decode(extraKey))).toBe(true)
  })

  it("refuses a __proto__ key, or any key the sheet does not name, even when it is the only oddity", () => {
    const protoTop = "v1." + Buffer.from('{"__proto__":{"x":1},"version":1,"entries":{}}').toString("base64url")
    expect(Option.isNone(decode(protoTop))).toBe(true)
    const protoEntry = "v1." + Buffer.from('{"version":1,"entries":{"__proto__":{"choice":"proceed"}}}').toString("base64url")
    expect(Option.isNone(decode(protoEntry))).toBe(true)
    const extraEntryKey = "v1." + Buffer.from('{"version":1,"entries":{"mkt-reels":{"choice":"proceed","author":"x"}}}').toString("base64url")
    expect(Option.isNone(decode(extraEntryKey))).toBe(true)
  })

  it("drops ids the catalogue does not name", () => {
    const text = encode(set(set(empty(), "mkt-reels", "proceed"), "retired-idea", "proceed"))
    expect(decode(text, ["mkt-reels"])).toEqual(Option.some(set(empty(), "mkt-reels", "proceed")))
  })
})

describe("toMarkdown", () => {
  it("lists every initiative with its answer, and the note under it", () => {
    const sheet = note(set(empty(), "mkt-reels", "proceed"), "mkt-reels", "Start in January.")
    const markdown = toMarkdown(sheet, initiatives)
    expect(markdown).toContain("Reels from real inspections")
    expect(markdown).toContain("Go ahead")
    expect(markdown).toContain("Start in January.")
    expect(markdown).toContain("CVSE compliance calendar")
    expect(markdown).toContain("No answer yet")
  })
})

describe("note cap and issue link (edge cases)", () => {
  it("does not leave a trailing space where the cap cut the text", () => {
    const stored = note(empty(), "mkt-reels", "a".repeat(499) + " b").entries["mkt-reels"]?.note
    expect(stored).toBe("a".repeat(499))
  })

  it("cuts a long title to 100 characters, and a path with a query never reaches the link", () => {
    const url = issueUrl({ path: "/x?note=secret", title: "t".repeat(300) })
    expect(new URL(url).searchParams.get("title")?.length).toBe(100)
    expect(url).not.toContain("secret")
    expect(new URL(url).searchParams.get("body")).toContain("/project")
  })
})

describe("issueUrl", () => {
  it("opens a new GitHub issue for the page, with the triage label, and no notes", () => {
    const url = issueUrl({ path: "/project/choose" })
    expect(url.startsWith(`${ISSUE_URL}?`)).toBe(true)
    const params = new URL(url).searchParams
    expect(params.get("labels")).toBe("needs-triage")
    expect(params.get("body")).toContain("/project/choose")
  })
})
