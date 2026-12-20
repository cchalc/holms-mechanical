import { assert, describe, it } from "@effect/vitest"
import * as fs from "node:fs"
import * as path from "node:path"

// Interim guard for the switch-signal ledger (research/switch-signals/) until the Findings
// module (#26) decodes it. It checks the data contract: the catalogue, signals that reference an
// existing subject and a cited claim, windows as of the reference date, links with a basis,
// manifest timings, and no personal contact details.

const root = path.resolve(import.meta.dirname, "../..")
const topic = path.join(root, "research", "switch-signals")
const fleetUniverse = path.join(root, "research", "fleet-universe", "prospects.json")
const fleetCompetitors = path.join(root, "research", "fleet-competitors", "competitors.json")
const contentPage = path.join(root, "content", "switch-signals.md")

const TODAY = new Date("2026-12-20T00:00:00Z")

const readLines = (file: string): ReadonlyArray<Record<string, unknown>> =>
  fs
    .readFileSync(path.join(topic, file), "utf8")
    .split("\n")
    .filter((line) => line.trim() !== "")
    .map((line) => JSON.parse(line) as Record<string, unknown>)

const readJson = <A>(file: string): A => JSON.parse(fs.readFileSync(path.join(topic, file), "utf8")) as A

interface Catalogue {
  readonly type: string
  readonly definition: string
  readonly sources: ReadonlyArray<string>
  readonly base_strength: number
  readonly window_months: number
  readonly availability?: string
  readonly notes?: string
}

interface Signal {
  readonly signal_id: string
  readonly type: string
  readonly subject: { readonly kind: string; readonly id: string }
  readonly event_date: string
  readonly observed_at: string
  readonly strength: number
  readonly claim_ids: ReadonlyArray<string>
}

interface Link {
  readonly prospect_id: string
  readonly competitor_id: string
  readonly kind: string
  readonly basis: string
  readonly confidence: string
  readonly claim_ids: ReadonlyArray<string>
}

interface Prospect {
  readonly prospect_id: string
  readonly location: { readonly lat: number; readonly lon: number }
  readonly likely_existing_account: boolean
}

interface Competitor {
  readonly competitor_id: string
  readonly location: { readonly lat: number; readonly lon: number }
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
    readonly note?: string
  }>
}

const sources = readLines("sources.jsonl")
const evidence = readLines("evidence.jsonl")
const claims = readLines("claims.jsonl")
const catalogue = readJson<ReadonlyArray<Catalogue>>("catalogue.json")
const signals = readJson<ReadonlyArray<Signal>>("signals.json")
const links = readJson<ReadonlyArray<Link>>("links.json")
const manifest = readJson<Manifest>("run_manifest.json")
const prospects = JSON.parse(fs.readFileSync(fleetUniverse, "utf8")) as ReadonlyArray<Prospect>
const competitors = JSON.parse(fs.readFileSync(fleetCompetitors, "utf8")) as ReadonlyArray<Competitor>

// The ten types the owner asked for (plus one, below), with the window the owner set in CONTEXT.md. Registry
// changes and in-house mechanic roles are not named there; they follow the nearest rule. A
// prospect's ownership change is an eleventh type, added for the MCL McGill acquisition; it
// follows the competitor ownership rule (24 months) and is for the owner to confirm.
const EXPECTED_WINDOWS: Record<string, number> = {
  competitor_closed: 24,
  competitor_sold_or_listed: 24,
  competitor_ownership_change: 24,
  competitor_lost_cvse: 24,
  registry_change: 24,
  prospect_ownership_change: 24,
  provider_complaint: 12,
  new_business_or_location: 6,
  fleet_hiring: 6,
  in_house_mechanic_role: 6,
  development_or_permit: 6,
}

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/
const PHONE = /(?<![\d.-])(?:\+?1[ .-]?)?(?:\(\d{3}\)|\d{3})[ .-]?\d{3}[ .-]?\d{4}(?![\d.])/
const KEBAB = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

const ids = (rows: ReadonlyArray<Record<string, unknown>>, key: string) => rows.map((row) => String(row[key]))

const monthsBefore = (date: Date, months: number): Date => {
  const out = new Date(date)
  out.setUTCMonth(out.getUTCMonth() - months)
  return out
}

const haversineKm = (a: { lat: number; lon: number }, b: { lat: number; lon: number }): number => {
  const r = 6371
  const toRad = (d: number) => (d * Math.PI) / 180
  const dLat = toRad(b.lat - a.lat)
  const dLon = toRad(b.lon - a.lon)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLon / 2) ** 2
  return 2 * r * Math.asin(Math.min(1, Math.sqrt(h)))
}

// The probable-customer guard, applied to one link. Inline fixtures call it directly, so the branch
// is exercised whether or not the ledger holds a probable customer yet.
const PUBLIC_MENTION = /\b(review|case study|sponsorship|vehicle photo)\b/i

const probableCustomerProblem = (link: Link): string | undefined => {
  if (link.kind !== "probable_customer") return undefined
  if (link.basis === "proximity") return `${link.prospect_id} probable_customer on proximity alone`
  if (!PUBLIC_MENTION.test(link.basis)) return `${link.prospect_id} probable_customer without a public mention`
  return undefined
}

describe("switch-signal ledger", () => {
  it("is not empty: sources, evidence, claims, catalogue, signals and links all have rows", () => {
    assert.isAtLeast(sources.length, 1)
    assert.isAtLeast(evidence.length, 1)
    assert.isAtLeast(claims.length, 1)
    assert.isAtLeast(catalogue.length, 1)
    assert.isAtLeast(signals.length, 1)
    assert.isAtLeast(links.length, 1)
  })

  it("has unique ids in each ledger file", () => {
    for (const [rows, key] of [
      [sources, "source_id"],
      [evidence, "evidence_id"],
      [claims, "claim_id"],
    ] as const) {
      const all = ids(rows, key)
      assert.strictEqual(new Set(all).size, all.length, `duplicate ${key}`)
    }
    const signalIds = signals.map((s) => s.signal_id)
    assert.strictEqual(new Set(signalIds).size, signalIds.length, "duplicate signal_id")
  })

  it("uses lowercase kebab ids for sources, evidence and claims", () => {
    for (const row of [...sources, ...evidence, ...claims]) {
      for (const key of ["source_id", "evidence_id", "claim_id"]) {
        if (typeof row[key] === "string") assert.match(row[key] as string, KEBAB, `${key}=${row[key]}`)
      }
    }
  })

  it("covers exactly the eleven catalogue types, each once, with the owner's windows and the proposed ones", () => {
    const types = catalogue.map((c) => c.type)
    assert.strictEqual(new Set(types).size, types.length, "duplicate catalogue type")
    assert.sameMembers(types, Object.keys(EXPECTED_WINDOWS))
    for (const entry of catalogue) {
      assert.strictEqual(entry.window_months, EXPECTED_WINDOWS[entry.type], `window for ${entry.type}`)
      assert.isAtLeast(entry.base_strength, 0, entry.type)
      assert.isAtMost(entry.base_strength, 1, entry.type)
      assert.isNotEmpty(entry.definition, entry.type)
    }
  })

  it("points each catalogue source at a registered source, and only lists sources it checked", () => {
    const sourceIds = new Set(ids(sources, "source_id"))
    for (const entry of catalogue) {
      for (const id of entry.sources) assert.isTrue(sourceIds.has(id), `${entry.type} cites unknown source ${id}`)
    }
  })

  it("cites at least one registered source for every claim, and resolves evidence", () => {
    const sourceIds = new Set(ids(sources, "source_id"))
    const evidenceIds = new Set(ids(evidence, "evidence_id"))
    for (const claim of claims) {
      const cited = claim.cited_source_ids as ReadonlyArray<string>
      assert.isAtLeast(cited.length, 1, `claim ${String(claim.claim_id)} cites no source`)
      for (const id of cited) assert.isTrue(sourceIds.has(id), `claim ${String(claim.claim_id)} unknown source ${id}`)
      for (const id of claim.evidence_ids as ReadonlyArray<string>) {
        assert.isTrue(evidenceIds.has(id), `claim ${String(claim.claim_id)} missing evidence ${id}`)
      }
    }
    for (const row of evidence) {
      assert.isTrue(sourceIds.has(String(row.source_id)), `evidence ${String(row.evidence_id)}`)
    }
  })

  it("every signal's type is in the catalogue", () => {
    const types = new Set(catalogue.map((c) => c.type))
    for (const s of signals) assert.isTrue(types.has(s.type), `${s.signal_id} type ${s.type}`)
  })

  it("every signal subject exists in the fleet universe or the fleet competitors", () => {
    const prospectIds = new Set(prospects.map((p) => p.prospect_id))
    const competitorIds = new Set(competitors.map((c) => c.competitor_id))
    for (const s of signals) {
      if (s.subject.kind === "prospect") {
        assert.isTrue(prospectIds.has(s.subject.id), `${s.signal_id} unknown prospect ${s.subject.id}`)
      } else {
        assert.strictEqual(s.subject.kind, "competitor", `${s.signal_id} subject kind`)
        assert.isTrue(competitorIds.has(s.subject.id), `${s.signal_id} unknown competitor ${s.subject.id}`)
      }
    }
  })

  it("dates every signal and keeps it inside its window as of 2026-12-20", () => {
    const windows = new Map(catalogue.map((c) => [c.type, c.window_months]))
    for (const s of signals) {
      const event = new Date(`${s.event_date}T00:00:00Z`)
      assert.isFalse(Number.isNaN(event.getTime()), `${s.signal_id} bad event_date`)
      assert.isAtMost(event.getTime(), TODAY.getTime(), `${s.signal_id} event after reference date`)
      assert.match(s.observed_at, /^\d{4}-\d{2}-\d{2}$/, `${s.signal_id} observed_at format`)
      const observed = new Date(`${s.observed_at}T00:00:00Z`)
      assert.isAtMost(event.getTime(), observed.getTime(), `${s.signal_id} observed before its event`)
      assert.isAtMost(observed.getTime(), TODAY.getTime(), `${s.signal_id} observed after reference date`)
      const cutoff = monthsBefore(TODAY, windows.get(s.type) ?? 0)
      assert.isAtLeast(event.getTime(), cutoff.getTime(), `${s.signal_id} expired (${s.event_date})`)
    }
  })

  it("gives every signal a strength in 0 to 1, and a claim that resolves to a source", () => {
    const claimById = new Map(claims.map((c) => [String(c.claim_id), c]))
    for (const s of signals) {
      assert.isAtLeast(s.strength, 0, s.signal_id)
      assert.isAtMost(s.strength, 1, s.signal_id)
      assert.isAtLeast(s.claim_ids.length, 1, `${s.signal_id} has no claim`)
      for (const id of s.claim_ids) {
        const claim = claimById.get(id)
        assert.isDefined(claim, `${s.signal_id} cites missing claim ${id}`)
        assert.isAtLeast((claim?.cited_source_ids as ReadonlyArray<string>).length, 1, id)
      }
    }
  })

  it("scores each signal as its type's base strength times its weakest claim's grade factor", () => {
    // strong 1.0, moderate 0.7, weak 0.4: the factors the scored signals already imply.
    const factor: Record<string, number> = { strong: 1, moderate: 0.7, weak: 0.4 }
    const base = new Map(catalogue.map((c) => [c.type, c.base_strength]))
    const claimById = new Map(claims.map((c) => [String(c.claim_id), c]))
    for (const s of signals) {
      const grades = s.claim_ids.map((id) => factor[String(claimById.get(id)?.evidence_strength)] ?? Number.NaN)
      const expected = (base.get(s.type) ?? Number.NaN) * Math.min(...grades)
      assert.isTrue(Math.abs(s.strength - expected) < 1e-9, `${s.signal_id} strength ${s.strength}, expected ${expected}`)
    }
  })

  it("applies the probable-customer guard to inline fixtures", () => {
    const fixture = (basis: string): Link => ({
      prospect_id: "fp-fixture",
      competitor_id: "fc-fixture",
      kind: "probable_customer",
      basis,
      confidence: "low",
      claim_ids: ["claim-fixture"],
    })
    assert.isUndefined(probableCustomerProblem(fixture("case study of the shop's fleet work")))
    assert.isUndefined(probableCustomerProblem(fixture("sponsorship of a local event")))
    assert.isDefined(probableCustomerProblem(fixture("proximity")))
    assert.isDefined(probableCustomerProblem(fixture("same dispatch yard")))
    assert.isUndefined(probableCustomerProblem({ ...fixture("proximity"), kind: "nearby_fleet" }))
  })

  it("gives every probable customer a basis other than proximity, and a confidence level", () => {
    const claimIds = new Set(ids(claims, "claim_id"))
    for (const link of links) {
      assert.include(["probable_customer", "nearby_fleet"], link.kind, `${link.prospect_id} kind`)
      assert.isNotEmpty(link.basis, `${link.prospect_id} basis`)
      assert.include(["high", "medium", "low"], link.confidence, `${link.prospect_id} confidence`)
      if (link.kind === "probable_customer") {
        assert.isUndefined(probableCustomerProblem(link), link.prospect_id)
      } else {
        assert.strictEqual(link.basis, "proximity", `${link.prospect_id} nearby_fleet basis`)
      }
      assert.isAtLeast(link.claim_ids.length, 1, `${link.prospect_id} has no claim`)
      for (const id of link.claim_ids) assert.isTrue(claimIds.has(id), `${link.prospect_id} missing claim ${id}`)
    }
  })

  it("links prospects and competitors that exist, and keeps nearby fleets within 5 km", () => {
    const prospectById = new Map(prospects.map((p) => [p.prospect_id, p]))
    const competitorById = new Map(competitors.map((c) => [c.competitor_id, c]))
    for (const link of links) {
      const prospect = prospectById.get(link.prospect_id)
      const competitor = competitorById.get(link.competitor_id)
      assert.isDefined(prospect, `unknown prospect ${link.prospect_id}`)
      assert.isDefined(competitor, `unknown competitor ${link.competitor_id}`)
      assert.isFalse(prospect?.likely_existing_account ?? true, `${link.prospect_id} is a likely existing account`)
      if (link.kind === "nearby_fleet" && prospect && competitor) {
        assert.isAtMost(haversineKm(prospect.location, competitor.location), 5, `${link.prospect_id} > 5 km`)
      }
    }
  })

  it("links every eligible prospect within 5 km of the Newton listing as a nearby fleet", () => {
    const newtonId = "fc-newton-truck-trailer-listing"
    const newton = competitors.find((c) => c.competitor_id === newtonId)
    assert.isDefined(newton, newtonId)
    const linked = new Set(
      links.filter((l) => l.kind === "nearby_fleet" && l.competitor_id === newtonId).map((l) => l.prospect_id),
    )
    const near = prospects.filter(
      (p) => !p.likely_existing_account && newton !== undefined && haversineKm(p.location, newton.location) <= 5,
    )
    assert.isAtLeast(near.length, 1, "no eligible prospect within 5 km")
    for (const p of near) assert.isTrue(linked.has(p.prospect_id), `${p.prospect_id} within 5 km but not linked`)
  })

  it("excludes prospects flagged as likely existing accounts from signals", () => {
    const prospectById = new Map(prospects.map((p) => [p.prospect_id, p]))
    for (const s of signals.filter((x) => x.subject.kind === "prospect")) {
      assert.isFalse(prospectById.get(s.subject.id)?.likely_existing_account ?? true, s.signal_id)
    }
  })

  it("uses only the contract enums for support, strength, source type and subject kind", () => {
    for (const c of claims) {
      assert.include(["supported", "partial", "unsupported"], c.support_status, String(c.claim_id))
      assert.include(["strong", "moderate", "weak"], c.evidence_strength, String(c.claim_id))
    }
    for (const s of sources) {
      assert.include(["web", "dataset", "pdf", "listing"], s.source_type, String(s.source_id))
      assert.match(String(s.accessed_at), /^\d{4}-\d{2}-\d{2}$/, String(s.source_id))
    }
    for (const s of signals) assert.include(["prospect", "competitor"], s.subject.kind, s.signal_id)
  })

  it("records a real run: steps with valid outcomes, kinds and timestamps", () => {
    assert.isNotEmpty(manifest.run_id)
    assert.strictEqual(manifest.topic, "switch-signals")
    assert.isAtLeast(manifest.steps.length, 1)
    const sourceIds = new Set(ids(sources, "source_id"))
    for (const step of manifest.steps) {
      assert.include(["search", "fetch", "parse", "derive"], step.kind, step.step_id)
      assert.include(["success", "retry", "failure"], step.outcome, step.step_id)
      assert.isAtLeast(step.attempts, 1, step.step_id)
      const start = Date.parse(step.started_at)
      const end = Date.parse(step.finished_at)
      assert.isFalse(Number.isNaN(start), step.step_id)
      assert.isFalse(Number.isNaN(end), step.step_id)
      assert.isAtMost(start, end, `${step.step_id} ends before it starts`)
      if (step.source_id !== undefined) assert.isTrue(sourceIds.has(step.source_id), step.step_id)
    }
  })

  it("keeps personal contact details out of every file in the topic and the page", () => {
    const files = fs
      .readdirSync(topic)
      .filter((f) => f.endsWith(".json") || f.endsWith(".jsonl"))
      .map((f) => path.join(topic, f))
    files.push(contentPage)
    assert.isAtLeast(files.length, 6)
    for (const file of files) {
      const text = fs.readFileSync(file, "utf8")
      assert.notMatch(text, EMAIL, `email in ${path.basename(file)}`)
      assert.notMatch(text, PHONE, `phone number in ${path.basename(file)}`)
    }
  })

  // Strict expected failures: each marks a review finding that the ledger does not yet meet. The
  // fixing commit removes the `.fails` and the test must then pass.
  it("rejects a probable customer whose basis names no public mention", () => {
    const fixture: Link = {
      prospect_id: "fp-fixture",
      competitor_id: "fc-fixture",
      kind: "probable_customer",
      basis: "same dispatch yard",
      confidence: "low",
      claim_ids: ["claim-fixture"],
    }
    assert.isDefined(probableCustomerProblem(fixture))
  })

  it("gives every catalogue type an availability", () => {
    for (const entry of catalogue) {
      assert.include(["detected", "partial", "not_available"], String(entry.availability), entry.type)
    }
  })

  it("keeps a posted mechanic role out of the signals", () => {
    assert.strictEqual(signals.filter((s) => s.type === "in_house_mechanic_role").length, 0)
  })

  it("has no signal for a type whose availability is not_available", () => {
    const unavailable = new Set(catalogue.filter((c) => c.availability === "not_available").map((c) => c.type))
    for (const s of signals) assert.isFalse(unavailable.has(s.type), `${s.signal_id} type ${s.type} is not_available`)
  })

  it("grades every Job Bank claim weak, since it rests on search summaries", () => {
    for (const claim of claims) {
      const cited = claim.cited_source_ids as ReadonlyArray<string>
      if (cited.some((id) => id.startsWith("src-jobbank-"))) {
        assert.strictEqual(claim.evidence_strength, "weak", String(claim.claim_id))
      }
    }
  })

  it("cites evidence rows for every distance claim", () => {
    for (const claim of claims) {
      if (!String(claim.text).startsWith("Straight-line distance")) continue
      assert.isAtLeast((claim.evidence_ids as ReadonlyArray<string>).length, 1, String(claim.claim_id))
    }
  })

  it("cites the read listing price for the listed-for-sale claim", () => {
    const claim = claims.find((c) => c.claim_id === "claim-newton-truck-trailer-listing-for-sale")
    assert.include(claim?.evidence_ids as ReadonlyArray<string>, "ev-112")
  })

  it("limits registry_change to a fleet competitor's registration change", () => {
    assert.match(String(catalogue.find((c) => c.type === "registry_change")?.definition), /fleet competitor/)
  })
})
