import { ChoiceSheetLive, CopyLink, ShareMessage, STORE_KEY } from "#components/project/ChoiceSheetView"
import * as Sheet from "#domain/ChoiceSheet"
import type { Initiative } from "#domain/Project"
import { AppRoute } from "#routes"
import { assert, describe, it } from "@effect/vitest"
import { Effect, Layer } from "effect"
import { KeyValueStore } from "effect/persistence"
import { Router } from "effect/ui"
import { HtmlFiles } from "effect/ui/html"
import { HtmlLocator, HtmlPlay, TestFiles } from "effect/ui/html/testing"
import { TestClock } from "effect/testing"
import { Locator, TestHost } from "effect/ui/testing"

// The choose screen, mounted for real: its Commands run over a memory store, a fake clipboard and the
// Router in memory at the URL the test names. A test seeds the store it starts from, and a remount
// mounts a new screen over the same store.

const initiatives: ReadonlyArray<Initiative> = [
  {
    id: "mkt-reels",
    area: "marketing",
    title: "Three short Reels a week",
    pitch: "Thirty-second clips from real inspections.",
    source: "content-calendar",
    issue: 13
  },
  {
    id: "ops-cvse-board",
    area: "operations",
    title: "A board for the CVSE jobs",
    pitch: "One board for the jobs the shop does by hand.",
    source: "automation-roadmap",
    tier: 1
  }
]

const CHOOSE = "/project/choose"
const reels = Sheet.note(Sheet.set(Sheet.empty(), "mkt-reels", "proceed"), "mkt-reels", "Derby week")
const board = Sheet.set(Sheet.empty(), "ops-cvse-board", "discuss")

// A memory store. `map` is what the page would find in local storage.
const memoryStore = (seed: Record<string, string>) => {
  const map = new Map(Object.entries(seed))
  const store = KeyValueStore.makeStringOnly({
    get: (key) => Effect.sync(() => map.get(key)),
    set: (key, value) =>
      Effect.sync(() => {
        map.set(key, value)
      }),
    remove: (key) =>
      Effect.sync(() => {
        map.delete(key)
      }),
    clear: Effect.sync(() => map.clear()),
    size: Effect.sync(() => map.size),
    keys: Effect.sync(() => [...map.keys()])
  })
  return { map, layer: Layer.succeed(KeyValueStore.KeyValueStore, store) }
}

// A clipboard that copies, or refuses, and records each copy it was asked for.
const fakeClipboard = (ok: boolean) => {
  const copied: Array<{ path: string; code: string }> = []
  const layer = CopyLink.toLayer(
    Effect.succeed(({ path, code }: { readonly path: string; readonly code: string }) => {
      copied.push({ path, code })
      return Effect.succeed(ok ? ShareMessage.CopiedLink() : ShareMessage.FailedCopy())
    })
  )
  return { copied, layer }
}

// What a test sees of the screen it mounts: the store, the copies, and a way to mount the screen over both.
const contextOf = (store: ReturnType<typeof memoryStore>, clipboard: ReturnType<typeof fakeClipboard>) => ({
  map: store.map,
  copied: clipboard.copied,
  mount: () => HtmlPlay.make(ChoiceSheetLive(store.layer, clipboard.layer), { initiatives })
})
type Ctx = ReturnType<typeof contextOf>

// Runs `body` on the choose screen at `url`, from the store the test seeds.
const onChoose = <A, E>(
  url: string,
  seed: Record<string, string>,
  body: (ctx: Ctx) => Effect.Effect<A, E, any>,
  clipboardOk = true
) => {
  const store = memoryStore(seed)
  const clipboard = fakeClipboard(clipboardOk)
  const ctx = contextOf(store, clipboard)
  const host = Router.memory({ routes: AppRoute, url }).pipe(
    Layer.merge(TestFiles.layer),
    Layer.provideMerge(TestHost.layer()),
    Layer.provideMerge(TestClock.layer())
  )
  return body(ctx).pipe(Effect.scoped, Effect.provide(host))
}

// Card-scoped controls, found by the card's data-initiative attribute.
const card = (id: string) => Locator.attr("data-initiative", id)
const radio = (id: string, name: string) => Locator.inside(card(id), HtmlLocator.role("radio", { name }))
const noteBox = (id: string) => Locator.inside(card(id), HtmlLocator.role("textbox"))
const alertDialog = HtmlLocator.role("alertdialog")
const button = (name: string) => HtmlLocator.role("button", { name })

describe("choose screen", () => {
  it.effect("keeps choices and notes across a remount that shares one store", () =>
    onChoose(CHOOSE, {}, (ctx) =>
      Effect.gen(function*() {
        yield* Effect.scoped(Effect.gen(function*() {
          const first = yield* ctx.mount()
          yield* first.click(radio("mkt-reels", "Proceed"))
          yield* first.type(noteBox("mkt-reels"), "Derby week ")
          yield* first.expect(noteBox("mkt-reels")).toHaveValue("Derby week ")
        }))
        assert.strictEqual(ctx.map.get(STORE_KEY), Sheet.encode(Sheet.note(reels, "mkt-reels", "Derby week ")))
        const second = yield* ctx.mount()
        yield* second.expect(radio("mkt-reels", "Proceed")).toHaveAttribute("aria-checked", "true")
        yield* second.expect(noteBox("mkt-reels")).toHaveValue("Derby week")
      })))

  it.effect("restores the sheet from a share link", () =>
    onChoose(`${CHOOSE}#${Sheet.encode(reels)}`, {}, (ctx) =>
      Effect.gen(function*() {
        const play = yield* ctx.mount()
        yield* play.expect(radio("mkt-reels", "Proceed")).toHaveAttribute("aria-checked", "true")
        yield* play.expect(noteBox("mkt-reels")).toHaveValue("Derby week")
        yield* play.expect(Locator.text("Loaded your choices from the link")).toExist()
      })))

  it.effect("saves a link opened with nothing saved", () =>
    onChoose(`${CHOOSE}#${Sheet.encode(reels)}`, {}, (ctx) =>
      Effect.gen(function*() {
        yield* ctx.mount()
        assert.strictEqual(ctx.map.get(STORE_KEY), Sheet.encode(reels))
      })))

  it.effect("does not ask when the link equals the saved choices", () =>
    onChoose(`${CHOOSE}#${Sheet.encode(reels)}`, { [STORE_KEY]: Sheet.encode(reels) }, (ctx) =>
      Effect.gen(function*() {
        const play = yield* ctx.mount()
        yield* play.expect(alertDialog).toBeAbsent()
        yield* play.expect(radio("mkt-reels", "Proceed")).toHaveAttribute("aria-checked", "true")
      })))

  it.effect("a bad hash with nothing saved is cleared from the address bar", () =>
    onChoose(`${CHOOSE}#v1.not-a-sheet!`, {}, (ctx) =>
      Effect.gen(function*() {
        yield* ctx.mount()
        const router = yield* Router.Router
        assert.strictEqual(router.location().hash, "")
        assert.strictEqual(ctx.map.get(STORE_KEY), "")
      })))

  it.effect("stays under the site's base path after a choice", () => {
    const previous = AppRoute.base()
    return Effect.gen(function*() {
      AppRoute.setBase("/holms-mechanical")
      return yield* onChoose(`/holms-mechanical${CHOOSE}`, {}, (ctx) =>
        Effect.gen(function*() {
          const play = yield* ctx.mount()
          yield* play.click(radio("mkt-reels", "Proceed"))
          const router = yield* Router.Router
          const proceed = Sheet.set(Sheet.empty(), "mkt-reels", "proceed")
          assert.strictEqual(router.location().url, `/holms-mechanical${CHOOSE}`)
          assert.strictEqual(router.location().hash, `#${Sheet.encode(proceed)}`)
          assert.strictEqual(router.location().route._tag, "ProjectSection")
          yield* play.click(button("Copy share link"))
          assert.strictEqual(ctx.copied[0]?.path, `/holms-mechanical${CHOOSE}`)
        }))
    }).pipe(Effect.ensuring(Effect.sync(() => AppRoute.setBase(previous))))
  }),

  it.effect("asks before a differing link replaces the saved choices", () =>
    onChoose(`${CHOOSE}#${Sheet.encode(reels)}`, { [STORE_KEY]: Sheet.encode(board) }, (ctx) =>
      Effect.gen(function*() {
        const play = yield* ctx.mount()
        yield* play.expect(alertDialog).toExist()
        yield* play.expect(Locator.text("Replace your saved choices with the link's?")).toExist()
        yield* play.expect(radio("ops-cvse-board", "Discuss")).toHaveAttribute("aria-checked", "true")
        yield* play.click(button("Replace with the link's choices"))
        yield* play.expect(radio("mkt-reels", "Proceed")).toHaveAttribute("aria-checked", "true")
        yield* play.expect(alertDialog).toBeAbsent()
        assert.strictEqual(ctx.map.get(STORE_KEY), Sheet.encode(reels))
      })))

  it.effect("keeps the saved choices when the reader declines the link", () =>
    onChoose(`${CHOOSE}#${Sheet.encode(reels)}`, { [STORE_KEY]: Sheet.encode(board) }, (ctx) =>
      Effect.gen(function*() {
        const play = yield* ctx.mount()
        yield* play.click(button("Keep mine"))
        yield* play.expect(radio("ops-cvse-board", "Discuss")).toHaveAttribute("aria-checked", "true")
        yield* play.expect(radio("mkt-reels", "Proceed")).toHaveAttribute("aria-checked", "false")
        yield* play.expect(alertDialog).toBeAbsent()
        assert.strictEqual(ctx.map.get(STORE_KEY), Sheet.encode(board))
        const router = yield* Router.Router
        assert.strictEqual(router.location().hash, `#${Sheet.encode(board)}`)
      })))

  it.effect("downloads the sheet as JSON and as Markdown", () =>
    onChoose(CHOOSE, { [STORE_KEY]: Sheet.encode(reels) }, (ctx) =>
      Effect.gen(function*() {
        const play = yield* ctx.mount()
        yield* play.click(button("Download JSON"))
        yield* play.click(button("Download Markdown"))
        const files = yield* TestFiles.downloads
        const json = files[0]
        const markdown = files[1]
        if (json === undefined || markdown === undefined) throw new Error("expected a JSON and a Markdown download")
        assert.strictEqual(json.name, "project-room-choices.json")
        assert.deepStrictEqual(JSON.parse(yield* HtmlFiles.readAsText(json)), reels)
        assert.strictEqual(markdown.name, "project-room-choices.md")
        assert.strictEqual(yield* HtmlFiles.readAsText(markdown), Sheet.toMarkdown(reels, initiatives))
      })))

  it.effect("asks before resetting every choice", () =>
    onChoose(CHOOSE, { [STORE_KEY]: Sheet.encode(reels) }, (ctx) =>
      Effect.gen(function*() {
        const play = yield* ctx.mount()
        yield* play.click(button("Reset all"))
        yield* play.expect(Locator.text("Reset all your choices?")).toExist()
        yield* play.click(button("Keep them"))
        yield* play.expect(radio("mkt-reels", "Proceed")).toHaveAttribute("aria-checked", "true")
        yield* play.click(button("Reset all"))
        yield* play.click(button("Yes, reset everything"))
        yield* play.expect(radio("mkt-reels", "Proceed")).toHaveAttribute("aria-checked", "false")
        assert.strictEqual(ctx.map.get(STORE_KEY), "")
      })))

  it.effect("copies a share link that holds the sheet, and says so", () =>
    onChoose(CHOOSE, { [STORE_KEY]: Sheet.encode(reels) }, (ctx) =>
      Effect.gen(function*() {
        const play = yield* ctx.mount()
        yield* play.click(button("Copy share link"))
        yield* play.expect(Locator.text("Link copied.")).toExist()
        yield* play.expect(Locator.text("Anyone with the link can read your choices and notes.")).toExist()
        assert.deepStrictEqual(ctx.copied, [{ path: CHOOSE, code: Sheet.encode(reels) }])
      })))

  it.effect("says when a copy is refused, from the same toast place", () =>
    onChoose(CHOOSE, { [STORE_KEY]: Sheet.encode(reels) }, (ctx) =>
      Effect.gen(function*() {
        const play = yield* ctx.mount()
        yield* play.click(button("Copy share link"))
        yield* play.expect(Locator.text("Copy failed.")).toExist()
      }), false))

  it.effect("the issue link names the page and carries no note", () =>
    onChoose(CHOOSE, { [STORE_KEY]: Sheet.encode(reels) }, (ctx) =>
      Effect.gen(function*() {
        const play = yield* ctx.mount()
        yield* play.expect(HtmlLocator.role("link", { name: "Report a technical problem" })).toHaveAttribute(
          "href",
          Sheet.issueUrl({ path: CHOOSE })
        )
        assert.isFalse(Sheet.issueUrl({ path: CHOOSE }).includes("Derby"))
      })))
})
