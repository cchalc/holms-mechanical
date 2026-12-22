import { dayLabel } from "#components/project/labels"
import { describe, expect, it } from "vitest"

// Dates are written by hand, so the weekday must hold for years before 100 too: Date.UTC would read them as 19xx.
describe("dayLabel", () => {
  it("names the weekday for a day in any year, including years 0 to 99", () => {
    expect(dayLabel("0099-01-01")).toBe("Thursday 1 January 99")
    expect(dayLabel("0050-03-07")).toBe("Monday 7 March 50")
  })

  it("names the weekday of a day in this century", () => {
    expect(dayLabel("2026-12-20")).toBe("Sunday 20 December 2026")
  })
})
