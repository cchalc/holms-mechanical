import { App } from "#App"
import * as Content from "#content/Content"
import { siteCss } from "#components/siteTheme"
import { AppRoute } from "#routes"
import { assert, describe, expect, it, layer } from "@effect/vitest"
import { Effect, Layer } from "effect"
import { Router } from "effect/ui"
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing"
import { Locator, TestHost } from "effect/ui/testing"

// The site theme: the brand (navy header with a yellow rule, Poppins, hard shadows) on every page's frame
// and on the content articles. It must not reach into the findings or Project room themes, which style
// their own pages, so every rule is scoped to the frame, the article directly under main, or the body.
const selectorsOf = (css: string): ReadonlyArray<string> =>
  [...css.replace(/\/\*[\s\S]*?\*\//g, "").replace(/@media[^{]*\{/g, "").matchAll(/([^{}]+)\{[^{}]*\}/g)]
    .flatMap((match) => match[1]!.split(","))
    .map((selector) => selector.trim())
    .filter((selector) => selector.length > 0)

const SCOPES = [/^body\b/, /^\.site$/, /^\.site-header\b/, /^\.site > main > article\b/]

describe("site theme CSS", () => {
  it("scopes every rule to the frame, the content article or the body", () => {
    const selectors = selectorsOf(siteCss)
    expect(selectors.length).toBeGreaterThan(10)
    expect(selectors.filter((selector) => !SCOPES.some((scope) => scope.test(selector)))).toEqual([])
  })
  it("never styles the findings or Project room themes", () => {
    expect(selectorsOf(siteCss).filter((selector) => /\.(findings|project)\b/.test(selector))).toEqual([])
  })
  it("draws the brand header: navy with a yellow rule", () => {
    expect(siteCss).toMatch(/\.site-header\s*\{[^}]*background:\s*#0a0094/)
    expect(siteCss).toMatch(/\.site-header\s*\{[^}]*border-bottom:\s*\d+px solid #ffc836/)
  })
})

const siteAt = (url: string) =>
  Router.memory({ routes: AppRoute, url }).pipe(Layer.provideMerge(TestHost.layer()))

layer(siteAt("/"), { buildPerTest: true })("site frame", (it) => {
  it.effect("carries the site theme in the head of every page", () =>
    Effect.gen(function*() {
      const play = yield* HtmlPlay.make(App, Router.props(AppRoute))
      const styles = (play.root.head() as { readonly styles?: ReadonlyArray<{ readonly key: string | undefined }> }).styles ?? []
      assert.isTrue(styles.some((style) => style.key === "site-theme"))
    }))

  it.effect("names the shop in the header, and keeps the main links up front", () =>
    Effect.gen(function*() {
      const play = yield* HtmlPlay.make(App, Router.props(AppRoute))
      // The wordmark is its own text in the header, not part of a page title.
      yield* play.expect(Locator.text("Holm's Mechanical", { exact: true })).toExist()
      for (const name of ["Home", "Findings", "Project room"]) {
        yield* play.expect(HtmlLocator.role("link", { name })).toExist()
      }
    }))

  it.effect("folds the page list into an All pages panel that still links every page", () =>
    Effect.gen(function*() {
      const play = yield* HtmlPlay.make(App, Router.props(AppRoute))
      yield* play.expect(Locator.text(`All pages (${Content.listed.length})`)).toExist()
      // Every listed page is linked from the panel, inside the nav; the panel is closed until opened, so its
      // links are out of the accessibility tree and the home listing's link is the one a reader sees first.
      const panel = Locator.className("site-index")
      yield* play.expect(Locator.tag("summary").pipe(Locator.inside(panel))).toHaveCount(1)
      for (const page of Content.listed) {
        yield* play.expect(Locator.attr("href", `/${page.slug}`).pipe(Locator.inside(panel))).toHaveCount(1)
      }
      yield* play.expect(Locator.tag("details").pipe(Locator.inside(Locator.tag("nav")))).toHaveCount(1)
      yield* play.expect(HtmlLocator.role("link", { name: "Example page" })).toHaveCount(1)
    }))
})
