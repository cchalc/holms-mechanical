import { Schema } from "effect"
import { type ChannelPlay, type Claim, countText, type Findings, leadSegment, type Segment, segmentSize, type Source, targetRuleOf } from "#domain/Findings"

// The Why Tilbury view (#34): the segments with their drivers and sources, and the segments-by-channels matrix of
// channel plays. Pure: it turns the decoded records into the view's data, so the page only draws what it is given.

// ---------------------------------------------------------------------------------------------------
// Channels: the matrix's columns. Research names a channel in words ("Google Business Profile (listing, posts, call
// button)"), so each column is a pattern over those words. The first column whose pattern matches a play's channel
// takes the play. A play that matches none goes to the Other column, so no play drops out of the matrix.
// ---------------------------------------------------------------------------------------------------

export interface ChannelColumn {
  readonly id: string
  readonly name: string
  readonly pattern: RegExp
}

// Free channels first, then the paid ones. The order is the matrix's column order.
export const ChannelColumns: ReadonlyArray<ChannelColumn> = [
  { id: "google-listing", name: "Google listing and reviews", pattern: /google business|google reviews/i },
  { id: "social", name: "Facebook, Instagram and Reels", pattern: /\bposts\b|\breels\b|short video/i },
  { id: "nextdoor-page", name: "Nextdoor page", pattern: /nextdoor (business )?page/i },
  { id: "email", name: "Email list", pattern: /\bemail\b/i },
  { id: "shop-offer", name: "Shop hours and key drop", pattern: /shop hours|key drop/i },
  { id: "employers", name: "Employers", pattern: /employer/i },
  { id: "search-ads", name: "Google search ads", pattern: /search ads/i },
  { id: "paid-social", name: "Meta and Nextdoor ads", pattern: /meta ads|nextdoor ads/i },
  { id: "print-radio", name: "Print, radio and signs", pattern: /canada post|radio|signage/i }
]

export const OtherChannel: ChannelColumn = { id: "other", name: "Other channels", pattern: /(?!)/ }

// The column a play belongs to.
export const channelOf = (play: ChannelPlay): ChannelColumn =>
  ChannelColumns.find((column) => column.pattern.test(play.channel)) ?? OtherChannel

// ---------------------------------------------------------------------------------------------------
// Evidence and cost, as the view words them.
// ---------------------------------------------------------------------------------------------------

export const Strength = Schema.Literals(["strong", "moderate", "weak"])
export type Strength = typeof Strength.Type

const RANK: Readonly<Record<Strength, number>> = { strong: 3, moderate: 2, weak: 1 }

// The strongest of some strengths: a cell is shaded by its strongest play. Null for no play.
export const strongestOf = (strengths: ReadonlyArray<Strength>): Strength | null =>
  strengths.reduce<Strength | null>((best, next) => (best === null || RANK[next] > RANK[best] ? next : best), null)

export const CostTier = Schema.Literals(["free", "paid"])
export type CostTier = typeof CostTier.Type

// The words for a cost. Paid plays are "when you're ready": the kickstart stays free.
export const PaidLabel = "Paid: when you're ready"
export const costLabelOf = (tier: CostTier): string => (tier === "free" ? "Free" : PaidLabel)

// A cell's cost: free, paid, or both when its plays differ. A cell with no plays has no cost.
export const CellCost = Schema.Literals(["free", "paid", "mixed"])
export type CellCost = typeof CellCost.Type
export const cellCostOf = (tiers: ReadonlyArray<CostTier>): CellCost | null => {
  if (tiers.length === 0) return null
  if (tiers.every((tier) => tier === "free")) return "free"
  if (tiers.every((tier) => tier === "paid")) return "paid"
  return "mixed"
}
const costText = (cost: CellCost): string => (cost === "free" ? "Free" : cost === "paid" ? PaidLabel : "Free and paid")

const WORD: Readonly<Record<Strength, string>> = { strong: "Strong", moderate: "Moderate", weak: "Weak" }
// A cell's label in words, so a cell is never told by its colour alone: "Strong evidence, Free".
export const cellLabelOf = (strength: Strength | null, cost: CellCost | null): string =>
  strength === null || cost === null ? "No play yet" : `${WORD[strength]} evidence, ${costText(cost)}`
export const strengthWord = (strength: Strength): string => WORD[strength]

// A play's cost range in words: "C$150 to C$260, one-off", "C$100 to C$300 a month". Null when the range is not known.
const PERIOD: Readonly<Record<"month" | "one-off" | "year", string>> = { month: " a month", "one-off": ", one-off", year: " a year" }
// A range whose low and high are one amount reads as that amount.
export const costRangeText = (range: NonNullable<ChannelPlay["cost_range"]>): string =>
  range.min === range.max
    ? `C$${countText(range.min)}${PERIOD[range.period]}`
    : `C$${countText(range.min)} to C$${countText(range.max)}${PERIOD[range.period]}`

// ---------------------------------------------------------------------------------------------------
// The view's data. Every record the page shows is resolved here, so the page holds no lookups.
// ---------------------------------------------------------------------------------------------------

export const SourceRef = Schema.Struct({
  id: Schema.String,
  title: Schema.String,
  url: Schema.String
})
export type SourceRef = typeof SourceRef.Type

export const ClaimRef = Schema.Struct({
  id: Schema.String,
  text: Schema.String,
  strength: Strength,
  sources: Schema.Array(SourceRef)
})
export type ClaimRef = typeof ClaimRef.Type

export const DriverView = Schema.Struct({
  text: Schema.String,
  sources: Schema.Array(SourceRef)
})
export type DriverView = typeof DriverView.Type

export const SegmentView = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  summary: Schema.String,
  // The size as the views print it, or "not sized". The full unit and its confidence are in `sizeDetail`.
  size: Schema.String,
  sizeDetail: Schema.NullOr(Schema.String),
  // The sources the size's claims cite. Empty when the segment has no size, or none is registered.
  sizeSources: Schema.Array(SourceRef),
  drivers: Schema.Array(DriverView)
})
export type SegmentView = typeof SegmentView.Type

export const PlayView = Schema.Struct({
  id: Schema.String,
  segmentId: Schema.String,
  channelId: Schema.String,
  channel: Schema.String,
  play: Schema.String,
  cost: CostTier,
  costLabel: Schema.String,
  costRange: Schema.NullOr(Schema.String),
  strength: Strength,
  kickstart: Schema.NullOr(Schema.Int),
  claims: Schema.Array(ClaimRef)
})
export type PlayView = typeof PlayView.Type

export const CellView = Schema.Struct({
  segmentId: Schema.String,
  channelId: Schema.String,
  playIds: Schema.Array(Schema.String),
  strength: Schema.NullOr(Strength),
  cost: Schema.NullOr(CellCost),
  label: Schema.String
})
export type CellView = typeof CellView.Type

export const ChannelView = Schema.Struct({ id: Schema.String, name: Schema.String })
export type ChannelView = typeof ChannelView.Type

export const WhyTilburyView = Schema.Struct({
  // The lead segment, the one the overview names as the target, or null when no play backs one.
  leadId: Schema.NullOr(Schema.String),
  // The target rule and any tie, as the overview states them.
  targetRule: Schema.String,
  segments: Schema.Array(SegmentView),
  channels: Schema.Array(ChannelView),
  plays: Schema.Array(PlayView),
  // Every segment with every channel, segments in order, so the matrix is complete. Empty cells say so.
  cells: Schema.Array(CellView)
})
export type WhyTilburyView = typeof WhyTilburyView.Type

// The sources a set of claims cites, each once, in the order they are first cited.
const sourcesOf = (claims: ReadonlyArray<Claim>, sourcesById: ReadonlyMap<string, Source>): ReadonlyArray<SourceRef> => {
  const seen = new Set<string>()
  const refs: Array<SourceRef> = []
  for (const claim of claims) {
    for (const id of claim.cited_source_ids) {
      const source = sourcesById.get(id)
      if (source === undefined || seen.has(id)) continue
      seen.add(id)
      refs.push({ id, title: source.title, url: source.canonical_locator })
    }
  }
  return refs
}

// Builds the Why Tilbury view from the decoded findings. The order is the data's: segments and plays as the files
// list them.
export const whyTilburyOf = (findings: Findings): WhyTilburyView => {
  const claimsById = new Map(findings.claims.map((claim) => [claim.claim_id, claim] as const))
  const sourcesById = new Map(findings.sources.map((source) => [source.source_id, source] as const))
  const claimsFor = (ids: ReadonlyArray<string>): ReadonlyArray<Claim> =>
    ids.flatMap((id) => {
      const claim = claimsById.get(id)
      return claim === undefined ? [] : [claim]
    })

  const claimRef = (claim: Claim): ClaimRef => ({
    id: claim.claim_id,
    text: claim.text,
    strength: claim.evidence_strength,
    sources: sourcesOf([claim], sourcesById)
  })

  const segments: ReadonlyArray<SegmentView> = findings.segments.map((segment: Segment) => ({
    id: segment.segment_id,
    name: segment.name,
    summary: segment.summary,
    size: segmentSize(segment),
    sizeDetail: segment.size === undefined ? null : `${segment.size.unit}; ${segment.size.confidence} confidence`,
    sizeSources: segment.size === undefined ? [] : sourcesOf(claimsFor(segment.size.claim_ids), sourcesById),
    drivers: segment.drivers.map((driver) => ({
      text: driver.text,
      sources: sourcesOf(claimsFor(driver.claim_ids), sourcesById)
    }))
  }))

  const plays: ReadonlyArray<PlayView> = findings.channelPlays.map((play) => ({
    id: play.play_id,
    segmentId: play.segment_id,
    channelId: channelOf(play).id,
    channel: play.channel,
    play: play.play,
    cost: play.cost_tier,
    costLabel: costLabelOf(play.cost_tier),
    costRange: play.cost_range === undefined ? null : costRangeText(play.cost_range),
    strength: play.evidence_strength,
    kickstart: play.kickstart_issue ?? null,
    claims: claimsFor(play.claim_ids).map(claimRef)
  }))

  // The Other column is there only when a play needs it.
  const channels: ReadonlyArray<ChannelColumn> = plays.some((play) => play.channelId === OtherChannel.id)
    ? [...ChannelColumns, OtherChannel]
    : ChannelColumns

  const cells: ReadonlyArray<CellView> = segments.flatMap((segment) =>
    channels.map((channel) => {
      const cellPlays = plays.filter((play) => play.segmentId === segment.id && play.channelId === channel.id)
      const strength = strongestOf(cellPlays.map((play) => play.strength))
      const cost = cellCostOf(cellPlays.map((play) => play.cost))
      return {
        segmentId: segment.id,
        channelId: channel.id,
        playIds: cellPlays.map((play) => play.id),
        strength,
        cost,
        label: cellLabelOf(strength, cost)
      }
    })
  )

  return {
    leadId: leadSegment(findings)[0]?.segment_id ?? null,
    targetRule: targetRuleOf(findings),
    segments,
    channels: channels.map((channel) => ({ id: channel.id, name: channel.name })),
    plays,
    cells
  }
}
