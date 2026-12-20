import { emptyFindings, type Findings } from "#domain/Findings"
import { whyTilburyOf, type WhyTilburyView } from "#domain/WhyTilbury"

// A small Why Tilbury view built from records, so the UI tests state what they test and never depend on the committed
// research. Two segments: one sized and one not, with a free moderate play, a paid weak play and a weak free play.
export const whyTilburyFixture = (): WhyTilburyView => {
  const findings: Findings = {
    ...emptyFindings,
    segments: [
      {
        segment_id: "tilbury",
        name: "Tilbury workers",
        summary: "Workers who drive in to the park.",
        size: { min: 8000, max: 8000, unit: "workers in Tilbury Industrial Park (c. 2021)", confidence: "low", claim_ids: ["c-size"] },
        drivers: [{ text: "Drop the car on the way in.", claim_ids: ["c-drop"] }]
      },
      {
        segment_id: "rv",
        name: "RV owners",
        summary: "Owners whom many shops turn away.",
        drivers: [{ text: "Few shops take them.", claim_ids: [] }]
      }
    ],
    channelPlays: [
      {
        play_id: "key-drop",
        segment_id: "tilbury",
        channel: "Shop hours and key drop",
        play: "Offer a key drop before 7:00.",
        cost_tier: "free",
        evidence_strength: "moderate",
        claim_ids: ["c-drop"],
        kickstart_issue: 13
      },
      {
        play_id: "meta",
        segment_id: "tilbury",
        channel: "Meta ads, radius around Tilbury",
        play: "A radius ad with a drop-off message.",
        cost_tier: "paid",
        cost_range: { min: 150, max: 260, currency: "CAD", period: "one-off" },
        evidence_strength: "weak",
        claim_ids: ["c-meta", "c-bare"]
      },
      {
        play_id: "rv-video",
        segment_id: "rv",
        channel: "Reels and short video",
        play: "Film one big-bay job.",
        cost_tier: "free",
        evidence_strength: "weak",
        claim_ids: []
      }
    ],
    claims: [
      { claim_id: "c-size", text: "About 8,000 workers.", cited_source_ids: ["s1"], evidence_ids: [], support_status: "partial", evidence_strength: "weak" },
      { claim_id: "c-drop", text: "Deltaport starts at 7:00.", cited_source_ids: ["s1", "s2"], evidence_ids: [], support_status: "supported", evidence_strength: "moderate" },
      { claim_id: "c-meta", text: "CPM is C$15 to C$26.", cited_source_ids: ["s2"], evidence_ids: [], support_status: "supported", evidence_strength: "weak" },
      { claim_id: "c-bare", text: "A claim with no registered source.", cited_source_ids: [], evidence_ids: [], support_status: "unsupported", evidence_strength: "weak" }
    ],
    sources: [
      { source_id: "s1", canonical_locator: "https://example.test/city-report", title: "City report", source_type: "web", accessed_at: "2026-12-20" },
      { source_id: "s2", canonical_locator: "https://example.test/survey", title: "Survey", source_type: "web", accessed_at: "2026-12-20" }
    ]
  }
  return whyTilburyOf(findings)
}
