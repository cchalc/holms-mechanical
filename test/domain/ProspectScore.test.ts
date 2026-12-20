import { describe, expect, it } from "vitest"
import {
  draftOpener,
  type ProspectInput,
  rankProspects,
  REFERENCE_DATE,
  score,
  type ScoringSignal,
  signalValue,
  type SwitchSignal,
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
    expect(nearby.reasons.join(" ")).toMatch(/near a competitor that may be listed for sale/i)
  })

  it("gives the proximity band points by distance", () => {
    expect(score(fleet({ distance_km: 1.5 }), [], REFERENCE_DATE).proximity).toBe(20)
    expect(score(fleet({ distance_km: 4 }), [], REFERENCE_DATE).proximity).toBe(15)
    expect(score(fleet({ distance_km: 30 }), [], REFERENCE_DATE).proximity).toBe(0)
  })
})

describe("draft opener", () => {
  it("leads with CVSE inspections when CVSE likelihood is high and trailers or trucks are present", () => {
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

  it("qualifies every courtesy-car offer as subject to availability, as the brand brief does", () => {
    for (const opener of [
      draftOpener(fleet({ vehicle_types: ["vans"], cvse_likelihood: "low" })),
      draftOpener(fleet({ vehicle_types: ["trailers", "vans"] }))
    ]) {
      expect(opener).toMatch(/courtesy cars, subject to availability/)
    }
  })
})

describe("catalogue types that are not available publicly", () => {
  const complaint: ScoringSignal = {
    type: "provider_complaint",
    event_date: REFERENCE_DATE,
    strength: 1,
    base_strength: 1,
    window_months: 12,
    availability: "not_available"
  }

  it("count nothing in the score when availability is not_available", () => {
    expect(score(fleet({}), [complaint], REFERENCE_DATE).signal).toBe(0)
  })

  it("are dropped from the ranking too, so they add no signal points", () => {
    const signal: SwitchSignal = {
      signal_id: "sig-test-complaint",
      type: "provider_complaint",
      subject: { kind: "prospect", id: "p-test" },
      event_date: REFERENCE_DATE,
      observed_at: REFERENCE_DATE,
      strength: 1,
      claim_ids: ["claim-test"]
    }
    const [row] = rankProspects({
      prospects: [fleet({})],
      signals: [signal],
      catalogue: [{ type: "provider_complaint", base_strength: 1, window_months: 12, availability: "not_available" }],
      links: [],
      reference_date: REFERENCE_DATE
    })
    expect(row?.signal).toBe(0)
  })
})

describe("the ranking gives every row a draft opener", () => {
  it("gives a non-empty opener to every ranked prospect, not only the top 15", () => {
    const prospects = Array.from({ length: 16 }, (_, i) => fleet({ prospect_id: `p-${i}`, distance_km: i }))
    const ranked = rankProspects({ prospects, signals: [], catalogue: [], links: [], reference_date: REFERENCE_DATE })
    expect(ranked).toHaveLength(16)
    for (const row of ranked) {
      expect(typeof row.opener, `opener for ${row.prospect_id}`).toBe("string")
      expect(row.opener?.length ?? 0, `opener length for ${row.prospect_id}`).toBeGreaterThan(0)
    }
  })
})

// Strict expected failures for the review of PR #86. Each marks a finding the score does not yet
// meet. The fixing commit removes the `.fails`, and the test must then pass.

describe("switch-signal window is calendar months, inclusive, as the research rule counts it", () => {
  const sixMonthHiring = (eventDate: string): ScoringSignal => ({
    type: "fleet_hiring",
    event_date: eventDate,
    strength: 1,
    base_strength: 1,
    window_months: 6
  })

  // Boundary witnesses: the cutoff day is the last in-window day, and the day before it is the first
  // day after the window.
  it("counts the cutoff day, 2026-06-20, as inside a six-month window on 2026-12-20", () => {
    expect(signalValue(sixMonthHiring("2026-06-20"), REFERENCE_DATE).inWindow).toBe(true)
    expect(signalValue(sixMonthHiring("2026-06-19"), REFERENCE_DATE).inWindow).toBe(false)
  })

  it("gives the twelve-month window the same inclusive cutoff: 2025-12-20 in, 2025-12-19 out", () => {
    const twelve = (eventDate: string): ScoringSignal => ({ ...sixMonthHiring(eventDate), window_months: 12 })
    expect(signalValue(twelve("2025-12-20"), REFERENCE_DATE).inWindow).toBe(true)
    expect(signalValue(twelve("2025-12-19"), REFERENCE_DATE).inWindow).toBe(false)
  })

  it("does not call an event on 2026-06-20 outside its window", () => {
    const result = score(fleet({}), [sixMonthHiring("2026-06-20")], REFERENCE_DATE)
    expect(result.reasons.join(" ")).not.toMatch(/outside its 6-month window/)
  })
})

describe("the listed-competitor bonus is stated as unconfirmed", () => {
  const listing: SwitchSignal = {
    signal_id: "sig-test-listing",
    type: "competitor_sold_or_listed",
    subject: { kind: "competitor", id: "fc-test-listing" },
    event_date: "2026-07-21",
    observed_at: "2026-07-21",
    strength: 0.4,
    claim_ids: ["claim-test"]
  }

  it("says in the reasons that the listing may be unconfirmed and that nearness is not evidence of a customer", () => {
    const result = score(fleet({ near_listed_competitor: true }), [], REFERENCE_DATE)
    expect(result.reasons.join(" ")).toMatch(/may be listed for sale \(the listing is unconfirmed; proximity only\)/)
    expect(result.reasons.join(" ")).toMatch(/not evidence that it is a customer/)
  })

  it("says in the why-now line that the listing may be unconfirmed", () => {
    const [row] = rankProspects({
      prospects: [fleet({})],
      signals: [listing],
      catalogue: [{ type: "competitor_sold_or_listed", base_strength: 0.8, window_months: 24, availability: "partial" }],
      links: [{ prospect_id: "p-test", competitor_id: "fc-test-listing", kind: "nearby_fleet" }],
      reference_date: REFERENCE_DATE
    })
    expect(row?.why_now).toMatch(/may be listed for sale \(the listing is unconfirmed; proximity only\)/)
  })
})

describe("the CVSE opener says only what the brand brief supports", () => {
  it("leads with CVSE inspections for trailers and trucks, with no calendar or renewal promise", () => {
    const opener = draftOpener(fleet({ vehicle_types: ["trailers"] }))
    expect(opener).toMatch(/We do CVSE inspections for trailers and trucks\. /)
    expect(opener).not.toMatch(/calendar|renewal dates|one contact/)
  })

  it("says a courtesy car means nobody is stranded while a unit is in, for van and truck fleets", () => {
    const opener = draftOpener(fleet({ vehicle_types: ["vans"], cvse_likelihood: "low" }))
    expect(opener).toMatch(/We also have courtesy cars, subject to availability, so nobody is stranded while a unit is in\./)
    expect(opener).not.toMatch(/keep working/)
  })
})

describe("the mechanic-role label", () => {
  it.fails("describes a dropped in-house mechanic role, which may now need an outside shop", () => {
    const signal: SwitchSignal = {
      signal_id: "sig-test-mechanic",
      type: "in_house_mechanic_role",
      subject: { kind: "prospect", id: "p-test" },
      event_date: "2026-12-01",
      observed_at: "2026-12-01",
      strength: 1,
      claim_ids: ["claim-test"]
    }
    const [row] = rankProspects({
      prospects: [fleet({})],
      signals: [signal],
      catalogue: [{ type: "in_house_mechanic_role", base_strength: 1, window_months: 6, availability: "partial" }],
      links: [],
      reference_date: REFERENCE_DATE
    })
    expect(row?.why_now).toMatch(/Dropped an in-house mechanic role/)
    expect(row?.why_now).toMatch(/It may now need an outside shop\./)
    expect(row?.why_now).not.toMatch(/Posted a mechanic role/)
  })
})
