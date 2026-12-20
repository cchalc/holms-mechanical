import { describe, expect } from "vitest"
import { gen, property } from "@anomaly/tear/pbt"
import { propTest } from "@anomaly/tear/pbt/vitest"
import { decodeFindings, type TopicInput } from "#domain/Findings"
import { fixtureTopic } from "./findings-fixture.ts"

// Property tests on the decoder: each rule must hold for every generated input. The fixture is one
// valid topic; a generator changes one field of it, and the rule says whether the decoder accepts it.

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/

const withFile = (name: string, text: string): TopicInput => {
  const topic = fixtureTopic()
  return { ...topic, files: { ...topic.files, [name]: text } }
}
const fixtureText = (name: string): string => fixtureTopic().files[name] ?? ""
const fixtureRecord = (name: string): Record<string, unknown> => JSON.parse(fixtureText(name))
const fixtureArray = (name: string): Array<Record<string, unknown>> => JSON.parse(fixtureText(name))

const decodes = (input: TopicInput): boolean => {
  try {
    decodeFindings([input])
    return true
  } catch {
    return false
  }
}

const citedSources = gen.array(gen.constantFrom("fixture-source-1", "missing-source"), { maxLength: 3 })
const claimRefs = gen.constantFrom("fixture-claim-1", "missing-claim")
const claimHolder = gen.constantFrom("segments.json", "channel_plays.json", "competitors.json", "prospects.json")
const personKey = gen.constantFrom("contact_name", "owner", "manager", "first_name", "email", "phone", "driver")

describe("claims and their sources", () => {
  propTest(
    "a claim decodes exactly when it cites at least one source and every cited source is registered",
    property(citedSources, (cited, cx) => {
      cx.collect(cited.length === 0 ? "no source" : cited.includes("missing-source") ? "unregistered source" : "registered")
      const claim = { ...fixtureRecord("claims.jsonl"), cited_source_ids: cited }
      const accepted = decodes(withFile("claims.jsonl", `${JSON.stringify(claim)}\n`))
      const expected = cited.length > 0 && cited.every((id) => id === "fixture-source-1")
      expect(accepted, "claim-cites-registered-source").toBe(expected)
    })
  )
})

describe("references to claims, segments and competitors", () => {
  propTest(
    "a record decodes exactly when every claim it cites exists in its topic",
    property(claimHolder, claimRefs, (file, ref, cx) => {
      cx.collect(ref === "fixture-claim-1" ? "existing claim" : "missing claim")
      const text = fixtureText(file).replaceAll("fixture-claim-1", ref)
      expect(decodes(withFile(file, text)), "record-cites-existing-claim").toBe(ref === "fixture-claim-1")
    })
  )

  propTest(
    "a channel play decodes only when its segment exists",
    property(gen.constantFrom("fixture-segment", "missing-segment"), (segment, cx) => {
      cx.collect(segment === "fixture-segment" ? "existing segment" : "missing segment")
      const text = fixtureText("channel_plays.json").replaceAll("fixture-segment", segment)
      expect(decodes(withFile("channel_plays.json", text)), "play-names-existing-segment").toBe(segment === "fixture-segment")
    })
  )

  propTest(
    "a prospect's current provider decodes only when it is a fleet competitor",
    property(gen.constantFrom("fixture-competitor", "missing-competitor"), (provider, cx) => {
      cx.collect(provider === "fixture-competitor" ? "existing competitor" : "missing competitor")
      const prospect = { ...fixtureArray("prospects.json")[0], current_provider: provider }
      const accepted = decodes(withFile("prospects.json", JSON.stringify([prospect])))
      expect(accepted, "provider-is-competitor").toBe(provider === "fixture-competitor")
    })
  )
})

describe("contact details and person names", () => {
  propTest(
    "no decoded record holds an email address",
    property(gen.constantFrom("Tilbury", "a" + "@" + "b", "a" + "@" + "example.com", "Richmond", "x" + "@" + "y.org extra"), (address, cx) => {
      cx.collect(EMAIL.test(address) ? "email address" : "no email address")
      const prospect = { ...fixtureArray("prospects.json")[0], address }
      const input = withFile("prospects.json", JSON.stringify([prospect]))
      if (decodes(input)) {
        expect(EMAIL.test(JSON.stringify(decodeFindings([input]).prospects)), "decoded-has-no-email").toBe(false)
      }
      expect(decodes(input), "email-refused").toBe(!EMAIL.test(address))
    })
  )

  propTest(
    "a record with a field the contract does not name is refused",
    property(personKey, (key, cx) => {
      cx.collect(`field ${key}`)
      const segment = { ...fixtureArray("segments.json")[0], [key]: "Jo Example" }
      expect(decodes(withFile("segments.json", JSON.stringify([segment]))), "closed-record").toBe(false)
    })
  )
})

describe("ids", () => {
  propTest(
    "two prospects decode only when their ids differ",
    property(gen.constantFrom("fixture-prospect", "other-prospect"), (second, cx) => {
      cx.collect(second === "fixture-prospect" ? "same id" : "different id")
      const first = fixtureArray("prospects.json")[0]
      const other = { ...first, prospect_id: second }
      expect(decodes(withFile("prospects.json", JSON.stringify([first, other]))), "prospect-ids-unique").toBe(
        second !== "fixture-prospect"
      )
    })
  )
})

describe("ranges", () => {
  propTest(
    "a segment's size decodes exactly when its minimum is not above its maximum",
    property(gen.int(0, 5), gen.int(0, 5), (min, max, cx) => {
      cx.collect(min <= max ? "ordered" : "reversed")
      const segment = fixtureArray("segments.json")[0]
      const size = { ...(segment?.size as Record<string, unknown>), min, max }
      const text = JSON.stringify([{ ...segment, size }])
      expect(decodes(withFile("segments.json", text)), "size-ordered").toBe(min <= max)
    })
  )
})
