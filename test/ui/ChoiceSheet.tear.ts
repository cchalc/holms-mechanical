// tear model test for the choose screen. A seeded sequence of choices, notes, resets and reloads is
// applied to the ChoiceSheet component (a Story: its update, with the Commands resolved by the test),
// and after each step three things must agree with a plain Map model of the answers:
//   - the component's Model,
//   - the share code the component last wrote (decoded), i.e. the URL hash,
//   - the value the component last stored in key-value storage.
//
// Run under Bun by `just test-tear`. The component imports no content, so no Vite loader is needed.
import { ChoiceMessage, ChoiceSheet, LoadChoices, SaveChoices } from "#components/project/ChoiceSheetView"
import * as Sheet from "#domain/ChoiceSheet"
import type { Initiative } from "#domain/Project"
import { choice, expect, host, test, type Choice } from "@anomaly/tear/mbt"
import { Option } from "effect"
import { Story } from "effect/ui/testing"

const initiatives: ReadonlyArray<Initiative> = [
  { id: "mkt-reels", area: "marketing", title: "Three short Reels a week", pitch: "Clips from real inspections.", source: "content-calendar" },
  { id: "ops-cvse-board", area: "operations", title: "A board for the CVSE jobs", pitch: "One board for the jobs by hand.", source: "automation-roadmap", tier: 1 }
]
const ids = initiatives.map((item) => item.id)

// The steps the generator may take.
type Step =
  | { readonly kind: "set"; readonly id: string; readonly choice: "proceed" | "not-now" | "discuss" }
  | { readonly kind: "clear"; readonly id: string }
  | { readonly kind: "note"; readonly id: string; readonly text: string }
  | { readonly kind: "reset" }
  | { readonly kind: "reloadHash" }
  | { readonly kind: "reloadStorage" }

// The plain model: each initiative's answer and note. Its rules are written out here, not taken from
// the domain module, so the check is independent of the code it tests.
type Answer = { choice?: Choice; note?: string }
type Oracle = Record<string, Answer>

const capped = (text: string): string => {
  let out = ""
  for (const character of text) {
    if (out.length + character.length > 500) break
    out += character
  }
  return out
}

const applyStep = (model: Oracle, step: Step): Oracle => {
  if (step.kind === "reset") return {}
  if (step.kind === "reloadHash" || step.kind === "reloadStorage") return model
  const next: Oracle = { ...model }
  const entry: Answer = { ...next[step.id] }
  if (step.kind === "set") entry.choice = step.choice
  if (step.kind === "clear") delete entry.choice
  if (step.kind === "note") {
    const text = capped(step.text.trim()).replace(/\s+$/, "")
    if (text === "") delete entry.note
    else entry.note = text
  }
  if (entry.choice === undefined && entry.note === undefined) delete next[step.id]
  else next[step.id] = entry
  return next
}

// The oracle as a Sheet, so the domain's encoding can compare it with what the component holds.
const sheetOf = (model: Oracle): Sheet.Sheet => {
  let sheet = Sheet.empty()
  for (const id of Object.keys(model).sort()) {
    const entry = model[id]!
    if (entry.choice !== undefined) sheet = Sheet.set(sheet, id, entry.choice)
    if (entry.note !== undefined) sheet = Sheet.note(sheet, id, entry.note)
  }
  return sheet
}

const sheetFromCode = (code: string): Sheet.Sheet =>
  Option.getOrElse(Sheet.decode(code, ids), () => Sheet.empty())

// The cursor the host drives: the current Story, replaced by each reload.
interface Cell {
  story: ReturnType<typeof Story.start<typeof ChoiceSheet>>
  // The share code the component last wrote, which is the URL hash, and the stored value. "" is none.
  code: string
  stored: string
}

// Plays the Command the component issued, the way the browser would: the save writes the store and the hash.
const settleSave = (cell: Cell): void => {
  const pending = cell.story.pending
  if (pending.length === 0) return
  const args = pending[0]!.command.args as { readonly code: string }
  cell.code = args.code
  cell.stored = cell.code
  cell.story.expectExact(SaveChoices).resolve(SaveChoices, undefined as never)
}

const startFrom = (cell: Cell, link: string | null): void => {
  cell.story = Story.start(ChoiceSheet, { initiatives })
  cell.story.expectExact(LoadChoices).resolve(LoadChoices, ChoiceMessage.Loaded({ link, saved: cell.stored === "" ? null : cell.stored }))
  if (cell.story.pending.length > 0) settleSave(cell)
  // A differing link asks first: the model's ask is answered by keeping the link, as a reader who wants
  // what the URL holds would, so the check sees the replaced sheet.
  if (cell.story.model.ask !== null) cell.story.send(ChoiceMessage.AcceptedLink())
  if (cell.story.pending.length > 0) settleSave(cell)
}

const sheetOfLink = (code: string) => (code === "" ? null : code)

const applyToCell = (cell: Cell, step: Step): void => {
  const s = cell.story
  switch (step.kind) {
    case "set":
      s.send(ChoiceMessage.PickedChoice({ id: step.id, choice: step.choice }))
      settleSave(cell)
      return
    case "clear":
      s.send(ChoiceMessage.ClearedChoice({ id: step.id }))
      settleSave(cell)
      return
    case "note":
      s.send(ChoiceMessage.UpdatedNote({ id: step.id, text: step.text }))
      settleSave(cell)
      return
    case "reset":
      s.send(ChoiceMessage.RequestedReset())
      s.send(ChoiceMessage.ConfirmedReset())
      settleSave(cell)
      return
    case "reloadHash":
      startFrom(cell, sheetOfLink(cell.code))
      return
    case "reloadStorage":
      startFrom(cell, null)
      return
  }
}

const newCell = (): Cell => {
  const cell: Cell = { story: Story.start(ChoiceSheet, { initiatives }), code: "", stored: "" }
  cell.story.expectExact(LoadChoices).resolve(LoadChoices, ChoiceMessage.Loaded({ link: null, saved: null }))
  return cell
}

interface World {
  readonly oracle: Oracle
}

export default test<Step, World, { screen: { open: () => Cell; act: (cell: Cell, step: Step) => null; observe: (cell: Cell) => { sheet: string; code: string; stored: string } } }>({
  id: "choose-screen",
  maxSteps: 12,
  hosts: {
    screen: host({
      open: () => newCell(),
      act: (cell, step) => {
        applyToCell(cell, step)
        return null
      },
      observe: (cell) => ({ sheet: Sheet.encode(cell.story.model.sheet), code: cell.code, stored: cell.stored })
    })
  },
  state: () => ({ oracle: {} }),
  choices: (): Choice<Step>[] => [
    choice<Step>({ kind: "set", id: "mkt-reels", choice: "proceed" }),
    choice<Step>({ kind: "set", id: "mkt-reels", choice: "not-now" }),
    choice<Step>({ kind: "set", id: "ops-cvse-board", choice: "discuss" }),
    choice<Step>({ kind: "clear", id: "mkt-reels" }),
    choice<Step>({ kind: "clear", id: "ops-cvse-board" }),
    choice<Step>({ kind: "note", id: "mkt-reels", text: "Derby week" }),
    choice<Step>({ kind: "note", id: "mkt-reels", text: "  padded  " }),
    choice<Step>({ kind: "note", id: "ops-cvse-board", text: "Call me " }),
    choice<Step>({ kind: "note", id: "ops-cvse-board", text: "" }),
    choice<Step>({ kind: "note", id: "mkt-reels", text: "x".repeat(600) }),
    choice<Step>({ kind: "note", id: "ops-cvse-board", text: "naive 🙂 note" }),
    choice<Step>({ kind: "reset" }),
    choice<Step>({ kind: "reloadHash" }),
    choice<Step>({ kind: "reloadStorage" })
  ],
  act(w, step) {
    w.state.oracle = applyStep(w.state.oracle, step)
    w.hosts.screen.send(step)
  },
  check(w) {
    const seen = w.snapshots.screen
    const want = sheetOf(w.state.oracle)
    const wantCode = Object.keys(w.state.oracle).length === 0 ? "" : Sheet.encode(want)
    // The model is the oracle's sheet.
    expect(seen.sheet, "model-matches-oracle").toEqual(Sheet.encode(want))
    // The hash the component wrote decodes to the same sheet, and an empty sheet has no hash.
    expect(seen.code === "" ? "" : Sheet.encode(sheetFromCode(seen.code)), "hash-decodes-to-oracle").toEqual(
      wantCode === "" ? "" : Sheet.encode(want)
    )
    // The stored value is the same share code, so a reload from storage shows the same sheet.
    expect(seen.stored, "stored-matches-hash").toEqual(seen.code)
    expect(seen.stored === "" ? "" : Sheet.encode(sheetFromCode(seen.stored)), "stored-decodes-to-oracle").toEqual(
      wantCode === "" ? "" : Sheet.encode(want)
    )
  }
})
