import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { decodeFindings, topicInputs } from "#domain/Findings"
import { readResearchFiles } from "../../scripts/research-files.mjs"

// The build and the running site both read research/ from disk: the files they read must be every
// file that is there, so the decoder can refuse the ones the contract does not name.
let root = ""
const put = (path: string, text: string) => {
  const full = join(root, path)
  mkdirSync(join(full, ".."), { recursive: true })
  writeFileSync(full, text)
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "research-files-"))
})
afterEach(() => {
  rmSync(root, { recursive: true, force: true })
})

describe("readResearchFiles", () => {
  it("lists every file under research/, nested and misnamed ones included, and leaves out hidden files", () => {
    put("research/why-tilbury/segments.json", "[]")
    put("research/why-tilbury/claims.JSONL", "")
    put("research/why-tilbury/claims.jsonl.bak", "")
    put("research/why-tilbury/archive/segments.json", "[]")
    put("research/why-tilbury/.DS_Store", "")
    expect(Object.keys(readResearchFiles(root)).sort()).toEqual([
      "research/why-tilbury/archive/segments.json",
      "research/why-tilbury/claims.JSONL",
      "research/why-tilbury/claims.jsonl.bak",
      "research/why-tilbury/segments.json"
    ])
  })

  it("gives an empty record when there is no research folder", () => {
    expect(readResearchFiles(root)).toEqual({})
  })

  it("lets the decoder refuse a misnamed ledger file it was given", () => {
    put("research/fleet-universe/claims.JSONL", "")
    expect(() => decodeFindings(topicInputs(readResearchFiles(root)))).toThrow(/claims\.JSONL/)
  })
})
