import { projectData } from "#content/Project"
import { ProjectPage } from "#pages/ProjectPage"
import { layer } from "@effect/vitest"
import { Effect, Layer } from "effect"
import { TestClock } from "effect/testing"
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing"
import { Locator, TestHost } from "effect/ui/testing"

// The five lanes as tabs. The first lane is selected on the server; a click selects another and shows its panel.
const playLayer = TestHost.layer().pipe(Layer.provideMerge(TestClock.layer()))

layer(playLayer)("project workstreams", (it) => {
  it.effect("selects the first lane first, and a clicked tab selects its own panel", () =>
    Effect.gen(function*() {
      const play = yield* HtmlPlay.make(ProjectPage, { section: "workstreams" as const })
      yield* play.expect(Locator.tag("h1")).toHaveCount(1)
      yield* play.expect(HtmlLocator.role("tab")).toHaveCount(5)
      yield* play.expect(HtmlLocator.role("heading", { name: "Research" })).toExist()
      yield* play.expect(HtmlLocator.role("heading", { name: "Marketing" })).toHaveCount(0)

      yield* play.click(HtmlLocator.role("tab", { name: "Marketing" }))
      yield* play.expect(HtmlLocator.role("heading", { name: "Marketing" })).toExist()
      yield* play.expect(HtmlLocator.role("heading", { name: "Research" })).toHaveCount(0)
      // Exactly one tab is selected after the click.
      yield* play.expect(Locator.attr("aria-selected", "true")).toHaveCount(1)
    }))

  it.effect("shows the lane's decisions from the snapshot", () =>
    Effect.gen(function*() {
      const platform = projectData.workstreams.find((lane) => lane.workstream === "platform")!
      const play = yield* HtmlPlay.make(ProjectPage, { section: "workstreams" as const })
      yield* play.click(HtmlLocator.role("tab", { name: "Platform" }))
      yield* play.expect(Locator.text(`${platform.done} of ${platform.total}`)).toExist()
    }))
})
