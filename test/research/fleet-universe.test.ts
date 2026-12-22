import { assert, describe, it } from "@effect/vitest"
import * as fs from "node:fs"
import * as path from "node:path"

// Interim guard for the fleet universe ledger (research/fleet-universe/) until the Findings
// module (#26) decodes it. It checks the data contract: stable ids, claim links, size ranges,
// distance and coordinate bounds, and no personal contact details.

const root = path.resolve(import.meta.dirname, "../..")
const topic = path.join(root, "research", "fleet-universe")

const readLines = (file: string): ReadonlyArray<Record<string, unknown>> =>
  fs
    .readFileSync(path.join(topic, file), "utf8")
    .split("\n")
    .filter((line) => line.trim() !== "")
    .map((line) => JSON.parse(line) as Record<string, unknown>)

const readJson = <A>(file: string): A => JSON.parse(fs.readFileSync(path.join(topic, file), "utf8")) as A

const sources = readLines("sources.jsonl")
const evidence = readLines("evidence.jsonl")
const claims = readLines("claims.jsonl")
const prospects = readJson<ReadonlyArray<Prospect>>("prospects.json")
const manifest = readJson<Manifest>("run_manifest.json")

interface Prospect {
  readonly prospect_id: string
  readonly name: string
  readonly area: string
  readonly sector: string
  readonly address: string
  readonly location: { readonly lat: number; readonly lon: number }
  readonly distance_km: number
  readonly fleet_size: { readonly min: number; readonly max: number; readonly confidence: string }
  readonly vehicle_types: ReadonlyArray<string>
  readonly cvse_likelihood: string
  readonly current_provider?: string
  readonly likely_existing_account: boolean
  readonly claim_ids: ReadonlyArray<string>
}

interface Manifest {
  readonly run_id: string
  readonly topic: string
  readonly started_at: string
  readonly finished_at: string
  readonly steps: ReadonlyArray<{
    readonly step_id: string
    readonly label: string
    readonly kind: string
    readonly source_id?: string
    readonly started_at: string
    readonly finished_at: string
    readonly outcome: string
    readonly attempts: number
  }>
}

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

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/
const PHONE = /(?<![\d.-])(?:\+?1[ .-]?)?(?:\(\d{3}\)|\d{3})[ .-]?\d{3}[ .-]?\d{4}(?![\d.])/
const KEBAB = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

const ids = (rows: ReadonlyArray<Record<string, unknown>>, key: string) =>
  rows.map((row) => String(row[key]))

describe("fleet universe ledger", () => {
  it("has unique ids in each ledger file", () => {
    for (const [rows, key] of [
      [sources, "source_id"],
      [evidence, "evidence_id"],
      [claims, "claim_id"],
    ] as const) {
      const all = ids(rows, key)
      assert.strictEqual(new Set(all).size, all.length, `duplicate ${key}`)
    }
    const prospectIds = prospects.map((p) => p.prospect_id)
    assert.strictEqual(new Set(prospectIds).size, prospectIds.length, "duplicate prospect_id")
  })

  it("uses lowercase kebab ids, with fp- prefix for prospects", () => {
    for (const row of [...sources, ...evidence, ...claims]) {
      for (const key of ["source_id", "evidence_id", "claim_id"]) {
        if (typeof row[key] === "string") assert.match(row[key] as string, KEBAB, `${key}=${row[key]}`)
      }
    }
    for (const p of prospects) {
      assert.match(p.prospect_id, /^fp-[a-z0-9]+(?:-[a-z0-9]+)*$/, p.prospect_id)
    }
  })

  it("cites at least one registered source for every claim", () => {
    const sourceIds = new Set(ids(sources, "source_id"))
    for (const claim of claims) {
      const cited = claim.cited_source_ids as ReadonlyArray<string>
      assert.isAtLeast(cited.length, 1, `claim ${String(claim.claim_id)} cites no source`)
      for (const id of cited) assert.isTrue(sourceIds.has(id), `unknown source ${id}`)
    }
  })

  it("links evidence to registered sources and claims to registered evidence", () => {
    const sourceIds = new Set(ids(sources, "source_id"))
    const evidenceIds = new Set(ids(evidence, "evidence_id"))
    for (const row of evidence) {
      assert.isTrue(sourceIds.has(String(row.source_id)), `evidence ${String(row.evidence_id)}`)
    }
    for (const claim of claims) {
      for (const id of claim.evidence_ids as ReadonlyArray<string>) {
        assert.isTrue(evidenceIds.has(id), `claim ${String(claim.claim_id)} cites missing evidence ${id}`)
      }
    }
  })

  it("resolves every prospect claim_id to a claim", () => {
    const claimIds = new Set(ids(claims, "claim_id"))
    assert.isAtLeast(prospects.length, 1)
    for (const p of prospects) {
      assert.isAtLeast(p.claim_ids.length, 1, `${p.prospect_id} has no claims`)
      for (const id of p.claim_ids) assert.isTrue(claimIds.has(id), `${p.prospect_id} cites missing claim ${id}`)
    }
  })

  it("keeps fleet size as a ranged estimate with a confidence level", () => {
    for (const p of prospects) {
      const { min, max, confidence } = p.fleet_size
      assert.isAtLeast(min, 0, p.prospect_id)
      assert.isAtLeast(max, min, `${p.prospect_id} min ${min} > max ${max}`)
      assert.include(["high", "medium", "low"], confidence, p.prospect_id)
    }
  })

  it("keeps the driving estimate within the 25 km radius", () => {
    for (const p of prospects) {
      assert.isAtLeast(p.distance_km, 0, p.prospect_id)
      assert.isAtMost(p.distance_km, 25, p.prospect_id)
    }
  })

  it("backs every prospect's sector with a claim that names it", () => {
    const byId = new Map(claims.map((c) => [String(c.claim_id), c]))
    for (const p of prospects) {
      const text = p.claim_ids.map((id) => String(byId.get(id)?.text ?? "")).join("\n").toLowerCase()
      assert.include(text, p.sector.toLowerCase(), `${p.prospect_id} sector not backed`)
    }
  })

  it("names the area in each prospect's location claim", () => {
    const byId = new Map(claims.map((c) => [String(c.claim_id), c]))
    for (const p of prospects) {
      const loc = p.claim_ids.find((id) => id.endsWith("-location"))
      assert.isDefined(loc, `${p.prospect_id} has no location claim`)
      assert.include(String(byId.get(loc ?? "")?.text), p.area, p.prospect_id)
    }
  })

  it("uses only the contract enums for support, strength and source type", () => {
    for (const c of claims) {
      assert.include(["supported", "partial", "unsupported"], c.support_status, String(c.claim_id))
      assert.include(["strong", "moderate", "weak"], c.evidence_strength, String(c.claim_id))
    }
    for (const s of sources) {
      assert.include(["web", "dataset", "pdf", "listing"], s.source_type, String(s.source_id))
    }
  })

  it("places every prospect inside the Delta, Richmond and Surrey bounding box", () => {
    for (const p of prospects) {
      assert.isAtLeast(p.location.lat, 48.9, p.prospect_id)
      assert.isAtMost(p.location.lat, 49.5, p.prospect_id)
      assert.isAtLeast(p.location.lon, -123.4, p.prospect_id)
      assert.isAtMost(p.location.lon, -122.4, p.prospect_id)
    }
  })

  it("uses only the agreed areas, sectors and CVSE levels", () => {
    for (const p of prospects) {
      assert.include(AREAS, p.area, p.prospect_id)
      assert.isNotEmpty(p.sector, p.prospect_id)
      assert.include(["high", "medium", "low"], p.cvse_likelihood, p.prospect_id)
      assert.isAtLeast(p.vehicle_types.length, 1, p.prospect_id)
      assert.isBoolean(p.likely_existing_account, p.prospect_id)
      if (p.current_provider !== undefined) assert.match(p.current_provider, /^fc-[a-z0-9-]+$/, p.prospect_id)
    }
  })

  it("records a real run: steps with valid outcomes and timestamps", () => {
    assert.isNotEmpty(manifest.run_id)
    assert.strictEqual(manifest.topic, "fleet-universe")
    assert.isAtLeast(manifest.steps.length, 1)
    for (const step of manifest.steps) {
      assert.include(["search", "fetch", "parse", "derive"], step.kind, step.step_id)
      assert.include(["success", "retry", "failure"], step.outcome, step.step_id)
      assert.isAtLeast(step.attempts, 1, step.step_id)
      assert.isFalse(Number.isNaN(Date.parse(step.started_at)), step.step_id)
      assert.isFalse(Number.isNaN(Date.parse(step.finished_at)), step.step_id)
      if (step.source_id !== undefined) assert.include(ids(sources, "source_id"), step.source_id)
    }
  })

  it("recognises the common phone formats the contact check relies on", () => {
    for (const sample of ["(604)555-1234", "6045551234", "+16045551234", "604-555-1234"]) {
      assert.match(sample, PHONE, sample)
    }
    assert.notMatch("coords -122.874007802138 at 49.1508062915", PHONE)
  })

  it("keeps personal contact details out of every file in the topic", () => {
    const files = fs.readdirSync(topic).filter((f) => f.endsWith(".json") || f.endsWith(".jsonl"))
    assert.isAtLeast(files.length, 5)
    for (const file of files) {
      const text = fs.readFileSync(path.join(topic, file), "utf8")
      assert.notMatch(text, EMAIL, `email in ${file}`)
      assert.notMatch(text, PHONE, `phone number in ${file}`)
    }
  })
})
