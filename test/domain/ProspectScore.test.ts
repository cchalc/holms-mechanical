import { describe, expect, it } from "vitest"
import {
  draftOpener,
  type ProspectInput,
  REFERENCE_DATE,
  score,
  WEIGHTS
} from "#domain/ProspectScore"

// Unit tests for the prospect score (#37): Holm's fit reflects what the shop does. Tractor-heavy
// fleets fit less, trailer CVSE work still fits, vans fit best.

const fleet = (overrides: Partial<ProspectInput>): ProspectInput => ({
  prospect_id: "p-test",
  name: "Test Fleet",
  area: "Tilbury",
  sector: "Trucking and freight",
  distance_km: 2,
  fleet_size: { min: 20, max: 20, confidence: "high" },
  vehicle_types: ["tractors", "trailers"],
  cvse_likelihood: "high",
  likely_existing_account: false,
  near_listed_competitor: false,
  ...overrides
})

describe("weights", () => {
  it("give the three parts 40, 40 and 20 points, which add to 100", () => {
    expect(WEIGHTS.fit.max + WEIGHTS.signal.max + WEIGHTS.proximity.max).toBe(100)
    expect(WEIGHTS.fit.max).toBe(40)
    expect(WEIGHTS.signal.max).toBe(40)
    expect(WEIGHTS.proximity.max).toBe(20)
  })
})

describe("fit reflects Holm's shop", () => {
  it("scores a van fleet above a tractor-only fleet of the same size and CVSE likelihood", () => {
    const vans = score(fleet({ vehicle_types: ["vans"] }), [], REFERENCE_DATE)
    const tractors = score(fleet({ vehicle_types: ["tractors"] }), [], REFERENCE_DATE)
    expect(vans.fit).toBeGreaterThan(tractors.fit)
  })

  it("scores a trailer fleet above a tractor-and-trailer fleet of the same size", () => {
    const trailers = score(fleet({ vehicle_types: ["trailers"] }), [], REFERENCE_DATE)
    const mixed = score(fleet({ vehicle_types: ["tractors", "trailers"] }), [], REFERENCE_DATE)
    expect(trailers.fit).toBeGreaterThan(mixed.fit)
  })

  it("still gives a tractor fleet with high CVSE likelihood more fit than the same fleet with low CVSE", () => {
    const high = score(fleet({ vehicle_types: ["tractors"], cvse_likelihood: "high" }), [], REFERENCE_DATE)
    const low = score(fleet({ vehicle_types: ["tractors"], cvse_likelihood: "low" }), [], REFERENCE_DATE)
    expect(high.fit).toBeGreaterThan(low.fit)
  })

  it("gives a very large fleet less fleet-size fit than a mid-sized one", () => {
    const mid = score(fleet({ fleet_size: { min: 20, max: 30, confidence: "high" } }), [], REFERENCE_DATE)
    const huge = score(fleet({ fleet_size: { min: 254, max: 254, confidence: "high" } }), [], REFERENCE_DATE)
    expect(mid.fit).toBeGreaterThan(huge.fit)
  })

  it("caps the fleet-size points of a low-confidence size estimate", () => {
    const sure = score(fleet({ fleet_size: { min: 10, max: 20, confidence: "high" }, vehicle_types: ["vans"] }), [], REFERENCE_DATE)
    const guess = score(fleet({ fleet_size: { min: 10, max: 20, confidence: "low" }, vehicle_types: ["vans"] }), [], REFERENCE_DATE)
    expect(guess.fit).toBeLessThan(sure.fit)
    expect(WEIGHTS.fit.lowConfidenceFleetCap).toBeLessThan(WEIGHTS.fit.fleetSizeMax)
  })

  it("says in its reasons why a tractor fleet fits less", () => {
    const result = score(fleet({ vehicle_types: ["tractors"] }), [], REFERENCE_DATE)
    expect(result.reasons.join(" ")).toMatch(/tractors/i)
  })
})

describe("signal and proximity", () => {
  it("gives no signal points without signals", () => {
    expect(score(fleet({}), [], REFERENCE_DATE).signal).toBe(0)
  })

  it("gives the nearby-listed-competitor bonus only as a small, named addition", () => {
    const plain = score(fleet({ near_listed_competitor: false }), [], REFERENCE_DATE)
    const nearby = score(fleet({ near_listed_competitor: true }), [], REFERENCE_DATE)
    expect(nearby.signal - plain.signal).toBe(WEIGHTS.signal.nearbyListedBonus)
    expect(WEIGHTS.signal.nearbyListedBonus).toBeLessThanOrEqual(3)
    expect(nearby.reasons.join(" ")).toMatch(/near a competitor that is listed for sale/i)
  })

  it("gives the proximity band points by distance", () => {
    expect(score(fleet({ distance_km: 1.5 }), [], REFERENCE_DATE).proximity).toBe(20)
    expect(score(fleet({ distance_km: 4 }), [], REFERENCE_DATE).proximity).toBe(15)
    expect(score(fleet({ distance_km: 30 }), [], REFERENCE_DATE).proximity).toBe(0)
  })
})

describe("draft opener", () => {
  it("leads with the CVSE calendar when CVSE likelihood is high and trailers or trucks are present", () => {
    const opener = draftOpener(fleet({ vehicle_types: ["trailers"] }))
    expect(opener).toMatch(/CVSE/)
    const courtesy = opener.indexOf("courtesy")
    expect(courtesy === -1 || opener.indexOf("CVSE") < courtesy, "CVSE comes before the courtesy car").toBe(true)
  })

  it("offers a courtesy car to a van fleet with no CVSE lead", () => {
    const opener = draftOpener(fleet({ vehicle_types: ["vans"], cvse_likelihood: "low" }))
    expect(opener).toMatch(/courtesy car/)
    expect(opener).not.toMatch(/CVSE/)
  })

  it("keeps to the brand voice: no em or en dashes, no premium, no scare words", () => {
    const samples = [
      draftOpener(fleet({ vehicle_types: ["trailers"] })),
      draftOpener(fleet({ vehicle_types: ["vans"], cvse_likelihood: "low" })),
      draftOpener(fleet({ vehicle_types: ["tractors"] }))
    ]
    for (const text of samples) {
      expect(text).not.toMatch(/[–—]/)
      expect(text.toLowerCase()).not.toMatch(/premium|dangerous|before it's too late|cheap/)
    }
  })
})
