import { App } from "#App"
import { AppRoute } from "#routes"
import { assert, layer } from "@effect/vitest"
import { Effect, Layer } from "effect"
import { Router } from "effect/ui"
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing"
import { Locator, TestHost } from "effect/ui/testing"

// The whole site from the root down, at a URL, with the Router in memory and no DOM. Each block
// starts at its own URL, so the Router is built per block.
const siteAt = (url: string) =>
  Router.memory({ routes: AppRoute, url }).pipe(Layer.provideMerge(TestHost.layer()))

layer(siteAt("/"), { buildPerTest: true })("home page", (it) => {
  it.effect("lists the seeded pages under the home body", () =>
    Effect.gen(function*() {
      const play = yield* HtmlPlay.make(App, Router.props(AppRoute))
      assert.strictEqual(play.root.head().title, "Home · Project notes")

      yield* play.expect(HtmlLocator.role("heading", { name: "Pages" })).toExist()
      // The example page is linked from the nav (inside its All pages panel) and from the listing.
      yield* play.expect(Locator.attr("href", "/example").pipe(Locator.inside(Locator.tag("nav")))).toHaveCount(1)
      yield* play.expect(Locator.attr("href", "/example")).toHaveCount(2)
    }))
})

layer(siteAt("/example"), { buildPerTest: true })("content page", (it) => {
  it.effect("renders the page title and its Markdown body", () =>
    Effect.gen(function*() {
      const play = yield* HtmlPlay.make(App, Router.props(AppRoute))
      assert.strictEqual(play.root.head().title, "Example page · Project notes")
      yield* play.expect(HtmlLocator.role("heading", { name: "Example page" })).toExist()
      yield* play.expect(HtmlLocator.role("heading", { name: "Text" })).toExist()
    }))
})

layer(siteAt("/no-such-page"), { buildPerTest: true })("unknown slug", (it) => {
  it.effect("renders the not-found page", () =>
    Effect.gen(function*() {
      const play = yield* HtmlPlay.make(App, Router.props(AppRoute))
      assert.strictEqual(play.root.head().title, "Page not found · Project notes")
      yield* play.expect(HtmlLocator.role("heading", { name: "Page not found" })).toExist()
    }))
})

layer(siteAt("/findings"), { buildPerTest: true })("findings page", (it) => {
  it.effect("renders the findings overview inside the site frame", () =>
    Effect.gen(function*() {
      const play = yield* HtmlPlay.make(App, Router.props(AppRoute))
      assert.strictEqual(play.root.head().title, "Findings · Project notes")
      yield* play.expect(HtmlLocator.role("heading", { name: "Findings" })).toExist()
      // The header nav links the findings page once, and the findings page does not link to itself.
      yield* play.expect(HtmlLocator.role("link", { name: "Findings" })).toHaveCount(1)
    }))
})

// The Why Tilbury view (#34): the route answers with the channel-play matrix inside the site frame.
layer(siteAt("/findings/why-tilbury"), { buildPerTest: true })("why tilbury page", (it) => {
  it.effect("renders the channel-play matrix inside the site frame", () =>
    Effect.gen(function*() {
      const play = yield* HtmlPlay.make(App, Router.props(AppRoute))
      yield* play.expect(HtmlLocator.role("heading", { name: "Channel-play matrix" })).toExist()
    }))
})

layer(siteAt("/findings/prospects"), { buildPerTest: true })("prospects page", (it) => {
  it.effect("renders the ranked prospects inside the site frame", () =>
    Effect.gen(function*() {
      const play = yield* HtmlPlay.make(App, Router.props(AppRoute))
      assert.strictEqual(play.root.head().title, "Fleet prospects · Project notes")
      yield* play.expect(HtmlLocator.role("heading", { name: "Fleet prospects" })).toExist()
      yield* play.expect(Locator.text("Businesses that run vehicles the shop can service")).toExist()
      // The research in the repo has prospects, so the ranked table renders its header and at least one row.
      yield* play.expect(HtmlLocator.role("table", { name: "Ranked prospects" })).toExist()
      yield* play.expect(HtmlLocator.role("rowheader")).toExist()
    }))
})

layer(siteAt("/findings/prospects/no-such-prospect"), { buildPerTest: true })("unknown prospect", (it) => {
  it.effect("renders the not-found page", () =>
    Effect.gen(function*() {
      const play = yield* HtmlPlay.make(App, Router.props(AppRoute))
      assert.strictEqual(play.root.head().title, "Page not found · Project notes")
      yield* play.expect(HtmlLocator.role("heading", { name: "Page not found" })).toExist()
    }))
})

layer(siteAt("/findings/method"), { buildPerTest: true })("method page", (it) => {
  it.effect("renders the replay inside the site frame, with its controls", () =>
    Effect.gen(function*() {
      const play = yield* HtmlPlay.make(App, Router.props(AppRoute))
      assert.strictEqual(play.root.head().title, "How it was found · Project notes")
      yield* play.expect(HtmlLocator.role("heading", { name: "How it was found" })).toExist()
      yield* play.expect(HtmlLocator.role("button", { name: "Play" })).toExist()
      // The header nav links the findings overview once, and the method page does not add a second link.
      yield* play.expect(HtmlLocator.role("link", { name: "Findings" })).toHaveCount(1)
    }))
})

// The Project room: each of its five URLs renders the room's frame with its title and its one h1.
const rooms: ReadonlyArray<readonly [url: string, title: string, h1: string]> = [
  ["/project", "Project room", "Keep moving. See everything."],
  ["/project/timeline", "Project room: timeline", "Timeline"],
  ["/project/workstreams", "Project room: workstreams", "Workstreams"],
  ["/project/decisions", "Project room: decisions", "Decisions"],
  ["/project/choose", "Project room: choose", "Choose what goes ahead"]
]
for (const [url, title, h1] of rooms) {
  layer(siteAt(url), { buildPerTest: true })(`project room at ${url}`, (it) => {
    it.effect("renders the room's title and its one h1", () =>
      Effect.gen(function*() {
        const play = yield* HtmlPlay.make(App, Router.props(AppRoute))
        assert.strictEqual(play.root.head().title, `${title} · Project notes`)
        yield* play.expect(HtmlLocator.role("heading", { name: h1 })).toExist()
      }))
  })
}
