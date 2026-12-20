import { describe, expect } from "vitest"
import { gen, property } from "@anomaly/tear/pbt"
import { propTest } from "@anomaly/tear/pbt/vitest"
import { Option, Schema } from "effect"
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
  type Sheet,
  Sheet as SheetSchema,
  set
} from "#domain/ChoiceSheet"

// Ids are drawn from a small set, so the same initiative is set, cleared and annotated again and again.
const ids = ["mkt-reels", "ops-cvse-board", "camp-keep-moving"]
const choice = gen.constantFrom<"proceed" | "not-now" | "discuss">("proceed", "not-now", "discuss")
const text = gen.array(gen.constantFrom("a", " ", "é", "\n", "x"), { maxLength: 12 }).map((chars) => chars.join(""))

type Op = { readonly op: "set" | "clear" | "note" | "reset"; readonly id: string; readonly choice: "proceed" | "not-now" | "discuss"; readonly text: string }

const op = gen
  .tuple(gen.constantFrom("set", "set", "clear", "note", "note", "reset"), gen.constantFrom(...ids), choice, text)
  .map(([kind, id, picked, words]) => ({ op: kind, id, choice: picked, text: words }) as Op)

// A sheet reached by applying a random run of the public operations to the empty sheet.
const sheetGen = gen.array(op, { maxLength: 8 }).map((ops) =>
  ops.reduce<Sheet>((sheet, step) => {
    switch (step.op) {
      case "set":
        return set(sheet, step.id, step.choice)
      case "clear":
        return clear(sheet, step.id)
      case "note":
        return note(sheet, step.id, step.text)
      case "reset":
        return reset()
    }
  }, empty())
)

describe("ChoiceSheet (properties)", () => {
  propTest(
    "decode(encode(sheet)) gives back the same sheet",
    property(sheetGen, (sheet) => {
      expect(decode(encode(sheet)), "round-trip").toEqual(Option.some(sheet))
    })
  )

  propTest(
    "decoding any string gives nothing, or a valid sheet",
    property(gen.array(gen.constantFrom("v", "1", ".", "e", "3", "0", "-", "_", "{", "}", "a"), { maxLength: 24 }).map((c) => c.join("")), (raw) => {
      const decoded = decode(`v1.${raw}`)
      if (Option.isSome(decoded)) {
        expect(Option.isSome(Schema.decodeUnknownOption(SheetSchema)(decoded.value)), "decoded-is-valid").toBe(true)
      }
    })
  )

  propTest(
    "a note is never longer than the limit, however long the text",
    property(text, gen.int(0, 3), (words, repeat) => {
      const long = words.repeat(repeat * 200 + 1)
      const stored = note(empty(), "mkt-reels", long).entries["mkt-reels"]?.note ?? ""
      expect(stored.length <= NOTE_LIMIT, "note-capped").toBe(true)
    })
  )

  propTest(
    "every issue link is a new GitHub issue on the repo, and stays under the length cap",
    property(gen.array(gen.constantFrom("/project", "/project/choose", "/project/x y", "/", "\u{1F600}"), { maxLength: 3 }), text, (paths, title) => {
      const url = issueUrl({ path: paths.join(""), title })
      expect(url.startsWith(`${ISSUE_URL}?`), "issue-url-prefix").toBe(true)
      expect(url.length <= 2000, "issue-url-capped").toBe(true)
    })
  )
})
