import { AppRoute } from "#routes"
import { Router } from "effect/ui"
import { projectData } from "#content/Project"
import { ProjectPage } from "#pages/ProjectPage"
import { layer } from "@effect/vitest"
import { Effect, Layer } from "effect"
import { TestClock } from "effect/testing"
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing"
import { Locator, TestHost } from "effect/ui/testing"

// The decisions screen: an explainer, the counts by record type, and one accordion item per goal chain.
// The first chain opens on load, so the chain under test comes from the rest and a click opens it.
// The room's choose screen reads the Router, so every room page mounts with one, in memory.
const playLayer = Router.memory({ routes: AppRoute, url: "/project/decisions" }).pipe(
  Layer.provideMerge(TestHost.layer()),
  Layer.provideMerge(TestClock.layer())
)
const escape = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")

layer(playLayer)("project decisions", (it) => {
  it.effect("explains the flow, dates the counts, and opens a later chain with its chosen and rejected badges", () =>
    Effect.gen(function*() {
      const chain = projectData.chains.slice(1).find((item) =>
        item.options.some((option) => option.verdict === "chosen") &&
        item.options.some((option) => option.verdict === "rejected")
      )
      if (chain === undefined) throw new Error("no goal after the first has both a chosen and a rejected option")
      const chosen = chain.options.filter((option) => option.verdict === "chosen").length
      const rejected = chain.options.filter((option) => option.verdict === "rejected").length
      const asOf = projectData.asOf.slice(0, 10)

      const play = yield* HtmlPlay.make(ProjectPage, { section: "decisions" as const, data: projectData })
      yield* play.expect(Locator.tag("h1")).toHaveCount(1)
      yield* play.expect(HtmlLocator.role("heading", { name: "How the agents work" })).toExist()
      yield* play.expect(HtmlLocator.role("list", { name: "The path through the decision graph" })).toExist()
      yield* play.expect(Locator.text("Rejected options are kept on purpose", { exact: false })).toExist()
      yield* play.expect(Locator.text(`from the decision graph, as of ${asOf}`)).toExist()

      const trigger = HtmlLocator.role("button", { name: new RegExp(`^${escape(chain.goal.title)}`) })
      yield* play.click(trigger)
      // Let the closing panel of the first chain finish its exit, so only the clicked chain's badges remain.
      yield* TestHost.settle
      yield* play.expect(HtmlLocator.role("button", { name: new RegExp(`^${escape(chain.goal.title)}`), expanded: true })).toExist()
      yield* play.expect(HtmlLocator.role("button", { name: new RegExp(`^${escape(projectData.chains[0]!.goal.title)}`), expanded: true })).toHaveCount(0)
      // The badges are read inside the clicked chain's panel, which is the region its trigger labels.
      const panel = HtmlLocator.role("region", { name: new RegExp(`^${escape(chain.goal.title)}`) })
      yield* play.expect(Locator.text("Chosen", { exact: true }).pipe(Locator.inside(panel))).toHaveCount(chosen)
      yield* play.expect(Locator.text("Rejected", { exact: true }).pipe(Locator.inside(panel))).toHaveCount(rejected)
    }))
})
