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
type Evidence = Obj & { evidence_id: string; source_id: string; quote: string }
type Claim = Obj & {
  claim_id: string
  cited_source_ids: Array<string>
  evidence_ids: Array<string>
  support_status: string
  evidence_strength: string
}
type Size = {
  min: number
  max: number
  unit: string
  confidence: string
  claim_ids: Array<string>
}
type Segment = Obj & {
  segment_id: string
  // Optional by the data contract. When present it must be a real, positive range.
  size?: Size
  drivers: Array<{ claim_ids: Array<string> }>
}
type Play = Obj & {
  play_id: string
  segment_id: string
  claim_ids: Array<string>
  cost_tier: string
  evidence_strength: string
  kickstart_issue?: unknown
  cost_range?: { min: number; max: number; currency: string; period: string }
}
type Manifest = Obj & { steps: Array<Obj & { step_id: string }> }

const sources = readJsonl("sources.jsonl") as Array<Source>
const evidence = readJsonl("evidence.jsonl") as Array<Evidence>
const claims = readJsonl("claims.jsonl") as Array<Claim>
const segments = readJson<Array<Segment>>("segments.json")
const plays = readJson<Array<Play>>("channel_plays.json")
const manifest = readJson<Manifest>("run_manifest.json")

const ids = (rows: Array<Obj>, key: string) => rows.map((row) => String(row[key]))
const unique = (values: Array<string>) => new Set(values).size === values.length

// Contract vocabularies (data contract on #26).
const SUPPORT_STATUS = ["supported", "partial", "unsupported"]
const EVIDENCE_STRENGTH = ["strong", "moderate", "weak"]
const CONFIDENCE = ["high", "medium", "low"]
const COST_PERIODS = ["month", "one-off", "year"]
const KICKSTART_ISSUES = [12, 13, 14]

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/
const PHONE = /(?:\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}/
// The shop's own public business number is the only number allowed. None appears in the ledger,
// so nothing is exempted; add the digits here only if the listing number is ever quoted.
const PUBLIC_BUSINESS_NUMBERS: Array<string> = []

// Every string anywhere in a value, so the email and phone rules cover nested fields too.
const strings = (value: unknown): Array<string> => {
  if (typeof value === "string") return [value]
  if (Array.isArray(value)) return value.flatMap(strings)
  if (value !== null && typeof value === "object") return Object.values(value).flatMap(strings)
  return []
}

describe("why-tilbury ledger", () => {
  it("is not empty in any kind", () => {
    expect(sources.length, "sources").toBeGreaterThan(0)
    expect(evidence.length, "evidence").toBeGreaterThan(0)
    expect(claims.length, "claims").toBeGreaterThan(0)
    expect(segments.length, "segments").toBeGreaterThan(0)
    expect(plays.length, "channel plays").toBeGreaterThan(0)
    expect(manifest.steps.length, "manifest steps").toBeGreaterThan(0)
  })

  it("has unique ids in every kind", () => {
    expect(unique(ids(sources, "source_id"))).toBe(true)
    expect(unique(ids(evidence, "evidence_id"))).toBe(true)
    expect(unique(ids(claims, "claim_id"))).toBe(true)
    expect(unique(ids(segments, "segment_id"))).toBe(true)
    expect(unique(ids(plays, "play_id"))).toBe(true)
    expect(unique(ids(manifest.steps, "step_id"))).toBe(true)
  })

  it("uses only the contract vocabularies for support, strength, confidence and cost", () => {
    for (const claim of claims) {
      expect(SUPPORT_STATUS, `claim ${claim.claim_id} support_status`).toContain(claim.support_status)
      expect(EVIDENCE_STRENGTH, `claim ${claim.claim_id} evidence_strength`).toContain(claim.evidence_strength)
    }
    for (const play of plays) {
      expect(["free", "paid"], `${play.play_id} cost_tier`).toContain(play.cost_tier)
      expect(EVIDENCE_STRENGTH, `${play.play_id} evidence_strength`).toContain(play.evidence_strength)
      if (play.kickstart_issue !== undefined) {
        expect(KICKSTART_ISSUES, `${play.play_id} kickstart_issue`).toContain(play.kickstart_issue)
      }
      if (play.cost_range !== undefined) {
        expect(play.cost_range.currency, `${play.play_id} currency`).toBe("CAD")
        expect(COST_PERIODS, `${play.play_id} period`).toContain(play.cost_range.period)
        expect(play.cost_range.min, `${play.play_id} cost min`).toBeGreaterThanOrEqual(0)
        expect(play.cost_range.max, `${play.play_id} cost max`).toBeGreaterThanOrEqual(play.cost_range.min)
      }
    }
    for (const segment of segments) {
      if (segment.size !== undefined) {
        expect(CONFIDENCE, `${segment.segment_id} size confidence`).toContain(segment.size.confidence)
      }
    }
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

  it("treats segment size as optional, and never a 0-0 placeholder", () => {
    const knownClaims = new Set(ids(claims, "claim_id"))
    for (const segment of segments) {
      if (segment.size === undefined) continue
      const { size } = segment
      expect(size.min, `${segment.segment_id} size min`).toBeGreaterThan(0)
      expect(size.max, `${segment.segment_id} size max`).toBeGreaterThan(0)
      expect(size.min, `${segment.segment_id} size min <= max`).toBeLessThanOrEqual(size.max)
      expect(size.claim_ids.length, `${segment.segment_id} size claims`).toBeGreaterThan(0)
      for (const claimId of size.claim_ids) {
        expect(knownClaims.has(claimId), `${segment.segment_id} size claim ${claimId}`).toBe(true)
      }
    }
  })

  it("backs every segment driver and channel play with claims that exist", () => {
    const knownClaims = new Set(ids(claims, "claim_id"))
    for (const segment of segments) {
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

  it("points every channel play at a segment that exists", () => {
    const knownSegments = new Set(ids(segments, "segment_id"))
    for (const play of plays) {
      expect(knownSegments.has(play.segment_id), `${play.play_id} segment ${play.segment_id}`).toBe(true)
    }
  })

  it("keeps personal email addresses out of every string field", () => {
    const all = [...sources, ...evidence, ...claims, ...segments, ...plays, manifest].flatMap(strings)
    const hits = all.filter((text) => EMAIL.test(text))
    expect(hits).toEqual([])
  })

  it("keeps personal phone numbers out of every string field", () => {
    const all = [...sources, ...evidence, ...claims, ...segments, ...plays, manifest].flatMap(strings)
    const hits = all.filter(
      (text) => PHONE.test(text) && !PUBLIC_BUSINESS_NUMBERS.some((number) => text.includes(number)),
    )
    expect(hits).toEqual([])
  })
})
