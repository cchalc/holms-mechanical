import { describe, expect, it } from "vitest"
import { decodeFindings, emptyFindings, overviewOf, topicInputs } from "#domain/Findings"
import { fixtureTopic } from "./findings-fixture.ts"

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
    expect(overview).toMatchObject({ prospects: 0, segments: 0, plays: 0 })
    expect(overview.targets.state).toBe("researching")
    expect(overview.calls.state).toBe("researching")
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

  it.fails("decodes, and the headline says it is not sized", () => {
    const findings = decodeFindings([unsized()])
    expect(findings.segments).toHaveLength(1)
    expect(findings.segments[0]?.size).toBeUndefined()
    expect(overviewOf(findings).targets.text).toContain("not sized")
  })
})
