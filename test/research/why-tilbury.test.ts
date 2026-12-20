import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"

// Interim guard for the Why Tilbury ledger (research/why-tilbury/). It reads the plain JSON and
// JSONL files and checks the referential rules the data contract promises. The Schema-based
// Findings module (#26) will replace this; until then it keeps the ledger honest.

const dir = fileURLToPath(new URL("../../research/why-tilbury/", import.meta.url))

const readJsonl = (name: string): Array<Record<string, unknown>> =>
  readFileSync(dir + name, "utf8")
    .split("\n")
    .filter((line) => line.trim().length > 0)
    .map((line) => JSON.parse(line) as Record<string, unknown>)

const readJson = <A>(name: string): A => JSON.parse(readFileSync(dir + name, "utf8")) as A

type Obj = Record<string, unknown>
type Source = Obj & { source_id: string }
type Evidence = Obj & { evidence_id: string; source_id: string }
type Claim = Obj & { claim_id: string; cited_source_ids: Array<string>; evidence_ids: Array<string> }
type Segment = Obj & {
  segment_id: string
  size: { claim_ids: Array<string> }
  drivers: Array<{ claim_ids: Array<string> }>
}
type Play = Obj & { play_id: string; segment_id: string; claim_ids: Array<string>; cost_tier: string }
type Manifest = Obj & { steps: Array<Obj & { step_id: string }> }

const sources = readJsonl("sources.jsonl") as Array<Source>
const evidence = readJsonl("evidence.jsonl") as Array<Evidence>
const claims = readJsonl("claims.jsonl") as Array<Claim>
const segments = readJson<Array<Segment>>("segments.json")
const plays = readJson<Array<Play>>("channel_plays.json")
const manifest = readJson<Manifest>("run_manifest.json")

const ids = (rows: Array<Obj>, key: string) => rows.map((row) => String(row[key]))
const unique = (values: Array<string>) => new Set(values).size === values.length

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/

// Every string anywhere in a value, so the email rule covers nested fields too.
const strings = (value: unknown): Array<string> => {
  if (typeof value === "string") return [value]
  if (Array.isArray(value)) return value.flatMap(strings)
  if (value !== null && typeof value === "object") return Object.values(value).flatMap(strings)
  return []
}

describe("why-tilbury ledger", () => {
  it("has unique ids in every kind", () => {
    expect(unique(ids(sources, "source_id"))).toBe(true)
    expect(unique(ids(evidence, "evidence_id"))).toBe(true)
    expect(unique(ids(claims, "claim_id"))).toBe(true)
    expect(unique(ids(segments, "segment_id"))).toBe(true)
    expect(unique(ids(plays, "play_id"))).toBe(true)
    expect(unique(ids(manifest.steps, "step_id"))).toBe(true)
  })

  it("cites at least one registered source for every claim", () => {
    const known = new Set(ids(sources, "source_id"))
    for (const claim of claims) {
      expect(claim.cited_source_ids.length, `claim ${claim.claim_id}`).toBeGreaterThan(0)
      for (const sourceId of claim.cited_source_ids) {
        expect(known.has(sourceId), `claim ${claim.claim_id} cites ${sourceId}`).toBe(true)
      }
    }
  })

  it("points every evidence row at a registered source and every claim evidence at a real row", () => {
    const knownSources = new Set(ids(sources, "source_id"))
    const knownEvidence = new Set(ids(evidence, "evidence_id"))
    for (const row of evidence) {
      expect(knownSources.has(row.source_id), `evidence ${row.evidence_id}`).toBe(true)
    }
    for (const claim of claims) {
      for (const evidenceId of claim.evidence_ids) {
        expect(knownEvidence.has(evidenceId), `claim ${claim.claim_id} evidence ${evidenceId}`).toBe(true)
      }
    }
  })

  it("backs every segment size, driver and channel play with claims that exist", () => {
    const knownClaims = new Set(ids(claims, "claim_id"))
    for (const segment of segments) {
      expect(segment.size.claim_ids.length, `${segment.segment_id} size`).toBeGreaterThan(0)
      for (const claimId of segment.size.claim_ids) {
        expect(knownClaims.has(claimId), `${segment.segment_id} size claim ${claimId}`).toBe(true)
      }
      for (const driver of segment.drivers) {
        expect(driver.claim_ids.length, `${segment.segment_id} driver`).toBeGreaterThan(0)
        for (const claimId of driver.claim_ids) {
          expect(knownClaims.has(claimId), `${segment.segment_id} driver claim ${claimId}`).toBe(true)
        }
      }
    }
    for (const play of plays) {
      expect(play.claim_ids.length, `${play.play_id} claims`).toBeGreaterThan(0)
      for (const claimId of play.claim_ids) {
        expect(knownClaims.has(claimId), `${play.play_id} claim ${claimId}`).toBe(true)
      }
    }
  })

  it("points every channel play at a segment that exists, with a known cost tier", () => {
    const knownSegments = new Set(ids(segments, "segment_id"))
    for (const play of plays) {
      expect(knownSegments.has(play.segment_id), `${play.play_id} segment ${play.segment_id}`).toBe(true)
      expect(["free", "paid"]).toContain(play.cost_tier)
    }
  })

  it("keeps personal email addresses out of every string field", () => {
    const all = [
      ...sources,
      ...evidence,
      ...claims,
      ...segments,
      ...plays,
      manifest,
    ].flatMap(strings)
    const hits = all.filter((text) => EMAIL.test(text))
    expect(hits).toEqual([])
  })
})
