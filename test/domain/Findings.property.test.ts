import { describe, expect, it } from "vitest"
import fc from "fast-check"
import { gen, property } from "@anomaly/tear/pbt"
import { propTest } from "@anomaly/tear/pbt/vitest"
import { decodeFindings, type TopicInput } from "#domain/Findings"
import { fixtureTopic } from "./findings-fixture.ts"

// Property tests on the decoder: each rule must hold for every generated input. The fixture is one
// valid topic; a generator changes one field of it, and the rule says whether the decoder accepts it.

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

// The contact-detail detectors below are written for this test, apart from the production patterns in
// src/domain/Findings.ts, so a wrong production pattern cannot agree with itself. They cannot catch a
// person's name: a name is ordinary words, so only the closed-record rule and the review of the research
// guard against names.
const SHOP_NUMBER = "6049460354" // the shop's public business number, digits only (content/brand-profile.md)
const hasEmail = (text: string): boolean => /@\S+?\.[a-z]{2,}/i.test(text)
// Digit runs with their separators; a run of ten digits, or eleven with a leading 1, is a phone number.
const phoneNumbers = (text: string): ReadonlyArray<string> =>
  [...text.matchAll(/[+()\d][\d\s().+-]*\d/g)]
    .map((match) => match[0].replace(/\D/g, ""))
    .map((digits) => (digits.length === 11 && digits.startsWith("1") ? digits.slice(1) : digits))
    .filter((digits) => digits.length === 10)
const hasPhone = (text: string): boolean => phoneNumbers(text).some((digits) => digits !== SHOP_NUMBER)

// Generated address text: plain words, an email address in one of several spellings, or a phone number
// in one of the formats a shop record might use. The plain text has no digit run that a phone could be.
const plainAddress = fc
  .tuple(fc.integer({ min: 1, max: 9999 }), fc.stringMatching(/^[A-Za-z]{2,10}$/))
  .map(([number, street]) => `${number} ${street} Road`)
const emailAddress = fc
  .tuple(
    fc.stringMatching(/^[a-z][a-z0-9._+-]{0,8}$/),
    fc.stringMatching(/^[a-z][a-z0-9-]{0,8}$/),
    fc.constantFrom("ca", "com", "org", "net")
  )
  .map(([local, domain, tld]) => `Unit 4, ${local}@${domain}.${tld}`)
const phoneAddress = fc
  .tuple(fc.integer({ min: 200, max: 999 }), fc.integer({ min: 200, max: 999 }), fc.integer({ min: 0, max: 9999 }))
  .chain(([area, exchange, line]) => {
    const l = String(line).padStart(4, "0")
    return fc.constantFrom(
      `(${area})${exchange}-${l}`,
      `${area}-${exchange}-${l}`,
      `${area}${exchange}${l}`,
      `+1 ${area} ${exchange} ${l}`,
      `${area}.${exchange}.${l}`
    )
  })
  .map((phone) => `Unit 4, call ${phone}`)
const addressText = fc.oneof(plainAddress, emailAddress, phoneAddress)

const prospectWithAddress = (address: string): TopicInput =>
  withFile("prospects.json", JSON.stringify([{ ...fixtureArray("prospects.json")[0], address }]))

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

describe("contact details", () => {
  it("a prospect's address decodes exactly when it holds no email address and no phone number", () => {
    fc.assert(
      fc.property(addressText, (address) => {
        expect(decodes(prospectWithAddress(address)), address).toBe(!hasEmail(address) && !hasPhone(address))
      }),
      { numRuns: 200 }
    )
  })

  it.each([
    "(604)555-1234",
    "604-555-1234",
    "6045551234",
    "+1 604 555 1234",
    "+1 (604) 555-1234",
    "604.555.1234"
  ])("refuses the phone number %s", (phone) => {
    expect(decodes(prospectWithAddress(`Unit 4, call ${phone}`))).toBe(false)
  })

  it("accepts the shop's public business number wherever it appears", () => {
    expect(decodes(prospectWithAddress("Unit 4, call 604-946-0354"))).toBe(true)
    expect(decodes(prospectWithAddress("Unit 4, call +1-604-946-0354"))).toBe(true)
  })

  // A ten-digit run in a number field or in a URL is not a phone number: a longitude such as -123.1207891
  // and a listing id such as /listing/1234567890 must decode. These are expected failures until the
  // check reads contact fields only (review finding 3; src/domain/Findings.ts PHONE_NUMBER).
  const prospectWithLocation = (lat: number, lon: number): TopicInput =>
    withFile("prospects.json", JSON.stringify([{ ...fixtureArray("prospects.json")[0], location: { lat, lon } }]))
  const geocode = fc
    .tuple(fc.integer({ min: 100, max: 179 }), fc.integer({ min: 1000000, max: 9999999 }))
    .map(([whole, fraction]) => -Number(`${whole}.${fraction}`))
  it.fails("accepts a longitude with ten digits, which is a number and not a phone number", () => {
    fc.assert(
      fc.property(geocode, (lon) => {
        expect(decodes(prospectWithLocation(49.2827911, lon)), String(lon)).toBe(true)
      }),
      { numRuns: 50 }
    )
  })
  it.fails("accepts a URL whose listing id has ten digits", () => {
    const sources = fixtureText("sources.jsonl").replace(
      "https://example.com/fleet-directory",
      "https://example.com/listing/1234567890"
    )
    expect(decodes(withFile("sources.jsonl", sources))).toBe(true)
  })
})

describe("the closed record", () => {
  // Person names are not detected by pattern: this rule stops a field a contract does not name, such as a
  // contact or owner, whatever its value.
  propTest(
    "a record with a field the contract does not name is refused",
    property(gen.constantFrom("contact_name", "owner", "manager", "first_name", "email", "phone", "driver"), (key, cx) => {
      cx.collect(`field ${key}`)
      const segment = { ...fixtureArray("segments.json")[0], [key]: "Jo Example" }
      expect(decodes(withFile("segments.json", JSON.stringify([segment]))), "undeclared-key-refused").toBe(false)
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
