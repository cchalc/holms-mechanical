// tear model test for the choose screen. Seeded sequences of answers, notes, resets, reloads, storage
// clears, links from other sheets (accepted or declined) and bad hashes are applied to the ChoiceSheet
// component (a Story, with its Commands and its load played by the test). After each step, four things
// must agree with a plain Map model of the answers:
//   - the component's Model,
//   - the URL hash the component left (decoded),
//   - the value the component left in key-value storage (decoded).
// The hash and the stored value are kept as separate fields: the test plays the browser, and a save
// writes both only because the component issued the save.
//
// Run under Bun by `just test-tear`. The component imports no content, so no Vite loader is needed.
import { ChoiceMessage, ChoiceSheet, SaveChoices } from "#components/project/ChoiceSheetView"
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

type Decision = "accept" | "decline"
type Which = "A" | "B"

// The steps the generator may take.
type Step =
  | { readonly kind: "set"; readonly id: string; readonly choice: "proceed" | "not-now" | "discuss" }
  | { readonly kind: "clear"; readonly id: string }
  | { readonly kind: "note"; readonly id: string; readonly text: string }
  | { readonly kind: "reset" }
  | { readonly kind: "reloadHash" }
  | { readonly kind: "reloadStorage" }
  | { readonly kind: "clearStorageThenReload" }
  | { readonly kind: "openLink"; readonly which: Which; readonly decision: Decision }
  | { readonly kind: "badHash" }

// The plain model: each initiative's answer and note. Its rules are written out here, not taken from
// the domain module, so the check is independent of the code it tests.
type Answer = { choice?: "proceed" | "not-now" | "discuss"; note?: string }
type Oracle = Record<string, Answer>

// Two other people's sheets a link can carry.
const OTHERS: Record<Which, Oracle> = {
  A: { "mkt-reels": { choice: "discuss" } },
  B: { "ops-cvse-board": { choice: "proceed", note: "Call me" }, "mkt-reels": { choice: "not-now" } }
}

const capped = (text: string): string => {
  let out = ""
  for (const character of text) {
    if (out.length + character.length > 500) break
    out += character
  }
  return out
}

const sheetOf = (model: Oracle): Sheet.Sheet => {
  let sheet = Sheet.empty()
  for (const id of Object.keys(model).sort()) {
    const entry = model[id]!
    if (entry.choice !== undefined) sheet = Sheet.set(sheet, id, entry.choice)
    if (entry.note !== undefined) sheet = Sheet.note(sheet, id, entry.note)
  }
  return sheet
}

const codeOf = (model: Oracle): string => (Object.keys(model).length === 0 ? "" : Sheet.encode(sheetOf(model)))

const sheetFromCode = (code: string): Sheet.Sheet => Option.getOrElse(Sheet.decode(code, ids), () => Sheet.empty())

const applyStep = (model: Oracle, step: Step): Oracle => {
  switch (step.kind) {
    case "reset":
      return {}
    case "reloadHash":
    case "reloadStorage":
    case "clearStorageThenReload":
    case "badHash":
      return model
    case "openLink": {
      const other = OTHERS[step.which]
      // A saved sheet that differs from the link is kept unless the reader accepts the link.
      const differs = codeOf(model) !== "" && codeOf(model) !== codeOf(other)
      if (differs && step.decision === "decline") return model
      return JSON.parse(JSON.stringify(other)) as Oracle
    }
    default: {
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
  }
}

// What the browser holds after the component's last save: the URL hash, and local storage.
interface Cell {
  story: ReturnType<typeof Story.start<typeof ChoiceSheet>>
  hash: string
  store: string
}

// The browser's effect of a save: the hash and the stored value both take the code ("" clears both).
const browserSaves = (cell: Cell, code: string): void => {
  cell.hash = code
  cell.store = code
}

// Settles the one save the component issued, if it issued one.
const settleSave = (cell: Cell): void => {
  const pending = cell.story.pending
  if (pending.length === 0) return
  const code = (pending[0]!.command.args as { readonly code: string }).code
  cell.story.expectExact(SaveChoices).resolve(SaveChoices, undefined as never)
  browserSaves(cell, code)
}

// A mount of the screen: the load reports what the browser holds, and a differing link is answered with the
// given decision. Every mount settles the save it causes, so the state after each step is settled.
const mount = (cell: Cell, link: string | null, decision: Decision | null): void => {
  // The browser opened this hash: it is in the address bar until the screen rewrites it.
  if (link !== null) cell.hash = link
  cell.story = Story.start(ChoiceSheet, { initiatives })
  cell.story.send(ChoiceMessage.Loaded({ link, saved: cell.store === "" ? null : cell.store }))
  if (cell.story.model.ask !== null) {
    if (decision === null) throw new Error("a differing link needs a decision")
    cell.story.send(decision === "accept" ? ChoiceMessage.AcceptedLink() : ChoiceMessage.KeptSaved())
  }
  settleSave(cell)
}

const newCell = (): Cell => {
  const cell: Cell = { story: Story.start(ChoiceSheet, { initiatives }), hash: "", store: "" }
  cell.story.send(ChoiceMessage.Loaded({ link: null, saved: null }))
  return cell
}

const applyToCell = (cell: Cell, step: Step): void => {
  switch (step.kind) {
    case "set":
      cell.story.send(ChoiceMessage.PickedChoice({ id: step.id, choice: step.choice }))
      return settleSave(cell)
    case "clear":
      cell.story.send(ChoiceMessage.ClearedChoice({ id: step.id }))
      return settleSave(cell)
    case "note":
      cell.story.send(ChoiceMessage.UpdatedNote({ id: step.id, text: step.text }))
      return settleSave(cell)
    case "reset":
      cell.story.send(ChoiceMessage.RequestedReset())
      cell.story.send(ChoiceMessage.ConfirmedReset())
      return settleSave(cell)
    case "reloadHash":
      return mount(cell, cell.hash === "" ? null : cell.hash, null)
    case "reloadStorage":
      return mount(cell, null, null)
    case "clearStorageThenReload":
      // Another tab clears local storage; this page then loads again with the hash it still holds.
      cell.store = ""
      return mount(cell, cell.hash === "" ? null : cell.hash, null)
    case "openLink":
      return mount(cell, Sheet.encode(sheetOf(OTHERS[step.which])), step.decision)
    case "badHash":
      return mount(cell, "v1.not-a-sheet!", null)
  }
}

const screen = host({
  open: () => newCell(),
  act: (cell: Cell, step: Step) => {
    applyToCell(cell, step)
    return null
  },
  observe: (cell: Cell) => ({ sheet: Sheet.encode(cell.story.model.sheet), hash: cell.hash, store: cell.store })
})

interface World {
  oracle: Oracle
}

export default test<Step, World, { screen: typeof screen }>({
  id: "choose-screen",
  maxSteps: 12,
  hosts: { screen },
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
    choice<Step>({ kind: "reloadStorage" }),
    choice<Step>({ kind: "clearStorageThenReload" }),
    choice<Step>({ kind: "openLink", which: "A", decision: "accept" }),
    choice<Step>({ kind: "openLink", which: "A", decision: "decline" }),
    choice<Step>({ kind: "openLink", which: "B", decision: "accept" }),
    choice<Step>({ kind: "openLink", which: "B", decision: "decline" }),
    choice<Step>({ kind: "badHash" })
  ],
  act(w, step) {
    w.state.oracle = applyStep(w.state.oracle, step)
    w.hosts.screen.send(step)
  },
  check(w) {
    const seen = w.snapshots.screen
    const want = sheetOf(w.state.oracle)
    const wantCode = codeOf(w.state.oracle)
    // The component's Model is the oracle's sheet.
    expect(seen.sheet, "model-matches-oracle").toEqual(Sheet.encode(want))
    // The URL hash is the canonical code, so it decodes to the oracle, and an empty sheet has no hash.
    expect(seen.hash, "hash-is-the-code").toEqual(wantCode)
    expect(seen.hash === "" ? "" : Sheet.encode(sheetFromCode(seen.hash)), "hash-decodes-to-oracle").toEqual(
      wantCode === "" ? "" : Sheet.encode(want)
    )
    // Local storage holds the same code, so a reload from storage shows the same sheet.
    expect(seen.store, "stored-is-the-code").toEqual(wantCode)
  }
})
