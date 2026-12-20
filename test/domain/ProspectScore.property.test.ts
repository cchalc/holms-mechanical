import { describe, expect, it } from "vitest"
import { checkProperty, gen, type PropertyReport } from "@anomaly/tear/pbt"
import {
  type ProspectInput,
  rankProspects,
  REFERENCE_DATE,
  score,
  type ScoringSignal,
  type SwitchSignal
} from "#domain/ProspectScore"

// Property tests for the prospect score (#37). Each rule must hold for every generated input. The
// alphabets are small on purpose, so edges such as the window boundary, ties and a zero distance
// come up often; tear shrinks any failure to a minimal case.
//

// The window in whole days: calendar months back from the reference date, with the cutoff day inside it.
// This is the research rule (setUTCMonth), so a generated event is in the window exactly when the
// ledger counts it.
const windowDaysFor = (months: number): number => {
  const cutoff = new Date(`${REFERENCE_DATE}T00:00:00Z`)
  cutoff.setUTCMonth(cutoff.getUTCMonth() - months)
  return (Date.parse(`${REFERENCE_DATE}T00:00:00Z`) - cutoff.getTime()) / 86_400_000
}

const daysBefore = (date: string, days: number): string => {
  const out = new Date(Date.parse(`${date}T00:00:00Z`) - days * 86_400_000)
  return out.toISOString().slice(0, 10)
}

const verified = (report: PropertyReport): void => {
  expect(report.status, report.failure?.message ?? "property held").toBe("passed")
}

const unit = gen.int(0, 100).map((n) => n / 100)
const windowMonths = gen.constantFrom(6, 12, 24)
const signalType = gen.constantFrom("fleet_hiring", "provider_complaint", "prospect_ownership_change")

// A signal with its age in days before the reference date. Ages past the window are expired.
const signalGen = gen
  .record({
    type: signalType,
    ageDays: gen.int(0, 900),
    strength: unit,
    base_strength: unit,
    window_months: windowMonths
  })
  .map(
    ({ type, ageDays, strength, base_strength, window_months }): ScoringSignal => ({
      type,
      event_date: daysBefore(REFERENCE_DATE, ageDays),
      strength,
      base_strength,
      window_months
    })
  )

// An in-window signal: its age is below the window, so it counts.
const inWindowGen = gen
  .record({ type: signalType, strength: unit, base_strength: unit, window_months: windowMonths, pick: gen.int(0, 999) })
  .map(({ type, strength, base_strength, window_months, pick }): ScoringSignal => {
    const windowDays = windowDaysFor(window_months)
    return {
      type,
      event_date: daysBefore(REFERENCE_DATE, pick % windowDays),
      strength,
      base_strength,
      window_months
    }
  })

const prospectGen = gen
  .record({
    distance: gen.int(0, 30),
    fleetMin: gen.int(0, 150),
    fleetExtra: gen.int(0, 50),
    confidence: gen.constantFrom("high", "medium", "low"),
    vehicles: gen.array(
      gen.constantFrom("vans", "straight trucks", "tractors", "trailers", "tow trucks (category only)"),
      { maxLength: 3 }
    ),
    cvse: gen.constantFrom("high", "medium", "low"),
    existing: gen.bool(),
    nearListed: gen.bool()
  })
  .map(
    (raw): ProspectInput => ({
      prospect_id: "p-generated",
      name: "Generated prospect",
      area: "Tilbury",
      sector: "Trucking and freight",
      distance_km: raw.distance,
      fleet_size: { min: raw.fleetMin, max: raw.fleetMin + raw.fleetExtra, confidence: raw.confidence },
      vehicle_types: raw.vehicles,
      cvse_likelihood: raw.cvse,
      likely_existing_account: raw.existing,
      near_listed_competitor: raw.nearListed
    })
  )

describe("prospect score (properties)", () => {
  it("the total stays within 0 to 100", async () => {
    verified(
      checkProperty(prospectGen, gen.array(signalGen, { maxLength: 6 }), (prospect, signals) => {
        const result = score(prospect, signals, REFERENCE_DATE)
        expect(result.total >= 0 && result.total <= 100, "total-in-range").toBe(true)
      })
    )
  })

  it("adding an in-window signal never lowers the score", async () => {
    verified(
      checkProperty(prospectGen, gen.array(signalGen, { maxLength: 4 }), inWindowGen, (prospect, signals, extra) => {
        const before = score(prospect, signals, REFERENCE_DATE)
        const after = score(prospect, [...signals, extra], REFERENCE_DATE)
        expect(after.total >= before.total, "total-not-lowered").toBe(true)
        expect(after.signal >= before.signal, "signal-not-lowered").toBe(true)
      })
    )
  })

  it("a newer signal of the same type scores at least as high as an older one", async () => {
    verified(
      checkProperty(inWindowGen, gen.int(0, 999), gen.int(0, 999), prospectGen, (template, a, b, prospect) => {
        // Both ages are in the window, then ordered: the smaller age is the newer event.
        const windowDays = windowDaysFor(template.window_months)
        const x = a % windowDays
        const y = b % windowDays
        const make = (ageDays: number): ScoringSignal => ({
          ...template,
          event_date: daysBefore(REFERENCE_DATE, ageDays)
        })
        const newer = score(prospect, [make(Math.min(x, y))], REFERENCE_DATE)
        const older = score(prospect, [make(Math.max(x, y))], REFERENCE_DATE)
        expect(newer.signal >= older.signal, "newer-signal-at-least-older").toBe(true)
        expect(newer.total >= older.total, "newer-total-at-least-older").toBe(true)
      })
    )
  })

  it("a closer prospect scores at least as high as an identical farther one", async () => {
    verified(
      checkProperty(
        prospectGen,
        gen.array(signalGen, { maxLength: 4 }),
        gen.int(0, 30),
        gen.int(0, 30),
        (prospect, signals, a, b) => {
          const near = score({ ...prospect, distance_km: Math.min(a, b) }, signals, REFERENCE_DATE)
          const far = score({ ...prospect, distance_km: Math.max(a, b) }, signals, REFERENCE_DATE)
          expect(near.proximity >= far.proximity, "proximity-not-farther-higher").toBe(true)
          expect(near.total >= far.total, "total-not-farther-higher").toBe(true)
        }
      )
    )
  })

  it("the parts are whole numbers within their maxima and sum to the total", async () => {
    verified(
      checkProperty(prospectGen, gen.array(signalGen, { maxLength: 6 }), (prospect, signals) => {
        const result = score(prospect, signals, REFERENCE_DATE)
        for (const part of [result.fit, result.signal, result.proximity, result.total]) {
          expect(Number.isInteger(part), "part-is-integer").toBe(true)
        }
        expect(result.fit >= 0 && result.fit <= 40, "fit-in-range").toBe(true)
        expect(result.signal >= 0 && result.signal <= 40, "signal-in-range").toBe(true)
        expect(result.proximity >= 0 && result.proximity <= 20, "proximity-in-range").toBe(true)
        expect(result.fit + result.signal + result.proximity, "parts-sum-to-total").toBe(result.total)
      })
    )
  })

  it("an expired signal contributes nothing to any part", async () => {
    verified(
      checkProperty(
        prospectGen,
        gen.array(signalGen, { maxLength: 4 }),
        windowMonths,
        gen.int(0, 400),
        (prospect, signals, months, extraDays) => {
          // The cutoff day is the last in-window day, so the first expired age is the day after it.
          const expired: ScoringSignal = {
            type: "fleet_hiring",
            event_date: daysBefore(REFERENCE_DATE, windowDaysFor(months) + 1 + extraDays),
            strength: 1,
            base_strength: 1,
            window_months: months
          }
          const before = score(prospect, signals, REFERENCE_DATE)
          const after = score(prospect, [...signals, expired], REFERENCE_DATE)
          expect(after.signal, "expired-adds-no-signal").toBe(before.signal)
          expect(after.total, "expired-adds-no-total").toBe(before.total)
        }
      )
    )
  })

  it("likely existing accounts never appear in the ranking, and every other prospect does", async () => {
    verified(
      checkProperty(gen.array(prospectGen, { maxLength: 6 }), (generated) => {
        const prospects = generated.map((p, i) => ({ ...p, prospect_id: `p-${i}` }))
        const signals: ReadonlyArray<SwitchSignal> = []
        const ranked = rankProspects({
          prospects,
          signals,
          catalogue: [],
          links: [],
          reference_date: REFERENCE_DATE
        })
        const ids = new Set(ranked.map((r) => r.prospect_id))
        const existing = prospects.filter((p) => p.likely_existing_account).map((p) => p.prospect_id)
        expect(existing.some((id) => ids.has(id)), "existing-account-excluded").toBe(false)
        expect(ranked.length, "every-other-prospect-ranked").toBe(prospects.length - existing.length)
      })
    )
  })

  it("holds the signal part to 40 however many strong signals there are, near a listed competitor or not", async () => {
    // Strong, current signals saturate the signal part, so the bonus would push it past 40 without the cap.
    const strongSignals = gen.int(1, 12).map((count) =>
      Array.from(
        { length: count },
        (): ScoringSignal => ({
          type: "fleet_hiring",
          event_date: REFERENCE_DATE,
          strength: 1,
          base_strength: 1,
          window_months: 6
        })
      )
    )
    verified(
      checkProperty(prospectGen, strongSignals, (prospect, signals) => {
        const plain = score({ ...prospect, near_listed_competitor: false }, signals, REFERENCE_DATE)
        const nearby = score({ ...prospect, near_listed_competitor: true }, signals, REFERENCE_DATE)
        expect(plain.signal <= 40, "signal-capped-plain").toBe(true)
        expect(nearby.signal <= 40, "signal-capped-nearby").toBe(true)
        expect(nearby.signal, "signal-saturates-at-the-cap").toBe(40)
        expect(nearby.fit + nearby.signal + nearby.proximity, "parts-sum-to-total-at-cap").toBe(nearby.total)
      })
    )
  })
})
