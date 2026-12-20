import * as fc from "fast-check"
import { describe, expect, it } from "vitest"
import { Areas, decodeFindings, overviewOf } from "#domain/Findings"
import {
  areaOf,
  boardOf,
  inputsOf,
  isKnownProspect,
  type FilterEdit,
  isFiltered,
  matches,
  searchPatchOf,
  visibleRows,
  wholeNumber,
  type ProspectBoard,
  type ProspectInputs
} from "#domain/Prospects"
import { prospectsTopic } from "./prospects-fixture.ts"

// The board is built from the decoded fixture, with the scores the tests choose. Scores are parts that add
// up to the total: fit + signal + proximity = total.
const scores: NonNullable<ProspectInputs["scores"]> = {
  "bravo-construction": { total: 71, fit: 40, signal: 15, proximity: 16 },
  "alpha-hauling": { total: 62, fit: 30, signal: 20, proximity: 12 },
  "delta-works-yard": { total: 48, fit: 25, signal: 10, proximity: 13 },
  "charlie-courier": { total: 35, fit: 20, signal: 5, proximity: 10 }
}
const unscored = (): ProspectBoard => boardOf(decodeFindings([prospectsTopic()]))
const scored = (): ProspectBoard => boardOf(decodeFindings([prospectsTopic()]), { scores })
const ids = (board: ProspectBoard, search: Parameters<typeof visibleRows>[1]) =>
  visibleRows(board, search).map((row) => row.prospect.prospect_id)
const ANY = { sort: "score" as const }

describe("inputsOf", () => {
  it("takes each ranked prospect's parts and its brief from the ranking", () => {
    const ranking = {
      prospect_id: "bravo-construction",
      total: 71,
      fit: 40,
      signal: 15,
      proximity: 16,
      why_now: "Why now, in words.",
      opener: "Hi, a draft opener.",
      reasons: ["A reason."]
    }
    const board = boardOf(decodeFindings([prospectsTopic()]), inputsOf([ranking]))
    const row = board.rows.find((item) => item.prospect.prospect_id === "bravo-construction")
    expect(row?.score).toStrictEqual({ total: 71, fit: 40, signal: 15, proximity: 16 })
    expect(row?.whyNow).toBe("Why now, in words.")
    expect(row?.opener).toBe("Hi, a draft opener.")
    expect(board.scored).toBe(true)
    expect(board.rows.filter((item) => item.score !== undefined)).toHaveLength(1)
  })
})

describe("boardOf", () => {
  it("leaves out the likely existing account and counts it", () => {
    const board = unscored()
    expect(board.rows.map((row) => row.prospect.prospect_id)).not.toContain("echo-existing")
    expect(board.excluded).toBe(1)
  })

  it("reports no scores until they are written, and marks the board scored once they are", () => {
    expect(unscored().rows.every((row) => row.score === undefined)).toBe(true)
    expect(unscored().scored).toBe(false)
    expect(scored().scored).toBe(true)
    expect(scored().rows.find((row) => row.prospect.prospect_id === "bravo-construction")?.score?.total).toBe(71)
  })

  it("picks the strongest signal inside its window as the top signal", () => {
    const bravo = unscored().rows.find((row) => row.prospect.prospect_id === "bravo-construction")
    // The complaint is from 2025, outside its 12 months, so the hiring signal is the top one.
    expect(bravo?.topSignal?.signal.signal_id).toBe("sig-bravo-hiring")
    expect(bravo?.timeline.map((entry) => entry.signal.signal_id)).toEqual(["sig-bravo-hiring", "sig-bravo-complaint"])
    expect(bravo?.timeline.find((entry) => entry.signal.signal_id === "sig-bravo-complaint")?.inWindow).toBe(false)
  })

  it("gives the prospect's sources from its claims, each once", () => {
    const bravo = unscored().rows.find((row) => row.prospect.prospect_id === "bravo-construction")
    expect(bravo?.sources.map((source) => source.source_id)).toEqual(["ps-directory", "ps-news"])
  })

  it("names the provider and the fleet competitor ties", () => {
    const alpha = unscored().rows.find((row) => row.prospect.prospect_id === "alpha-hauling")
    expect(alpha?.provider).toBe("Example Fleet Services Ltd.")
    expect(alpha?.links).toEqual([
      { kind: "probable_customer", competitor: "Example Fleet Services Ltd.", basis: "A public review names it as a customer" }
    ])
  })
})

describe("visibleRows", () => {
  it("ranks by fleet size, then distance, while no score exists", () => {
    expect(ids(unscored(), ANY)).toEqual(["delta-works-yard", "bravo-construction", "alpha-hauling", "charlie-courier"])
  })

  it("ranks by score, with the unscored rows last, once scores exist", () => {
    expect(ids(scored(), ANY)).toEqual(["bravo-construction", "alpha-hauling", "delta-works-yard", "charlie-courier"])
  })

  it("sorts by distance and by fleet size", () => {
    expect(ids(unscored(), { sort: "distance" })).toEqual(["alpha-hauling", "bravo-construction", "delta-works-yard", "charlie-courier"])
    expect(ids(unscored(), { sort: "fleet" })).toEqual(["delta-works-yard", "bravo-construction", "alpha-hauling", "charlie-courier"])
  })

  it("filters by area, sector and the least fleet size", () => {
    expect(ids(unscored(), { ...ANY, area: "Tilbury" })).toEqual(["alpha-hauling"])
    expect(ids(unscored(), { ...ANY, sector: "Construction" })).toEqual(["bravo-construction"])
    expect(ids(unscored(), { ...ANY, fleet: 10 })).toEqual(["delta-works-yard", "bravo-construction"])
  })

  it("filters by a signal type that is inside its window", () => {
    expect(ids(unscored(), { ...ANY, signal: "hiring" })).toEqual(["bravo-construction", "alpha-hauling"])
    // The complaint is outside its window, so no prospect matches it.
    expect(ids(unscored(), { ...ANY, signal: "complaint" })).toEqual([])
  })

  it("filters by minimum score, and a prospect with no score never meets one", () => {
    expect(ids(scored(), { ...ANY, minScore: 50 })).toEqual(["bravo-construction", "alpha-hauling"])
    expect(ids(unscored(), { ...ANY, minScore: 1 })).toEqual([])
  })

  it("treats an empty sector or signal as any", () => {
    expect(isFiltered({ sort: "score", sector: "" })).toBe(false)
    expect(matches({ sort: "score", signal: "" })(unscored().rows[0]!)).toBe(true)
  })
})

describe("the prospects the ranking leaves out", () => {
  it("lists a likely existing account as unranked, so its page can say why it has no row", () => {
    expect(unscored().unranked.map((prospect) => prospect.prospect_id)).toEqual(["echo-existing"])
  })
})

describe("filter edits", () => {
  const fields = (edit: FilterEdit) => Object.keys(searchPatchOf(edit))

  it("changes only its own field, for each control", () => {
    expect(fields({ _tag: "ChangedArea", area: "Tilbury" })).toEqual(["area"])
    expect(fields({ _tag: "ChangedSector", sector: "Construction" })).toEqual(["sector"])
    expect(fields({ _tag: "ChangedFleet", fleet: "12" })).toEqual(["fleet"])
    expect(fields({ _tag: "ChangedSignal", signal: "hiring" })).toEqual(["signal"])
    expect(fields({ _tag: "ChangedMinScore", minScore: "50" })).toEqual(["minScore"])
    expect(fields({ _tag: "ChangedSort", sort: "distance" })).toEqual(["sort"])
  })

  it("clears its filter on an empty box or the any choice, and keeps the URL short for the default sort", () => {
    expect(searchPatchOf({ _tag: "ChangedArea", area: "" })).toEqual({ area: undefined })
    expect(searchPatchOf({ _tag: "ChangedSector", sector: "" })).toEqual({ sector: undefined })
    expect(searchPatchOf({ _tag: "ChangedFleet", fleet: "  " })).toEqual({ fleet: undefined })
    expect(searchPatchOf({ _tag: "ChangedSort", sort: "score" })).toEqual({ sort: undefined })
  })

  it("is no change for a value the control cannot take, so typing does not clear a filter", () => {
    expect(searchPatchOf({ _tag: "ChangedFleet", fleet: "1000" })).toEqual({})
    expect(searchPatchOf({ _tag: "ChangedMinScore", minScore: "150" })).toEqual({})
    expect(searchPatchOf({ _tag: "ChangedMinScore", minScore: "-5" })).toEqual({})
    expect(searchPatchOf({ _tag: "ChangedMinScore", minScore: "4e1" })).toEqual({})
    expect(searchPatchOf({ _tag: "ChangedArea", area: "Atlantis" })).toEqual({})
  })

  it("clears every filter and the sort together", () => {
    expect(Object.keys(searchPatchOf({ _tag: "ClearedFilters" })).sort()).toEqual(
      ["area", "fleet", "minScore", "sector", "signal", "sort"]
    )
  })

  it("parses a printed whole number back to itself, and rejects one above the bound", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 999 }), (n) => {
        expect(wholeNumber(String(n), 999)).toBe(n)
        expect(wholeNumber(String(n), 100) === undefined).toBe(n > 100)
      })
    )
  })

})

// Topics with one file of the prospects fixture replaced, so a test changes one fact and keeps the rest.
const withFile = (name: string, text: string) => {
  const topic = prospectsTopic()
  return { ...topic, files: { ...topic.files, [name]: text } }
}
const fixtureFile = (name: string): ReadonlyArray<Record<string, unknown>> => JSON.parse(prospectsTopic().files[name] ?? "[]")
// One hiring signal of alpha-hauling, on its own, so the observed day alone sets the as-of day.
const hiringOnly = (eventDate: string, observedAt: string) =>
  withFile("signals.json", JSON.stringify([{
    signal_id: `sig-edge-${eventDate}`,
    type: "hiring",
    subject: { kind: "prospect", id: "alpha-hauling" },
    event_date: eventDate,
    observed_at: observedAt,
    strength: 0.5,
    claim_ids: ["pc-hauling-fleet"]
  }]))
const alphaTimeline = (topic: ReturnType<typeof hiringOnly>) =>
  boardOf(decodeFindings([topic])).rows.find((row) => row.prospect.prospect_id === "alpha-hauling")?.timeline

describe("the overview's answers", () => {
  const callsText = (findings: ReturnType<typeof decodeFindings>) => {
    const calls = overviewOf(findings).calls
    return calls.state === "ready" ? calls.text : undefined
  }

  it("does not count the likely existing accounts in the answer to which fleets to call", () => {
    expect(callsText(decodeFindings([prospectsTopic()]))).toBe(
      "4 prospects in the fleet universe are not a likely existing account."
    )
  })

  it("does not count the likely existing accounts when every prospect is one", () => {
    const findings = decodeFindings([prospectsTopic()])
    const allFlagged = { ...findings, prospects: findings.prospects.map((prospect) => ({ ...prospect, likely_existing_account: true })) }
    expect(callsText(allFlagged)).toBe(
      "Every prospect in the fleet universe is a likely existing account, so there is no open call to make."
    )
  })
})

describe("the signal window's end", () => {
  it("counts a hiring signal on the last day of its six-month window", () => {
    // Event 2026-06-15, as-of 2026-12-15: exactly six months, the last day that counts.
    expect(alphaTimeline(hiringOnly("2026-06-15", "2026-12-15"))?.[0]?.inWindow).toBe(true)
  })

  it("counts a signal dated the last day of a month on the same day six months later", () => {
    expect(alphaTimeline(hiringOnly("2026-01-31", "2026-07-31"))?.[0]?.inWindow).toBe(true)
  })

  it("clamps a window's end to the last day of a shorter month", () => {
    // Event 31 August, six months later is 28 February (no 31 February): the end is 28 February.
    expect(alphaTimeline(hiringOnly("2026-08-31", "2027-02-28"))?.[0]?.inWindow).toBe(true)
    expect(alphaTimeline(hiringOnly("2026-08-31", "2027-03-01"))?.[0]?.inWindow).toBe(false)
  })

  it("stops counting a hiring signal the day after its six-month window ends", () => {
    expect(alphaTimeline(hiringOnly("2026-06-15", "2026-12-16"))?.[0]?.inWindow).toBe(false)
  })

  it("stops counting a signal dated the last day of a month the day after its window ends", () => {
    expect(alphaTimeline(hiringOnly("2026-01-31", "2026-08-01"))?.[0]?.inWindow).toBe(false)
  })
})

describe("the catalogue's availability", () => {
  it("drops the signals of a type the decoded catalogue marks not_available, with no raw read", () => {
    const catalogue = fixtureFile("catalogue.json").map((entry) =>
      entry.type === "in_house_mechanic_role" ? { ...entry, availability: "not_available" } : entry
    )
    const board = boardOf(decodeFindings([withFile("catalogue.json", JSON.stringify(catalogue))]))
    const alpha = board.rows.find((row) => row.prospect.prospect_id === "alpha-hauling")
    expect(alpha?.timeline.map((entry) => entry.signal.type)).not.toContain("in_house_mechanic_role")
    expect(board.signalTypes.map((signal) => signal.type)).not.toContain("in_house_mechanic_role")
  })
  // The checks below use their own predicates, not the code's regex or lookup: a digit is a character between
  // "0" and "9", and an area is matched by exact equality with a name the contract lists.
  const isDigit = (c: string): boolean => c >= "0" && c <= "9"
  const isDigitText = (text: string): boolean => text.length >= 1 && text.length <= 3 && [...text].every(isDigit)

  it("parses a digit string within the bound to its number, and none above it", () => {
    fc.assert(
      fc.property(fc.stringMatching(/^[0-9]{1,3}$/), fc.constantFrom(100, 999), (text, most) => {
        const value = Number(text)
        expect(wholeNumber(text, most)).toBe(value <= most ? value : undefined)
      })
    )
  })

  it("rejects any text with a character that is not a digit, and parses every other", () => {
    fc.assert(
      fc.property(fc.oneof(fc.string(), fc.stringMatching(/^[0-9 eE+.-]{0,5}$/)), (text) => {
        const result = wholeNumber(text, 999)
        if (isDigitText(text)) {
          expect(result).toBe(Number(text))
        } else {
          expect(result).toBeUndefined()
        }
      })
    )
  })

  it("parses an area name exactly, and no area with a character added before or after it", () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...Areas),
        fc.constantFrom(" ", "x", "\t", "s"),
        (area, extra) => {
          expect(areaOf(area)).toBe(area)
          expect(areaOf(`${area}${extra}`)).toBeUndefined()
          expect(areaOf(`${extra}${area}`)).toBeUndefined()
        }
      )
    )
  })
})

describe("isKnownProspect", () => {
  const findings = decodeFindings([prospectsTopic()])

  it("knows a ranked prospect and a flagged one, since both have a record", () => {
    expect(isKnownProspect(findings, "alpha-hauling")).toBe(true)
    expect(isKnownProspect(findings, "echo-existing")).toBe(true)
  })

  it("does not know an id with no record", () => {
    expect(isKnownProspect(findings, "no-such-prospect")).toBe(false)
    expect(isKnownProspect(findings, "Alpha-Hauling")).toBe(false)
  })
})
