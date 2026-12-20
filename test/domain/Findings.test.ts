import { describe, expect, it } from "vitest"
import {
  type ChannelPlay,
  decodeFindings,
  emptyFindings,
  type Findings,
  overviewOf,
  type Segment,
  segmentSize,
  type TopicInput,
  topicInputs
} from "#domain/Findings"
import { fixtureTopic } from "./findings-fixture.ts"

// The fixture topic with one of its files replaced.
const withFile = (name: string, text: string) => {
  const topic = fixtureTopic()
  return { ...topic, files: { ...topic.files, [name]: text } }
}

describe("decodeFindings", () => {
  it("decodes the fixture ledger into one record of each kind", () => {
    const findings = decodeFindings([fixtureTopic()])
    expect(findings.topics).toEqual(["fixture"])
    expect(findings.sources).toHaveLength(1)
    expect(findings.evidence).toHaveLength(1)
    expect(findings.claims).toHaveLength(1)
    expect(findings.segments).toHaveLength(1)
    expect(findings.channelPlays).toHaveLength(1)
    expect(findings.competitors).toHaveLength(1)
    expect(findings.prospects).toHaveLength(1)
    expect(findings.manifests).toHaveLength(1)
  })

  it("keeps a run-level note in the run manifest, and still refuses other unknown keys", () => {
    const topic = fixtureTopic()
    const manifest = JSON.parse(topic.files["run_manifest.json"]!) as Record<string, unknown>
    const noted = { ...topic, files: { ...topic.files, "run_manifest.json": JSON.stringify({ ...manifest, note: "Timings reconstructed after the run" }) } }
    expect(decodeFindings([noted]).manifests[0]?.note).toBe("Timings reconstructed after the run")
    const extra = { ...topic, files: { ...topic.files, "run_manifest.json": JSON.stringify({ ...manifest, notes: "typo" }) } }
    expect(() => decodeFindings([extra])).toThrow(/run_manifest\.json/)
  })

  it("decodes switch-signal types in snake_case, with catalogue notes", () => {
    const topic = fixtureTopic()
    const catalogue = [{
      type: "competitor_closed",
      definition: "A fleet competitor closes.",
      sources: ["fixture-source-1"],
      base_strength: 0.8,
      window_months: 24,
      notes: "Found by diffing directory snapshots."
    }]
    const signals = [{
      signal_id: "fixture-signal-1",
      type: "competitor_closed",
      subject: { kind: "prospect", id: "fixture-prospect" },
      event_date: "2026-12-01",
      observed_at: "2026-12-19",
      strength: 0.6,
      claim_ids: ["fixture-claim-1"]
    }]
    const withSignals = {
      ...topic,
      files: { ...topic.files, "catalogue.json": JSON.stringify(catalogue), "signals.json": JSON.stringify(signals) }
    }
    const findings = decodeFindings([withSignals])
    expect(findings.catalogue[0]?.notes).toBe("Found by diffing directory snapshots.")
    expect(findings.signals.map((signal) => signal.type)).toEqual(["competitor_closed"])
    const spaced = { ...withSignals, files: { ...withSignals.files, "catalogue.json": JSON.stringify([{ ...catalogue[0], type: "Competitor closed" }]) } }
    expect(() => decodeFindings([spaced])).toThrow(/catalogue\.json/)
  })

  it("accepts a catalogue type with no sources only when its notes say why", () => {
    const topic = fixtureTopic()
    const entry = { type: "provider_complaint", definition: "A dated public complaint.", sources: [], base_strength: 0.5, window_months: 12 }
    const explained = { ...topic, files: { ...topic.files, "catalogue.json": JSON.stringify([{ ...entry, notes: "No free, dated source." }]) } }
    expect(decodeFindings([explained]).catalogue[0]?.sources).toEqual([])
    const silent = { ...topic, files: { ...topic.files, "catalogue.json": JSON.stringify([entry]) } }
    expect(() => decodeFindings([silent])).toThrow(/provider_complaint has no sources and no notes/)
  })

  it("keeps one copy of a record two topics share, and refuses two different records with one id", () => {
    const first = fixtureTopic()
    const second = { ...fixtureTopic(), topic: "fixture-two" }
    const onlyLedger = (topic: TopicInput): TopicInput => ({
      ...topic,
      files: Object.fromEntries(Object.entries(topic.files).filter(([name]) => name.endsWith(".jsonl") || name === "run_manifest.json"))
    })
    const renamedRun = (topic: TopicInput): TopicInput => ({
      ...topic,
      files: { ...topic.files, "run_manifest.json": topic.files["run_manifest.json"]!.replaceAll('"fixture"', '"fixture-two"').replace(/"run_id": "[^"]+"/, '"run_id": "fixture-two-run"') }
    })
    const shared = decodeFindings([first, renamedRun(onlyLedger(second))])
    expect(shared.sources.map((source) => source.source_id)).toEqual(["fixture-source-1"])
    expect(shared.claims).toHaveLength(1)
    const changed = renamedRun(onlyLedger(second))
    const differing = { ...changed, files: { ...changed.files, "sources.jsonl": changed.files["sources.jsonl"]!.replace("Example fleet directory", "Another title") } }
    expect(() => decodeFindings([first, differing])).toThrow(/source id "fixture-source-1" is used by more than one record/)
  })

  it("gives empty findings when no topic is present", () => {
    expect(decodeFindings([])).toEqual(emptyFindings)
  })

  it("names the topic and the file of a file outside the data contract", () => {
    const topic = fixtureTopic()
    const bad = { ...topic, files: { ...topic.files, "segment.json": "[]" } }
    expect(() => decodeFindings([bad])).toThrow(/fixture\/segment\.json/)
  })

  it("names the file and the claim of a claim reference that does not resolve", () => {
    const topic = fixtureTopic()
    const bad = {
      ...topic,
      files: { ...topic.files, "segments.json": topic.files["segments.json"]!.replace("fixture-claim-1", "no-such-claim") }
    }
    expect(() => decodeFindings([bad])).toThrow(/no-such-claim/)
  })

  it("refuses a claim whose cited source is not registered", () => {
    const topic = fixtureTopic()
    const bad = {
      ...topic,
      files: {
        ...topic.files,
        "claims.jsonl": topic.files["claims.jsonl"]!.replace('"fixture-source-1"', '"no-such-source"')
      }
    }
    expect(() => decodeFindings([bad])).toThrow(/no-such-source/)
  })
})

describe("misnamed research", () => {
  // A folder that is a contract topic spelt another way is refused, not left out as an unrelated topic.
  it.each(["why_tilbury", "Why-Tilbury", "fleet_universe"])("refuses the topic folder %s", (folder) => {
    expect(() => topicInputs({ [`research/${folder}/segments.json`]: "[]" })).toThrow(folder)
  })

  it("refuses a file nested under a topic folder", () => {
    expect(() => topicInputs({ "research/why-tilbury/archive/segments.json": "[]" })).toThrow(/nested/)
  })

  it("refuses a file directly under research/", () => {
    expect(() => topicInputs({ "research/notes.md": "x" })).toThrow(/notes\.md/)
  })

  it.each(["prospects.jsn", "claims.JSONL", "claims.jsonl.bak"])("refuses %s under a contract topic", (file) => {
    expect(() => decodeFindings(topicInputs({ [`research/fleet-universe/${file}`]: "[]" }))).toThrow(file)
  })

  it("still leaves out a topic that is not near a contract topic", () => {
    expect(topicInputs({ "research/industry-operations/claims.jsonl": "" })).toEqual([])
  })
})

describe("topicInputs", () => {
  it("keeps only the topics of the data contract, grouped by topic", () => {
    const inputs = topicInputs({
      "/research/why-tilbury/segments.json": "[]",
      "/research/industry-operations/claims.jsonl": "",
      "research/switch-signals/links.json": "[]"
    })
    expect(inputs.map((input) => input.topic).sort()).toEqual(["switch-signals", "why-tilbury"])
    expect(Object.keys(inputs.find((input) => input.topic === "why-tilbury")?.files ?? {})).toEqual(["segments.json"])
  })
})

describe("overviewOf", () => {
  it("counts the fixture's records and answers with the data", () => {
    const overview = overviewOf(decodeFindings([fixtureTopic()]))
    expect(overview.prospects).toBe(1)
    expect(overview.segments).toBe(1)
    expect(overview.plays).toBe(1)
    expect(overview.targets.state).toBe("ready")
    expect(overview.targets.text).toContain("Fixture delivery drivers")
    expect(overview.calls.state).toBe("ready")
  })

  it("says research is in progress when there is no data", () => {
    const overview = overviewOf(emptyFindings)
    // A figure with no records is null, not zero: zero would read as a finding.
    expect(overview).toMatchObject({ prospects: null, segments: null, plays: null })
    expect(overview.targets.state).toBe("researching")
    expect(overview.calls.state).toBe("researching")
  })

  it("does not call a target ready when no channel play supports it", () => {
    const overview = overviewOf(decodeFindings([withFile("channel_plays.json", "[]")]))
    expect(overview.plays).toBeNull()
    expect(overview.targets.state).toBe("researching")
  })

  it("does not promise a ranked call list the data does not yet hold", () => {
    const overview = overviewOf(decodeFindings([fixtureTopic()]))
    expect(overview.calls.text).not.toContain("ranked")
    expect(overview.calls.text).not.toContain("follows the prospect score")
  })

  // The count of likely existing accounts is kept in the data, but no public text states it (the owner decides).
  it("keeps the count of likely existing accounts in the data, and not in the public answer", () => {
    const prospect = JSON.parse(fixtureTopic().files["prospects.json"] ?? "[]")[0]
    const existing = { ...prospect, prospect_id: "existing-account", likely_existing_account: true }
    const overview = overviewOf(decodeFindings([withFile("prospects.json", JSON.stringify([prospect, existing]))]))
    expect(overview.existingAccounts).toBe(1)
    expect(overview.calls.text).toBe("1 prospect in the fleet universe is not a likely existing account.")
  })

  // Review finding 4: when every prospect is a likely existing account, the calls answer says so, and does
  // not read "research in progress".
  it("says so, rather than research in progress, when every prospect is a likely existing account", () => {
    const prospect = JSON.parse(fixtureTopic().files["prospects.json"] ?? "[]")[0]
    const overview = overviewOf(
      decodeFindings([withFile("prospects.json", JSON.stringify([{ ...prospect, likely_existing_account: true }]))])
    )
    expect(overview.calls.state).toBe("ready")
    expect(overview.calls.text).toContain("likely existing account")
  })
})

// The data contract makes a segment's size optional: public data cannot size every segment, and a
// placeholder number would be a false one. A missing size is shown as "not sized".
describe("a segment without a size", () => {
  const unsized = () => {
    const topic = fixtureTopic()
    const segments = JSON.parse(topic.files["segments.json"] ?? "[]")
    delete segments[0].size
    return { ...topic, files: { ...topic.files, "segments.json": JSON.stringify(segments) } }
  }

  it("decodes, and the headline says it is not sized", () => {
    const findings = decodeFindings([unsized()])
    expect(findings.segments).toHaveLength(1)
    expect(findings.segments[0]?.size).toBeUndefined()
    expect(overviewOf(findings).targets.text).toContain("not sized")
  })
})

// Amendment 2 (issue #26): a catalogue entry may say how its type is detected.
describe("catalogue availability", () => {
  const catalogueWith = (extra: Record<string, unknown>) => {
    const entry = {
      type: "fixture_signal",
      definition: "A fixture signal.",
      sources: ["fixture-source-1"],
      base_strength: 0.5,
      window_months: 6,
      ...extra
    }
    return withFile("catalogue.json", JSON.stringify([entry]))
  }

  it.each(["detected", "partial", "not_available"])("accepts availability %s", (availability) => {
    expect(() => decodeFindings([catalogueWith({ availability })])).not.toThrow()
  })

  it("refuses an availability outside the contract", () => {
    expect(() => decodeFindings([catalogueWith({ availability: "maybe" })])).toThrow(/availability/)
  })
})

// Amendment 3 (issue #26): switch-signals/ranking.json ranks prospects; it is optional.
describe("switch-signal ranking", () => {
  // The fleet-universe topic is the fixture, renamed; the switch-signals topic holds only the ranking.
  const universe = (): TopicInput => {
    const fixture = fixtureTopic()
    const manifest = JSON.parse(fixture.files["run_manifest.json"] ?? "{}")
    return { topic: "fleet-universe", files: { ...fixture.files, "run_manifest.json": JSON.stringify({ ...manifest, topic: "fleet-universe" }) } }
  }
  const ranking = (overrides: Record<string, unknown> = {}) => ({
    prospect_id: "fixture-prospect",
    total: 45,
    fit: 20,
    signal: 15,
    proximity: 10,
    why_now: "A fixture reason to call now.",
    opener: "A fixture draft opener.",
    reasons: ["A fixture reason."],
    ...overrides
  })
  const switchSignals = (entries: ReadonlyArray<Record<string, unknown>>, file = "ranking.json"): TopicInput => ({
    topic: "switch-signals",
    files: { [file]: JSON.stringify(entries) }
  })

  it("decodes a ranking whose parts sum to its total", () => {
    const findings = decodeFindings([universe(), switchSignals([ranking()])])
    expect(findings.rankings).toHaveLength(1)
    expect(findings.rankings[0]?.total).toBe(45)
  })

  it("is optional: the topic decodes without it", () => {
    expect(decodeFindings([universe()]).rankings).toEqual([])
  })

  it("refuses parts that do not sum to the total", () => {
    expect(() => decodeFindings([universe(), switchSignals([ranking({ total: 46 })])])).toThrow(/sum/)
  })

  it.each([101, -1, 60.5])("refuses a total of %s", (total) => {
    const parts = { total, fit: 0, signal: 0, proximity: 0 }
    expect(() => decodeFindings([universe(), switchSignals([ranking(parts)])])).toThrow()
  })

  it("refuses a prospect that is not in fleet-universe", () => {
    expect(() => decodeFindings([universe(), switchSignals([ranking({ prospect_id: "no-such-prospect" })])])).toThrow(
      /no-such-prospect/
    )
  })

  it("reads why_now and opener as text, not points", () => {
    expect(() => decodeFindings([universe(), switchSignals([ranking({ why_now: 10 })])])).toThrow()
    expect(() => decodeFindings([universe(), switchSignals([ranking({ opener: 5 })])])).toThrow()
  })

  it("refuses ranking.json outside switch-signals", () => {
    const misplaced: TopicInput = { topic: "why-tilbury", files: { "ranking.json": JSON.stringify([ranking()]) } }
    expect(() => decodeFindings([universe(), misplaced])).toThrow(/ranking\.json/)
  })

  // Review finding 5: a prospect has one ranking, so a second ranking for it is refused, as other ids are.
  it("refuses two rankings for one prospect", () => {
    expect(() => decodeFindings([universe(), switchSignals([ranking(), ranking()])])).toThrow(/ranking/)
  })
})

// Review finding 6: an unknown folder under research/ whose name is near a contract topic, and that holds
// a contract file, is refused rather than dropped. A folder with an unrelated name is an earlier run's, and
// is left out (research/industry-operations).
describe("research folders", () => {
  it("refuses a misnamed topic folder that holds a contract file", () => {
    expect(() => topicInputs({ "research/fleet-universes/prospects.json": "[]" })).toThrow(/fleet-universes/)
  })

  it("refuses a numbered copy of a topic folder that holds a contract file", () => {
    expect(() => topicInputs({ "research/fleet-universe-2/prospects.json": "[]" })).toThrow(/fleet-universe-2/)
  })

  it("leaves out an earlier run's folder that has another name", () => {
    const inputs = topicInputs({ "research/industry-operations/claims.jsonl": "", "research/why-tilbury/segments.json": "[]" })
    expect(inputs.map((input) => input.topic)).toEqual(["why-tilbury"])
  })
})

// The target rule reads the records it is given, so these cases build them directly and state only what each tests.
const segment = (id: string, name: string, size?: Segment["size"]): Segment => ({
  segment_id: id,
  name,
  summary: `${name} summary`,
  ...(size === undefined ? {} : { size }),
  drivers: []
})
const play = (
  id: string,
  segmentId: string,
  tier: "free" | "paid",
  strength: "strong" | "moderate" | "weak"
): ChannelPlay => ({
  play_id: id,
  segment_id: segmentId,
  channel: "Channel",
  play: "Play",
  cost_tier: tier,
  evidence_strength: strength,
  claim_ids: []
})
const recordsOf = (segments: ReadonlyArray<Segment>, channelPlays: ReadonlyArray<ChannelPlay>): Findings => ({
  ...emptyFindings,
  segments,
  channelPlays
})

// The target is the segment with the most free plays backed by at least moderate evidence, ties going to the
// earlier segment in segments.json (#34). A size is one number when its min equals its max.
describe("the overview's target rule (#34)", () => {
  it("names the segment with the most free plays backed by at least moderate evidence", () => {
    const overview = overviewOf(recordsOf(
      [segment("paid-heavy", "Paid heavy"), segment("free-first", "Free first"), segment("free-second", "Free second")],
      [
        play("a1", "paid-heavy", "paid", "strong"),
        play("a2", "paid-heavy", "paid", "moderate"),
        play("a3", "paid-heavy", "free", "weak"),
        play("b1", "free-first", "free", "moderate"),
        play("b2", "free-first", "free", "strong"),
        play("c1", "free-second", "free", "moderate"),
        play("c2", "free-second", "free", "moderate"),
        play("c3", "free-second", "paid", "strong")
      ]
    ))
    // Two qualifying plays each for the second and third segments: the earlier one in the file wins the tie.
    expect(overview.targets.text).toContain("Free first")
  })

  it("does not name a target whose only plays are paid or weak", () => {
    const overview = overviewOf(recordsOf(
      [segment("only-paid", "Only paid")],
      [play("a1", "only-paid", "paid", "strong"), play("a2", "only-paid", "free", "weak")]
    ))
    expect(overview.targets.state).toBe("researching")
  })

  it("formats a size whose min equals its max as one number", () => {
    const sized = segment("sized", "Sized", {
      min: 105976,
      max: 105976,
      unit: "people living in North Delta (2021 Census); about 37,800 households (derived)",
      confidence: "medium",
      claim_ids: []
    })
    expect(segmentSize(sized)).toBe("about 105,976 people living in North Delta")
  })

  it("formats a size range with thousands separators", () => {
    const ranged = segment("ranged", "Ranged", { min: 8000, max: 9500, unit: "workers in Tilbury Industrial Park", confidence: "low", claim_ids: [] })
    expect(segmentSize(ranged)).toBe("8,000 to 9,500 workers in Tilbury Industrial Park")
  })

  it("keeps a target not ready when no play supports the segment", () => {
    const overview = overviewOf(recordsOf([segment("bare", "Bare", { min: 1, max: 1, unit: "people", confidence: "low", claim_ids: [] })], []))
    expect(overview.targets.state).toBe("researching")
  })
})

// The overview's target rule and its tie, and the target line's size with its source note (review).
describe("the overview's target line (review)", () => {
  it("names the tied segments when more than one segment leads", () => {
    const overview = overviewOf(recordsOf(
      [segment("a", "Alpha"), segment("b", "Beta"), segment("c", "Gamma")],
      [play("1", "a", "free", "moderate"), play("2", "a", "free", "strong"), play("3", "b", "free", "moderate"), play("4", "b", "free", "moderate")]
    ))
    expect(overview.targetRule).toContain("the segment with the most free channel plays backed by moderate or strong evidence")
    expect(overview.targetRule).toContain("(rule to be confirmed by the owner)")
    expect(overview.targetRule).toContain("Alpha and Beta tie on 2 such plays each; the research lists Alpha first.")
    expect(overview.targets.text).toContain("Alpha")
  })

  it("names the lead's size source note and its sources, and says when none is registered", () => {
    const sized = segment("t", "Tilbury", { min: 8000, max: 8000, unit: "workers (c. 2021, Delta Chamber count)", confidence: "low", claim_ids: ["c1"] })
    const sources = [{ source_id: "s1", canonical_locator: "https://example.test/chamber", title: "Chamber count", source_type: "web" as const, accessed_at: "2026-12-20" }]
    const claims = [{ claim_id: "c1", text: "Eight thousand.", cited_source_ids: ["s1"], evidence_ids: [], support_status: "supported" as const, evidence_strength: "moderate" as const }]
    const sourced = overviewOf({ ...recordsOf([sized], [play("1", "t", "free", "moderate")]), sources, claims })
    expect(sourced.targetSources).toEqual([{ title: "Chamber count", url: "https://example.test/chamber" }])
    expect(sourced.targetUnsourced).toBe(false)
    const unsourced = overviewOf({ ...recordsOf([sized], [play("1", "t", "free", "moderate")]), sources: [], claims: [] })
    expect(unsourced.targetSources).toEqual([])
    expect(unsourced.targetUnsourced).toBe(true)
  })

  it("states the rule with no tie when one segment leads", () => {
    const overview = overviewOf(recordsOf([segment("a", "Alpha"), segment("b", "Beta")], [play("1", "a", "free", "moderate")]))
    expect(overview.targetRule).not.toContain("tie")
  })

  it("gives the lead's size with its confidence and its source note", () => {
    const overview = overviewOf(recordsOf(
      [segment("t", "Tilbury", { min: 8000, max: 8000, unit: "workers in Tilbury Industrial Park (c. 2021, Delta Chamber count)", confidence: "low", claim_ids: [] })],
      [play("1", "t", "free", "moderate")]
    ))
    expect(overview.targets.text).toContain("low confidence")
    expect(overview.targets.text).toContain("Delta Chamber count")
  })
})
