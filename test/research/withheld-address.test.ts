import { assert, describe, it } from "@effect/vitest"
import * as fs from "node:fs"
import * as path from "node:path"

// A prospect whose address is withheld in the public ledger (its address contains "withheld") must not
// have a street address in any claim or evidence under its id. The check is generic: a street number
// followed by a street word. It names no address, so the test itself holds no personal data.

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
  readonly claim_ids: ReadonlyArray<string>
}

// "123 Main Street", "4-123 MAIN ST", "7504 Vantage Place": a number, an optional second number,
// then a street word.
const STREET = /\b\d{1,6}[A-Za-z]?(?:[ -]+\d{1,6}[A-Za-z]?)?\s+(?:[A-Za-z]+\s+)?(?:Ave|Avenue|St|Street|Rd|Road|Way|Dr|Drive|Pl|Place|Blvd|Boulevard|Cres|Crescent|Lane|Ln|Ct|Court|Hwy|Highway|Parkway|Pkwy|Trail|Terrace)\b/i

// The shop's own street is public (content/fleet-universe.md), so it is exempt from the street check.
const PUBLIC_STREETS = ["7504 Vantage Place"]
const hasStreet = (text: string): boolean =>
  STREET.test(PUBLIC_STREETS.reduce((rest, street) => rest.split(street).join(""), text))

// The published location is rounded to 2 decimals. A quote may carry a finer coordinate only for the
// public points: the Newton area centroid and the shop.
const PUBLIC_COORDS: ReadonlySet<string> = new Set(["49.140911", "-122.850655", "49.1400", "-123.0068"])
const FINE_COORD = /-?\d+\.\d{3,}/g
const fineCoords = (text: string): ReadonlyArray<string> =>
  (text.match(FINE_COORD) ?? []).filter((coord) => !PUBLIC_COORDS.has(coord))
const decimalsOf = (n: number): number => {
  const s = String(n)
  const dot = s.indexOf(".")
  return dot < 0 ? 0 : s.length - dot - 1
}

const prospects = readJson<ReadonlyArray<Prospect>>("research/fleet-universe/prospects.json")
const claims = [
  ...readLines("research/fleet-universe/claims.jsonl"),
  ...readLines("research/switch-signals/claims.jsonl")
]
const evidence = [
  ...readLines("research/fleet-universe/evidence.jsonl"),
  ...readLines("research/switch-signals/evidence.jsonl")
]
const withheld = prospects.filter((p) => p.address.includes("withheld"))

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

    it(`${p.prospect_id}: no evidence quote carries a finer coordinate than the public points`, () => {
      for (const e of evidenceOf(p)) {
        const id = String(e.evidence_id)
        assert.deepEqual(fineCoords(String(e.quote)), [], `fine coordinate in quote of ${id}`)
      }
    })
  }
})
