import { readFileSync, existsSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

// Interim guard for the fleet-competitor ledger (research/fleet-competitors/). The Schema-based
// Findings module (#26) will replace these checks; until then they enforce the data contract.

const root = join(import.meta.dirname, "..", "..", "research", "fleet-competitors")

const readJsonl = <T>(name: string): ReadonlyArray<T> =>
  readFileSync(join(root, name), "utf8")
    .split("\n")
    .filter((line) => line.trim() !== "")
    .map((line) => JSON.parse(line) as T)

const readJson = <T>(name: string): T => JSON.parse(readFileSync(join(root, name), "utf8")) as T

interface Source {
  readonly source_id: string
  readonly canonical_locator: string
  readonly title: string
  readonly source_type: string
  readonly accessed_at: string
}
interface Evidence {
  readonly evidence_id: string
  readonly source_id: string
  readonly quote: string
  readonly locator: string
  readonly captured_at: string
}
interface Claim {
  readonly claim_id: string
  readonly text: string
  readonly cited_source_ids: ReadonlyArray<string>
  readonly evidence_ids: ReadonlyArray<string>
  readonly support_status: string
  readonly evidence_strength: string
}
interface Competitor {
  readonly competitor_id: string
  readonly name: string
  readonly area: string
  readonly address: string
  readonly location: { readonly lat: number; readonly lon: number }
  readonly services: ReadonlyArray<string>
  readonly cvse_facility: string
  readonly review_summary?: string
  readonly status: string
  readonly status_date?: string
  readonly claim_ids: ReadonlyArray<string>
}
interface Step {
  readonly step_id: string
  readonly label: string
  readonly kind: string
  readonly started_at: string
  readonly finished_at: string
  readonly outcome: string
  readonly attempts: number
  readonly source_id?: string
  readonly note?: string
}
interface Manifest {
  readonly run_id: string
  readonly topic: string
  readonly started_at: string
  readonly finished_at: string
  readonly steps: ReadonlyArray<Step>
}

// The contract's area list. Scope is the glossary's "Delta, Richmond or Surrey", so New
// Westminster and Other are listed but not allowed for a competitor.
const AREAS = [
  "Tilbury",
  "Annacis Island",
  "Deltaport",
  "Boundary Bay",
  "North Delta",
  "Ladner",
  "Tsawwassen",
  "East Richmond",
  "Richmond",
  "Surrey",
  "New Westminster",
  "Other",
]
const SCOPE_AREAS = AREAS.filter((a) => a !== "New Westminster" && a !== "Other")

// Each factual field of a competitor is backed by its own claim, named claim-<slug>-<field>.
const FACT_FIELDS = ["address", "services", "location", "cvse", "status"]

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/
const PHONE = /\(?\d{3}\)?[-. ]?\d{3}[-. ]\d{4}/

const CONTRACT_FILES = [
  "sources.jsonl",
  "evidence.jsonl",
  "claims.jsonl",
  "competitors.json",
  "run_manifest.json",
]

const sources = readJsonl<Source>("sources.jsonl")
const evidence = readJsonl<Evidence>("evidence.jsonl")
const claims = readJsonl<Claim>("claims.jsonl")
const competitors = readJson<ReadonlyArray<Competitor>>("competitors.json")
const manifest = readJson<Manifest>("run_manifest.json")

const ids = <T>(items: ReadonlyArray<T>, pick: (item: T) => string): Array<string> =>
  items.map(pick)

// Compare URLs without scheme, leading www., trailing slash or case.
const normalizeUrl = (url: string): string =>
  url
    .trim()
    .replace(/^https?:\/\//i, "")
    .replace(/^www\./i, "")
    .replace(/\/+$/, "")
    .toLowerCase()

describe("fleet competitor ledger", () => {
  it("has every file the contract names", () => {
    for (const name of CONTRACT_FILES) {
      expect(existsSync(join(root, name)), name).toBe(true)
    }
  })

  it("is not empty: every ledger file has at least one record", () => {
    expect(sources.length, "sources").toBeGreaterThan(0)
    expect(evidence.length, "evidence").toBeGreaterThan(0)
    expect(claims.length, "claims").toBeGreaterThan(0)
    expect(competitors.length, "competitors").toBeGreaterThan(0)
    expect(manifest.steps.length, "manifest steps").toBeGreaterThan(0)
  })

  it("gives every source a unique id and a locator", () => {
    const sourceIds = ids(sources, (s) => s.source_id)
    expect(new Set(sourceIds).size).toBe(sourceIds.length)
    for (const s of sources) {
      expect(s.canonical_locator, s.source_id).toMatch(/^https?:\/\//)
      expect(["web", "dataset", "pdf", "listing"]).toContain(s.source_type)
      expect(s.accessed_at, s.source_id).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    }
  })

  it("gives every evidence row a unique id that points at a registered source", () => {
    const sourceIds = new Set(ids(sources, (s) => s.source_id))
    const evidenceIds = ids(evidence, (e) => e.evidence_id)
    expect(new Set(evidenceIds).size).toBe(evidenceIds.length)
    for (const e of evidence) {
      expect(sourceIds.has(e.source_id), e.evidence_id).toBe(true)
      expect(e.quote.length, e.evidence_id).toBeGreaterThan(0)
    }
  })

  it("makes every claim cite at least one registered source", () => {
    const sourceIds = new Set(ids(sources, (s) => s.source_id))
    const evidenceIds = new Set(ids(evidence, (e) => e.evidence_id))
    const claimIds = ids(claims, (c) => c.claim_id)
    expect(new Set(claimIds).size).toBe(claimIds.length)
    for (const c of claims) {
      expect(c.cited_source_ids.length, c.claim_id).toBeGreaterThanOrEqual(1)
      for (const sid of c.cited_source_ids) {
        expect(sourceIds.has(sid), `${c.claim_id} cites ${sid}`).toBe(true)
      }
      for (const eid of c.evidence_ids) {
        expect(evidenceIds.has(eid), `${c.claim_id} evidence ${eid}`).toBe(true)
      }
      expect(["supported", "partial", "unsupported"]).toContain(c.support_status)
      expect(["strong", "moderate", "weak"]).toContain(c.evidence_strength)
    }
  })

  it("takes each claim's evidence only from a source that the claim cites", () => {
    const evidenceById = new Map(evidence.map((e) => [e.evidence_id, e] as const))
    for (const c of claims) {
      for (const eid of c.evidence_ids) {
        const e = evidenceById.get(eid)
        if (e === undefined) continue
        expect(c.cited_source_ids, `${c.claim_id} evidence ${eid}`).toContain(e.source_id)
      }
    }
  })

  it("gives every competitor a unique stable kebab id", () => {
    const competitorIds = ids(competitors, (c) => c.competitor_id)
    expect(new Set(competitorIds).size).toBe(competitorIds.length)
    for (const id of competitorIds) {
      expect(id, id).toMatch(/^fc-[a-z0-9]+(-[a-z0-9]+)*$/)
    }
  })

  it("backs every competitor with claims that exist in the ledger", () => {
    const claimIds = new Set(ids(claims, (c) => c.claim_id))
    for (const c of competitors) {
      expect(c.claim_ids.length, c.competitor_id).toBeGreaterThanOrEqual(1)
      for (const cid of c.claim_ids) {
        expect(claimIds.has(cid), `${c.competitor_id} claim ${cid}`).toBe(true)
      }
    }
  })

  it("backs each factual field of a competitor with its own claim", () => {
    const claimIds = new Set(ids(claims, (c) => c.claim_id))
    for (const c of competitors) {
      const slug = c.competitor_id.replace(/^fc-/, "")
      for (const field of FACT_FIELDS) {
        const claimId = `claim-${slug}-${field}`
        expect(claimIds.has(claimId), `${c.competitor_id} needs ${claimId}`).toBe(true)
        expect(c.claim_ids, `${c.competitor_id} lists ${claimId}`).toContain(claimId)
      }
    }
  })

  it("requires a CVSE facility claim with evidence when the shop is marked yes", () => {
    const claimById = new Map(claims.map((c) => [c.claim_id, c] as const))
    for (const c of competitors) {
      if (c.cvse_facility !== "yes") continue
      const claim = claimById.get(`claim-${c.competitor_id.replace(/^fc-/, "")}-cvse`)
      expect(claim?.evidence_ids.length ?? 0, `${c.competitor_id} cvse evidence`).toBeGreaterThanOrEqual(1)
    }
  })

  it("places every competitor inside the Lower Mainland box", () => {
    for (const c of competitors) {
      expect(c.location.lat, c.competitor_id).toBeGreaterThanOrEqual(48.9)
      expect(c.location.lat, c.competitor_id).toBeLessThanOrEqual(49.5)
      expect(c.location.lon, c.competitor_id).toBeGreaterThanOrEqual(-123.4)
      expect(c.location.lon, c.competitor_id).toBeLessThanOrEqual(-122.4)
    }
  })

  it("uses only the area names the contract allows", () => {
    for (const c of competitors) {
      expect(AREAS, c.competitor_id).toContain(c.area)
    }
  })

  it("keeps every competitor inside the glossary scope: Delta, Richmond or Surrey", () => {
    for (const c of competitors) {
      expect(SCOPE_AREAS, `${c.competitor_id} in ${c.area}`).toContain(c.area)
    }
  })

  it("dates every status that is not open", () => {
    for (const c of competitors) {
      expect(["open", "closed", "sold", "changed"]).toContain(c.status)
      if (c.status !== "open") {
        expect(c.status_date, c.competitor_id).toMatch(/^\d{4}-\d{2}-\d{2}$/)
      }
    }
  })

  it("backs a status other than open with a supported claim, not a partial one", () => {
    const claimById = new Map(claims.map((c) => [c.claim_id, c] as const))
    for (const c of competitors) {
      if (c.status === "open") continue
      const claim = claimById.get(`claim-${c.competitor_id.replace(/^fc-/, "")}-status`)
      expect(claim?.support_status, `${c.competitor_id} status`).toBe("supported")
    }
  })

  it("uses only the CVSE facility values the contract allows", () => {
    for (const c of competitors) {
      expect(["yes", "no", "unknown"]).toContain(c.cvse_facility)
    }
  })

  it("gives every manifest step a kind and outcome from the contract", () => {
    for (const s of manifest.steps) {
      expect(["search", "fetch", "parse", "derive"], s.step_id).toContain(s.kind)
      expect(["success", "retry", "failure"], s.step_id).toContain(s.outcome)
    }
  })

  it("links a manifest step to the registered source that its URL names", () => {
    const registered = sources.map((s) => ({
      source_id: s.source_id,
      key: normalizeUrl(s.canonical_locator),
    }))
    for (const step of manifest.steps) {
      const url = step.label.match(/https?:\/\/\S+/)?.[0]
      if (url === undefined) continue
      const match = registered.find((s) => s.key === normalizeUrl(url))
      if (match === undefined) continue
      expect(step.source_id, `${step.step_id} fetches ${match.source_id}`).toBe(match.source_id)
    }
  })

  it("keeps email addresses out of every fleet-competitor file", () => {
    for (const name of CONTRACT_FILES) {
      expect(EMAIL.test(readFileSync(join(root, name), "utf8")), name).toBe(false)
    }
  })

  it("keeps phone numbers out of every fleet-competitor file", () => {
    for (const name of CONTRACT_FILES) {
      expect(PHONE.test(readFileSync(join(root, name), "utf8")), name).toBe(false)
    }
  })
})
