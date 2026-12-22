import { Router } from "effect/ui"
import { projectData } from "#content/Project"
import { ProjectPage } from "#pages/ProjectPage"
import { AppRoute } from "#routes"
import { layer } from "@effect/vitest"
import { Effect, Layer } from "effect"
import { TestClock } from "effect/testing"
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing"
import { TestHost } from "effect/ui/testing"

// Under a deploy base path, the room's own links to its pages carry it: a bare "/<slug>" would 404 there.
// The room's choose screen reads the Router, so every room page mounts with one, in memory.
const playLayer = Router.memory({ routes: AppRoute, url: "/project/timeline" }).pipe(
  Layer.provideMerge(TestHost.layer()),
  Layer.provideMerge(TestClock.layer())
)
const escape = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")

layer(playLayer)("project links under a base path", (it) => {
  it.effect("prints a workstream page link under the base, from the route", () =>
    Effect.gen(function*() {
      const research = projectData.workstreams.find((lane) => lane.workstream === "research")
      const page = research?.pages[0]
      if (page === undefined) throw new Error("research has no page")
      const previous = AppRoute.base()
      yield* Effect.acquireUseRelease(
        Effect.sync(() => AppRoute.setBase("/holms-mechanical")),
        () =>
          Effect.gen(function*() {
            const play = yield* HtmlPlay.make(ProjectPage, { section: "workstreams" as const, data: projectData })
            const link = HtmlLocator.role("link", { name: new RegExp(`^${escape(page.title)}`) })
            yield* play.expect(link).toHaveAttribute("href", AppRoute.Page.href({ params: { slug: page.slug } }))
            yield* play.expect(link).toHaveAttribute("href", `/holms-mechanical/${page.slug}`)
          }),
        () => Effect.sync(() => AppRoute.setBase(previous))
      )
    }))
})
