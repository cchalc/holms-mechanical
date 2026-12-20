import { Schema } from "effect"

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
