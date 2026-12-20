import { projectData } from "#content/Project"
import { ProjectPage } from "#pages/ProjectPage"
import { layer } from "@effect/vitest"
import { Effect, Layer } from "effect"
import { TestClock } from "effect/testing"
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing"
import { Locator, TestHost } from "effect/ui/testing"

// The decisions screen: an explainer, the counts by record type, and one accordion item per goal chain.
const playLayer = TestHost.layer().pipe(Layer.provideMerge(TestClock.layer()))
const escape = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")

layer(playLayer)("project decisions", (it) => {
  it.effect("explains the flow, counts the records, and opens a chain with its chosen and rejected badges", () =>
    Effect.gen(function*() {
      const chain = projectData.chains.find((item) =>
        item.options.some((option) => option.verdict === "chosen") &&
        item.options.some((option) => option.verdict === "rejected")
      )
      if (chain === undefined) throw new Error("the snapshot has no goal chain with both a chosen and a rejected option")
      const chosen = chain.options.filter((option) => option.verdict === "chosen").length
      const rejected = chain.options.filter((option) => option.verdict === "rejected").length

      const play = yield* HtmlPlay.make(ProjectPage, { section: "decisions" as const })
      yield* play.expect(Locator.tag("h1")).toHaveCount(1)
      yield* play.expect(HtmlLocator.role("heading", { name: "How the agents work" })).toExist()
      yield* play.expect(HtmlLocator.role("list", { name: "The path through the decision graph" })).toExist()
      yield* play.expect(Locator.text("Rejected options are kept on purpose", { exact: false })).toExist()

      yield* play.click(HtmlLocator.role("button", { name: new RegExp(`^${escape(chain.goal.title)}`) }))
      yield* play.expect(Locator.text("Chosen", { exact: true })).toHaveCount(chosen)
      yield* play.expect(Locator.text("Rejected", { exact: true })).toHaveCount(rejected)
    }))
})
