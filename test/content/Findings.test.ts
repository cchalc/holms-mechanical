import { assert, describe, it } from "@effect/vitest"
import { findings, findingsOverview } from "#content/Findings"
import { ContractTopics } from "#domain/Findings"
import { whyTilburyOf } from "#domain/WhyTilbury"

// The loader reads research/ at build time, so these tests hold for whatever topics are committed. Only
// the rules are asserted here: the fixture-based tests cover what each record must look like.
describe("findings loader", () => {
  it("loads only the topics of the data contract", () => {
    for (const topic of findings.topics) {
      assert.include(ContractTopics, topic)
    }
    assert.notInclude(findings.topics, "industry-operations")
  })

  it("gives an overview with a count for each headline number", () => {
    // A figure with no records behind it is null, not zero.
    const counted = (count: number) => (count === 0 ? null : count)
    assert.strictEqual(findingsOverview.prospects, counted(findings.prospects.filter((item) => !item.likely_existing_account).length))
    assert.strictEqual(findingsOverview.segments, counted(findings.segments.length))
    assert.strictEqual(findingsOverview.plays, counted(findings.channelPlays.length))
  })

  // A committed play that no channel keyword names goes to the Other column. The research has two such plays: a
  // search-while-driving listing and a website page with a reel, which no keyword files truthfully. Any other play in
  // Other is new, and the matrix is reviewed when it appears.
  it("puts every committed channel play in a named matrix column but the two no keyword names", () => {
    const view = whyTilburyOf(findings)
    assert.deepStrictEqual(
      view.plays.filter((play) => play.channelId === "other").map((play) => play.id),
      ["p-corridor-gbp-search", "p-newcomer-explainer"]
    )
  })
})
