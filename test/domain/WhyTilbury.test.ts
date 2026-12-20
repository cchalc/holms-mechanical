import { describe, expect, it } from "vitest"
import { findings } from "#content/Findings"
import { type ChannelPlay, type Claim, emptyFindings, type Findings, type Segment, type Source } from "#domain/Findings"
import {
  cellCostOf,
  cellLabelOf,
  channelOf,
  costRangeText,
  PaidLabel,
  strongestOf,
  whyTilburyOf
} from "#domain/WhyTilbury"

// The matrix and the detail are pure functions of the records, so these cases build the records directly and state
// only what each one tests.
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
  channel: string,
  tier: "free" | "paid",
  strength: "strong" | "moderate" | "weak",
  extra: Partial<ChannelPlay> = {}
): ChannelPlay => ({
  play_id: id,
  segment_id: segmentId,
  channel,
  play: `${id} play`,
  cost_tier: tier,
  evidence_strength: strength,
  claim_ids: [],
  ...extra
})
const source = (id: string): Source => ({
  source_id: id,
  canonical_locator: `https://example.test/${id}`,
  title: `Source ${id}`,
  source_type: "web",
  accessed_at: "2026-12-20"
})
const claim = (id: string, sourceIds: ReadonlyArray<string>, strength: "strong" | "moderate" | "weak" = "moderate"): Claim => ({
  claim_id: id,
  text: `Claim ${id}`,
  cited_source_ids: [...sourceIds],
  evidence_ids: [],
  support_status: "supported",
  evidence_strength: strength
})
const records = (parts: Partial<Findings>): Findings => ({ ...emptyFindings, ...parts })

describe("channelOf", () => {
  it.each([
    ["Google Business Profile (listing, posts, call button)", "google-listing"],
    ["Google reviews (review requests)", "google-listing"],
    ["Google and Facebook posts (weekly)", "social"],
    ["Reels and short video", "social"],
    ["Meta ads (Facebook and Instagram), radius around Tilbury", "paid-social"],
    ["Nextdoor ads", "paid-social"],
    ["Nextdoor business page", "nextdoor-page"],
    ["Google Search ads", "search-ads"],
    ["Email list (counter sign-ups)", "email"],
    ["Shop hours and key drop", "shop-offer"],
    ["Employer partnership", "employers"],
    ["Canada Post Neighbourhood Mail", "print-radio"],
    ["Local radio", "print-radio"],
    ["Signage and wayfinding", "print-radio"]
  ])("puts %s in the %s column", (channel, column) => {
    expect(channelOf(play("p", "s", channel, "free", "weak")).id).toBe(column)
  })

  it("puts a channel no pattern names in the Other column, so no play is dropped", () => {
    expect(channelOf(play("p", "s", "Trade fair booth", "paid", "weak")).id).toBe("other")
  })
})

describe("evidence and cost words", () => {
  it("takes the strongest strength of a cell's plays, or none", () => {
    expect(strongestOf(["weak", "strong", "moderate"])).toBe("strong")
    expect(strongestOf([])).toBeNull()
  })

  it("names a cell's cost as free, paid, or both when its plays differ", () => {
    expect(cellCostOf(["free", "free"])).toBe("free")
    expect(cellCostOf(["paid"])).toBe("paid")
    expect(cellCostOf(["free", "paid"])).toBe("mixed")
    expect(cellCostOf([])).toBeNull()
  })

  it("labels every cell in words, not colour alone", () => {
    expect(cellLabelOf("strong", "free")).toBe("Strong evidence, Free")
    expect(cellLabelOf("weak", "paid")).toBe(`Weak evidence, ${PaidLabel}`)
    expect(cellLabelOf(null, null)).toBe("No play yet")
  })

  it("writes a cost range in Canadian dollars with its period", () => {
    expect(costRangeText({ min: 150, max: 260, currency: "CAD", period: "one-off" })).toBe("C$150 to C$260, one-off")
    expect(costRangeText({ min: 100, max: 300, currency: "CAD", period: "month" })).toBe("C$100 to C$300 a month")
    expect(costRangeText({ min: 5600, max: 56000, currency: "CAD", period: "year" })).toBe("C$5,600 to C$56,000 a year")
  })
})

describe("whyTilburyOf", () => {
  const findings = records({
    segments: [segment("tilbury", "Tilbury workers", { min: 8000, max: 8000, unit: "workers in Tilbury (c. 2021)", confidence: "low", claim_ids: [] }), segment("rv", "RV owners")],
    channelPlays: [
      play("p-key-drop", "tilbury", "Shop hours and key drop", "free", "moderate", { kickstart_issue: 13, claim_ids: ["c1"] }),
      play("p-gbp", "tilbury", "Google Business Profile (listing)", "free", "strong", { claim_ids: ["c1", "c2"] }),
      play("p-meta", "tilbury", "Meta ads, radius around Tilbury", "paid", "weak", { cost_range: { min: 150, max: 260, currency: "CAD", period: "one-off" } }),
      play("p-rv-video", "rv", "Reels and short video", "free", "weak"),
      play("p-rv-post", "rv", "Google and Facebook posts", "paid", "weak"),
      play("p-rv-radio", "rv", "Local radio", "free", "weak")
    ],
    claims: [claim("c1", ["s1"]), claim("c2", ["s1", "s2"], "strong")],
    sources: [source("s1"), source("s2")]
  })
  const view = whyTilburyOf(findings)

  it("names the same lead as the overview: the segment with the most backed free plays", () => {
    expect(view.leadId).toBe("tilbury")
  })

  it("gives every segment every channel as a cell, in segment order", () => {
    expect(view.cells).toHaveLength(view.segments.length * view.channels.length)
    expect(view.cells.map((cell) => cell.segmentId).slice(0, view.channels.length)).toEqual(view.channels.map(() => "tilbury"))
    expect(view.channels.map((channel) => channel.id)).not.toContain("other")
  })

  it("shades a cell by its strongest play and names its cost, mixed when its plays differ", () => {
    const cell = (segmentId: string, channelId: string) => view.cells.find((item) => item.segmentId === segmentId && item.channelId === channelId)
    expect(cell("tilbury", "google-listing")).toMatchObject({ strength: "strong", cost: "free", label: "Strong evidence, Free" })
    expect(cell("tilbury", "paid-social")).toMatchObject({ strength: "weak", cost: "paid", label: `Weak evidence, ${PaidLabel}` })
    expect(cell("rv", "social")).toMatchObject({ strength: "weak", cost: "mixed", playIds: ["p-rv-video", "p-rv-post"] })
    expect(cell("tilbury", "email")).toMatchObject({ strength: null, cost: null, playIds: [], label: "No play yet" })
  })

  it("resolves each play's claims to their registered sources, each source once", () => {
    const gbp = view.plays.find((item) => item.id === "p-gbp")
    expect(gbp?.claims.map((item) => item.id)).toEqual(["c1", "c2"])
    expect(gbp?.claims[1]?.sources.map((item) => item.url)).toEqual(["https://example.test/s1", "https://example.test/s2"])
  })

  it("shows a size, or 'not sized' with no detail when the segment has none", () => {
    expect(view.segments.find((item) => item.id === "tilbury")).toMatchObject({
      size: "about 8,000 workers in Tilbury",
      sizeDetail: "workers in Tilbury (c. 2021); low confidence"
    })
    expect(view.segments.find((item) => item.id === "rv")).toMatchObject({ size: "not sized", sizeDetail: null })
  })

  it("adds an Other column only when a play matches no channel", () => {
    const withOther = whyTilburyOf(records({
      segments: [segment("only", "Only")],
      channelPlays: [play("p", "only", "Trade fair booth", "paid", "weak")]
    }))
    expect(withOther.channels.map((channel) => channel.id)).toContain("other")
    expect(withOther.cells.find((cell) => cell.channelId === "other")?.playIds).toEqual(["p"])
  })

  it("has no lead and no cells when no research is in", () => {
    expect(whyTilburyOf(emptyFindings)).toMatchObject({ leadId: null, segments: [], plays: [], cells: [] })
  })
})

describe("channel keywords", () => {
  it("does not file a search-while-driving listing under Google listing and reviews", () => {
    expect(channelOf(play("p", "s", "Google search while driving (listing with call button)", "free", "weak")).id).toBe("other")
  })

  it("does not file a website page and reel under Facebook, Instagram and Reels", () => {
    expect(channelOf(play("p", "s", "Website page and Reel: out-of-province inspection explainer", "free", "strong")).id).toBe("other")
  })

  // The committed research: only the two channels no keyword names go to Other. A new play that a keyword misses
  // shows up here, so the matrix is reviewed when the research changes.
  it("files every committed channel under a keyword column except the two no keyword names", () => {
    const other = findings.channelPlays.filter((play) => channelOf(play).id === "other").map((play) => play.play_id)
    expect(other).toEqual(["p-corridor-gbp-search", "p-newcomer-explainer"])
  })
})
