import { projectData } from "#content/Project"
import { ProjectPage } from "#pages/ProjectPage"
import { filterTimeline } from "#domain/Project"
import { layer } from "@effect/vitest"
import { Effect, Layer } from "effect"
import { TestClock } from "effect/testing"
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing"
import { Locator, TestHost } from "effect/ui/testing"

// The timeline screen: every dated event, the lane filter in the model, and the count line.
const playLayer = TestHost.layer().pipe(Layer.provideMerge(TestClock.layer()))

layer(playLayer)("project timeline", (it) => {
  it.effect("filters the list by lane, restores it with All lanes, and keeps one h1", () =>
    Effect.gen(function*() {
      const total = projectData.timeline.length
      const research = filterTimeline(projectData.timeline, ["research"]).length
      const play = yield* HtmlPlay.make(ProjectPage, { section: "timeline" as const })
      yield* play.expect(Locator.tag("h1")).toHaveCount(1)
      yield* play.expect(Locator.text(`Showing ${total} of ${total} events.`)).toExist()

      yield* play.click(HtmlLocator.role("button", { name: /^Research/ }))
      yield* play.expect(Locator.text(`Showing ${research} of ${total} events.`)).toExist()

      yield* play.click(HtmlLocator.role("button", { name: /^All lanes/ }))
      yield* play.expect(Locator.text(`Showing ${total} of ${total} events.`)).toExist()
    }))
})
