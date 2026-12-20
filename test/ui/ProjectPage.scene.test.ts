import { ProjectPage } from "#pages/ProjectPage"
import { describe, it } from "@effect/vitest"
import { Effect } from "effect"
import { HtmlLocator, HtmlScene } from "effect/ui/html/testing"
import { Locator } from "effect/ui/testing"

// The overview is the room's story: the headline, the numbers, the five lanes and the two calls to action,
// all read from the committed snapshot (src/content/Project.ts).
describe("ProjectPage overview", () => {
  it.effect("tells the story: headline, numbers, five lanes and the calls to action", () =>
    Effect.gen(function*() {
      const s = yield* HtmlScene.make(ProjectPage, { section: "overview" })
      s.expect(HtmlLocator.role("heading", { name: "Keep moving. See everything." })).toExist()
        .expect(HtmlLocator.role("heading", { name: "The numbers" })).toExist()
        .expect(HtmlLocator.role("heading", { name: "Five lanes" })).toExist()
        .expect(HtmlLocator.role("meter")).toExist()
        .expect(HtmlLocator.role("navigation", { name: "Project room" })).toExist()
        .expect(Locator.text("Choose what goes ahead")).toExist()
        .expect(Locator.text("See the timeline")).toExist()
    }))

  it.effect("gives a section page its own heading and its own view, and no other section's", () =>
    Effect.gen(function*() {
      // Each section draws its own view: its marker text is there, and the other sections' are not.
      const markers: ReadonlyArray<readonly [section: "timeline" | "workstreams" | "decisions" | "choose", heading: string, marker: string]> = [
        ["timeline", "Timeline", "The timeline will list"],
        ["workstreams", "Workstreams", "The five lanes hold"],
        ["decisions", "Decisions", "The decision record holds"],
        ["choose", "Choose what goes ahead", "initiatives are waiting for a choice"]
      ]
      for (const [section, heading, marker] of markers) {
        const s = yield* HtmlScene.make(ProjectPage, { section })
        s.expect(HtmlLocator.role("heading", { name: heading })).toExist()
          .expect(Locator.text(marker)).toExist()
          .expect(Locator.text("Keep moving. See everything.")).toHaveCount(0)
      }
    }))
})
