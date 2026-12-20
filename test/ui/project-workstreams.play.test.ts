import { AppRoute } from "#routes"
import { Router } from "effect/ui"
import { projectData } from "#content/Project"
import { ProjectPage } from "#pages/ProjectPage"
import { layer } from "@effect/vitest"
import { Effect, Layer } from "effect"
import { TestClock } from "effect/testing"
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing"
import { Locator, TestHost } from "effect/ui/testing"

// The five lanes as tabs. The first lane is selected on the server; a click selects another and shows its panel.
// The room's choose screen reads the Router, so every room page mounts with one, in memory.
const playLayer = Router.memory({ routes: AppRoute, url: "/project/workstreams" }).pipe(
  Layer.provideMerge(TestHost.layer()),
  Layer.provideMerge(TestClock.layer())
)
const escape = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")

layer(playLayer)("project workstreams", (it) => {
  it.effect("selects the first lane first, and a clicked tab selects its own panel", () =>
    Effect.gen(function*() {
      const play = yield* HtmlPlay.make(ProjectPage, { section: "workstreams" as const, data: projectData })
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

  it.effect("shows a decision and a page link from the lane that is open", () =>
    Effect.gen(function*() {
      const research = projectData.workstreams.find((lane) => lane.workstream === "research")
      const page = research?.pages[0]
      const decision = research?.decisions[0]
      if (page === undefined || decision === undefined) throw new Error("research has no page or no decision")
      const play = yield* HtmlPlay.make(ProjectPage, { section: "workstreams" as const, data: projectData })
      // Research is the first lane, so its panel is open on load.
      yield* play.expect(HtmlLocator.role("link", { name: new RegExp(`^${escape(page.title)}`) })).toExist()
      yield* play.expect(Locator.text(decision.title)).toExist()
      // Another lane's panel is not shown: the Research page link is gone once Marketing is selected.
      yield* play.click(HtmlLocator.role("tab", { name: "Marketing" }))
      yield* play.expect(HtmlLocator.role("link", { name: new RegExp(`^${escape(page.title)}`) })).toHaveCount(0)
    }))
})
