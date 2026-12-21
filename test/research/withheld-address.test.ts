import { assert, describe, it } from "@effect/vitest"
import * as fs from "node:fs"
import * as path from "node:path"

// A prospect whose address is withheld in the public ledger must not have a street address in any claim
// or evidence under its id, and its published distances must not let anyone narrow its point. The checks
// are generic: a street number followed by a street word. They name no address, so the test itself holds
// no personal data.

const root = path.resolve(import.meta.dirname, "../..")
const readJson = <A>(file: string): A => JSON.parse(fs.readFileSync(path.join(root, file), "utf8")) as A
const readLines = (file: string): ReadonlyArray<Record<string, unknown>> =>
  fs
    .readFileSync(path.join(root, file), "utf8")
    .split("\n")
    .filter((line) => line.trim() !== "")
    .map((line) => JSON.parse(line) as Record<string, unknown>)

interface Prospect {
  readonly prospect_id: string
  readonly address: string
  readonly location: { readonly lat: number; readonly lon: number }
  readonly distance_km: number
  readonly claim_ids: ReadonlyArray<string>
}

// "123 Main Street", "4-123 MAIN ST", "7504 Vantage Place": a number, an optional second number,
// then up to three words and a street word.
const STREET = /\b\d{1,6}[A-Za-z]?(?:[ -]+\d{1,6}[A-Za-z]?)?\s+(?:[A-Za-z]+\s+){0,3}(?:Ave|Avenue|St|Street|Rd|Road|Way|Dr|Drive|Pl|Place|Blvd|Boulevard|Cres|Crescent|Lane|Ln|Ct|Court|Hwy|Highway|Parkway|Pkwy|Trail|Terrace)\b/i

// The shop's own street is public (content/fleet-universe.md), so it is exempt from the street check.
const PUBLIC_STREETS = ["7504 Vantage Place"]
const hasStreet = (text: string): boolean =>
  STREET.test(PUBLIC_STREETS.reduce((rest, street) => rest.split(street).join(""), text))

// The published location is rounded to 2 decimals. Text may carry a finer coordinate only for the public
// points: the Newton area centroid and the shop.
const SHOP = { lat: 49.14, lon: -123.0068 }
const PUBLIC_COORDS: ReadonlySet<string> = new Set(["49.140911", "-122.850655", "49.1400", "-123.0068"])
const FINE_COORD = /-?\d+\.\d{3,}/g
const fineCoords = (text: string): ReadonlyArray<string> =>
  (text.match(FINE_COORD) ?? []).filter((coord) => !PUBLIC_COORDS.has(coord))
const decimalsOf = (n: number): number => {
  const s = String(n)
  const dot = s.indexOf(".")
  return dot < 0 ? 0 : s.length - dot - 1
}

// Great-circle distance in km (haversine, mean Earth radius 6371 km).
const haversineKm = (a: { lat: number; lon: number }, b: { lat: number; lon: number }): number => {
  const rad = (deg: number): number => (deg * Math.PI) / 180
  const dLat = rad(b.lat - a.lat)
  const dLon = rad(b.lon - a.lon)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2
  return 2 * 6371 * Math.asin(Math.sqrt(h))
}

// The withheld prospects are pinned by id, so the check cannot pass by renaming a withheld address away.
const WITHHELD_IDS: ReadonlyArray<string> = ["fp-ready-to-haul-transportation"]

const prospects = readJson<ReadonlyArray<Prospect>>("research/fleet-universe/prospects.json")
const claims = [
  ...readLines("research/fleet-universe/claims.jsonl"),
  ...readLines("research/switch-signals/claims.jsonl")
]
const evidence = [
  ...readLines("research/fleet-universe/evidence.jsonl"),
  ...readLines("research/switch-signals/evidence.jsonl")
]
const withheld = WITHHELD_IDS.map((id) => {
  const found = prospects.find((p) => p.prospect_id === id)
  if (found === undefined) throw new Error(`withheld prospect ${id} is missing from prospects.json`)
  return found
})

// A prospect's claims: its own claim_ids, and any claim that names its slug (the switch-signals ledger
// keeps its own claims under the slug). Evidence is what those claims cite, plus evidence named by slug.
const slugOf = (id: string): string => id.replace(/^fp-/, "")
const claimsOf = (p: Prospect): ReadonlyArray<Record<string, unknown>> =>
  claims.filter((c) => {
    const id = String(c.claim_id)
    return p.claim_ids.includes(id) || id.includes(`-${slugOf(p.prospect_id)}-`) || id.endsWith(`-${slugOf(p.prospect_id)}`)
  })
const evidenceOf = (p: Prospect): ReadonlyArray<Record<string, unknown>> => {
  const cited = new Set(claimsOf(p).flatMap((c) => (c.evidence_ids as ReadonlyArray<string>) ?? []))
  return evidence.filter((e) => cited.has(String(e.evidence_id)) || String(e.evidence_id).includes(slugOf(p.prospect_id)))
}

describe("withheld prospect addresses", () => {
  for (const p of withheld) {
    it(`${p.prospect_id}: the address is withheld and names no street`, () => {
      assert.include(p.address, "withheld", `${p.prospect_id} address is not marked withheld`)
      assert.isFalse(hasStreet(p.address), `street address in the address of ${p.prospect_id}`)
    })

    it(`${p.prospect_id}: no claim or evidence under it names a street address`, () => {
      const own = claimsOf(p)
      assert.isAtLeast(own.length, 1, `${p.prospect_id} has no claims to check`)
      for (const c of own) {
        assert.isFalse(hasStreet(String(c.text)), `street address in claim ${String(c.claim_id)}`)
      }
      for (const e of evidenceOf(p)) {
        const id = String(e.evidence_id)
        assert.isFalse(hasStreet(String(e.quote)), `street address in quote of ${id}`)
        assert.isFalse(hasStreet(String(e.locator)), `street address in locator of ${id}`)
      }
    })

    it(`${p.prospect_id}: published location is rounded to 2 decimals`, () => {
      assert.isAtMost(decimalsOf(p.location.lat), 2, `lat of ${p.prospect_id} is finer than 2 decimals`)
      assert.isAtMost(decimalsOf(p.location.lon), 2, `lon of ${p.prospect_id} is finer than 2 decimals`)
    })

    it(`${p.prospect_id}: no claim, quote or locator carries a finer coordinate than the public points`, () => {
      for (const c of claimsOf(p)) {
        const id = String(c.claim_id)
        assert.deepEqual(fineCoords(String(c.text)), [], `fine coordinate in claim ${id}`)
      }
      for (const e of evidenceOf(p)) {
        const id = String(e.evidence_id)
        assert.deepEqual(fineCoords(String(e.quote)), [], `fine coordinate in quote of ${id}`)
        assert.deepEqual(fineCoords(String(e.locator)), [], `fine coordinate in locator of ${id}`)
      }
    })

    it(`${p.prospect_id}: distance_km is the x1.3 driving estimate from the published rounded point`, () => {
      const driving = Math.round(haversineKm(p.location, SHOP) * 1.3 * 10) / 10
      assert.strictEqual(p.distance_km, driving, `distance_km of ${p.prospect_id} is not computed from the rounded point`)
    })
  }
})
