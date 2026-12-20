import { projectData } from "#content/Project"
import { ProjectPage } from "#pages/ProjectPage"
import { AppRoute } from "#routes"
import { describe, it } from "@effect/vitest"
import { Effect, Exit } from "effect"
import { HtmlLocator, HtmlScene } from "effect/ui/html/testing"
import { Locator } from "effect/ui/testing"

// The room page takes its data by props, as the findings page takes its overview, so a scene can give it
// any data: the committed snapshot here, and a copy with the lists emptied for the empty states.
describe("ProjectPage overview", () => {
  it.effect("tells the story: headline, numbers, five lanes and the calls to action", () =>
    Effect.gen(function*() {
      const s = yield* HtmlScene.make(ProjectPage, { section: "overview", data: projectData })
      s.expect(HtmlLocator.role("heading", { name: "Keep moving. See everything." })).toExist()
        .expect(HtmlLocator.role("heading", { name: "The numbers" })).toExist()
        .expect(HtmlLocator.role("heading", { name: "Five lanes" })).toExist()
        .expect(HtmlLocator.role("meter")).toExist()
        .expect(HtmlLocator.role("navigation", { name: "Project room" })).toExist()
        .expect(Locator.text("Choose what goes ahead")).toExist()
        .expect(Locator.text("See the timeline")).toExist()
    }))

  it.effect("links the calls to action to their section paths", () =>
    Effect.gen(function*() {
      const s = yield* HtmlScene.make(ProjectPage, { section: "overview", data: projectData })
      s.expect(HtmlLocator.role("link", { name: "Choose what goes ahead" }))
        .toHaveAttribute("href", AppRoute.ProjectSection.href({ params: { section: "choose" } }))
        .expect(HtmlLocator.role("link", { name: "See the timeline" }))
        .toHaveAttribute("href", AppRoute.ProjectSection.href({ params: { section: "timeline" } }))
    }))

  it.effect("links each lane card to the workstreams path", () =>
    Effect.gen(function*() {
      const s = yield* HtmlScene.make(ProjectPage, { section: "overview", data: projectData })
      const workstreams = AppRoute.ProjectSection.href({ params: { section: "workstreams" } })
      for (const lane of ["Research", "Marketing", "Operations and automation", "Platform", "Collaboration"]) {
        s.expect(HtmlLocator.role("link", { name: new RegExp(lane) })).toHaveAttribute("href", workstreams)
      }
    }))

  it.effect("says what is empty when there are no open issues and no proposals", () =>
    Effect.gen(function*() {
      const empty = { ...projectData, openIssues: [], initiatives: [] }
      const s = yield* HtmlScene.make(ProjectPage, { section: "overview", data: empty })
      s.expect(Locator.text("No open issues right now.")).toExist()
        .expect(Locator.text("Nothing is waiting for a decision.")).toExist()
    }))
})

describe("ProjectPage props", () => {
  it.effect("refuses data that is not the room's", () =>
    Effect.gen(function*() {
      // The data guard names the fields the screens read, so a value of another shape fails at the props boundary.
      const exit = yield* Effect.exit(HtmlScene.make(ProjectPage, { section: "overview", data: {} as never }))
      if (!Exit.isFailure(exit)) throw new Error("the page took data that is not the room's")
    }))
})

describe("ProjectPage sections", () => {
  it.effect("marks the current section in the sub-nav, and only that one", () =>
    Effect.gen(function*() {
      const s = yield* HtmlScene.make(ProjectPage, { section: "timeline", data: projectData })
      s.expect(HtmlLocator.role("link", { name: "Timeline" })).toHaveAttribute("aria-current", "page")
        .expect(HtmlLocator.role("link", { name: "Overview" })).toHaveAttribute("aria-current", false)
        .expect(HtmlLocator.role("link", { name: "Decisions" })).toHaveAttribute("aria-current", false)
    }))

  it.effect("gives each section its own heading and its own view, and no other section's", () =>
    Effect.gen(function*() {
      // Each section draws its own heading from the frame and not the overview's headline. The screens with
      // components (timeline, workstreams, decisions) are read in their Play tests: a Scene does not draw a
      // child component's view, so their marker text is checked there.
      const sections: ReadonlyArray<readonly [section: "timeline" | "workstreams" | "decisions" | "choose", heading: string]> = [
        ["timeline", "Timeline"],
        ["workstreams", "Workstreams"],
        ["decisions", "Decisions"],
        ["choose", "Choose what goes ahead"]
      ]
      for (const [section, heading] of sections) {
        const s = yield* HtmlScene.make(ProjectPage, { section, data: projectData })
        s.expect(HtmlLocator.role("heading", { name: heading })).toExist()
          .expect(Locator.text("Keep moving. See everything.")).toHaveCount(0)
      }
    }))

  it.effect("draws the choose screen's own view, with a count that stays true as choices are made", () =>
    Effect.gen(function*() {
      // The page's own line is drawn once, outside the sheet, so it must not claim a live state: it names
      // how many initiatives there are, not how many are still waiting.
      const n = projectData.initiatives.length
      const s = yield* HtmlScene.make(ProjectPage, { section: "choose", data: projectData })
      s.expect(Locator.text(`${n} initiatives to choose from.`)).toExist()
        .expect(Locator.text("waiting for a choice", { exact: false })).toHaveCount(0)
    }))
})
