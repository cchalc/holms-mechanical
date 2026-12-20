import { assert, describe, it } from "@effect/vitest"
import { findings, findingsOverview } from "#content/Findings"
import { ContractTopics } from "#domain/Findings"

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
    assert.strictEqual(findingsOverview.prospects, findings.prospects.filter((item) => !item.likely_existing_account).length)
    assert.strictEqual(findingsOverview.segments, findings.segments.length)
    assert.strictEqual(findingsOverview.plays, findings.channelPlays.length)
  })
})
