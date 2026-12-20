// The choose section. One keyed component, ChoiceSheet, owns the sheet: it loads the saved choices after
// hydration, saves every change to local storage and to the URL hash, and draws the cards. The server
// renders the empty sheet. The frame draws the page's one h1, so this view has none.
//
// A child component is a leaf in a Scene (its own view does not run there), so the count of initiatives
// is drawn by the section's own view, outside the sheet, where the page's Scene can read it.
import { chooseCss } from "#components/project/choose.css"
import type { ProjectData } from "#content/Project"
import * as Sheet from "#domain/ChoiceSheet"
import { Areas, Initiative } from "#domain/Project"
import { AppRoute } from "#routes"
import { Effect, Layer, Option, Schema, Stream } from "effect"
import { KeyValueStore } from "effect/persistence"
import { Command, Component, Router, Subscription, UiSchema } from "effect/ui"
import { Html, HtmlFiles, HtmlHead } from "effect/ui/html"
import { AlertDialog, Field, makeRadioGroup, ToastProvider } from "effect/ui/kit"

// The choose page's path, read when it is used rather than at import: the site's base path is set by the
// Router layer after this module loads, so a path fixed here would miss the base.
const choosePath = (): string => AppRoute.ProjectSection.href({ params: { section: "choose" } })
export const STORE_KEY = "holms-project-room-choices-v1"
const SAVED = "Saved in this browser. The address bar holds the same choices."

const LABEL: Readonly<Record<Sheet.Choice, string>> = { proceed: "Proceed", "not-now": "Not now", discuss: "Discuss" }
const AREA_TITLE: Readonly<Record<(typeof Areas)[number], string>> = {
  marketing: "Marketing",
  operations: "Operations and automation"
}

// Whether a sheet holds any answer or note. An empty sheet has no share code and no saved value.
const hasAnswers = (sheet: Sheet.Sheet): boolean => Object.keys(sheet.entries).length > 0
const codeOf = (sheet: Sheet.Sheet): string => (hasAnswers(sheet) ? Sheet.encode(sheet) : "")
const draftsOf = (sheet: Sheet.Sheet): Record<string, string> => {
  const drafts: Record<string, string> = {}
  for (const [id, entry] of Object.entries(sheet.entries)) if (entry.note !== undefined) drafts[id] = entry.note
  return drafts
}

// ---------------------------------------------------------------------------------------------------
// Messages and Commands
// ---------------------------------------------------------------------------------------------------

export const ChoiceMessage = UiSchema.TaggedEnum({
  Loaded: { link: Schema.NullOr(Schema.String), saved: Schema.NullOr(Schema.String) },
  PickedChoice: { id: Schema.String, choice: Sheet.Choice },
  ClearedChoice: { id: Schema.String },
  UpdatedNote: { id: Schema.String, text: Schema.String },
  RequestedReset: {},
  CanceledReset: {},
  ConfirmedReset: {},
  AcceptedLink: {},
  KeptSaved: {},
  ClickedDownloadJson: {},
  ClickedDownloadMarkdown: {}
})

export const ShareMessage = UiSchema.TaggedEnum({
  ClickedCopy: {},
  CopiedLink: {},
  FailedCopy: {}
})

// Reads the saved choices and the URL hash, once the page has mounted in the browser. It is a
// Subscription's Stream rather than a Command, so a Scene does not wait on it as pending work.
const loadChoices = Effect.gen(function*() {
  const store = yield* KeyValueStore.KeyValueStore
  const router = yield* Router.Router
  const link = router.location().hash.replace(/^#/, "")
  const saved = yield* store.get(STORE_KEY).pipe(Effect.orElseSucceed(() => undefined))
  return ChoiceMessage.Loaded({ link: link === "" ? null : link, saved: saved ?? null })
})

// Writes the code to storage and replaces the hash with it. An empty code clears both. The hash changes
// in place, so no history entry is added.
export class SaveChoices extends Command.Service<SaveChoices>()("project/SaveChoices", {
  args: { code: Schema.String }
}) {
  static readonly layer = this.toLayer(Effect.gen(function*() {
    const store = yield* KeyValueStore.KeyValueStore
    const router = yield* Router.Router
    return ({ code }: { readonly code: string }) =>
      Effect.gen(function*() {
        yield* store.set(STORE_KEY, code).pipe(Effect.ignore)
        yield* router.navigate(code === "" ? choosePath() : `${choosePath()}#${code}`, { replace: true }).pipe(Effect.ignore)
      })
  }))
}

// Copies the share link: the choose page with the sheet's code as its hash. The clipboard write starts
// at once, so it keeps the click's user activation.
export class CopyLink extends Command.Service<CopyLink>()("project/CopyLink", {
  args: { path: Schema.String, code: Schema.String },
  success: ShareMessage
}) {
  static readonly layer = this.toLayer(
    Effect.succeed(({ path, code }: { readonly path: string; readonly code: string }) =>
      Effect.tryPromise(async () => {
        const url = new URL(code === "" ? path : `${path}#${code}`, globalThis.location.href)
        await globalThis.navigator.clipboard.writeText(url.href)
      }).pipe(
        Effect.match({
          onSuccess: () => ShareMessage.CopiedLink(),
          onFailure: () => ShareMessage.FailedCopy()
        })
      )
    )
  )
}

// Saves a file the page made: the JSON or the Markdown export.
const DownloadFile = Command.make("project/DownloadFile", {
  args: { name: Schema.String, type: Schema.String, text: Schema.String }
}, ({ name, type, text }) => HtmlFiles.download(new File([text], name, { type })).pipe(Effect.as(Component.noop)))

// The copy button sits below the toast provider, so it can post the toast itself.
const ShareLink = Html.component({
  name: "ShareLink",
  props: Schema.Struct({ path: Schema.String, code: Schema.String }),
  model: Schema.Struct({}),
  message: ShareMessage
}).make({
  init: () => ({}),
  update: {
    ClickedCopy: ($) => $.run(CopyLink.make({ path: $.props.path, code: $.props.code })),
    CopiedLink: ($) =>
      $.send(ToastProvider, {
        _tag: "RequestedAdd",
        toast: {
          id: "link-copied",
          title: "Link copied.",
          description: "Anyone with the link can read your choices and notes.",
          type: "success"
        }
      }),
    FailedCopy: ($) =>
      $.send(ToastProvider, {
        _tag: "RequestedAdd",
        toast: {
          id: "link-copy-failed",
          title: "Copy failed.",
          description: "The link is in the address bar.",
          type: "error",
          priority: "high"
        }
      })
  },
  view: (h) =>
    h.button.class("project-button is-primary").on("click", ShareMessage.ClickedCopy()).children("Copy share link")
})

// ---------------------------------------------------------------------------------------------------
// The sheet
// ---------------------------------------------------------------------------------------------------

const ChoiceRadios = makeRadioGroup({ value: Sheet.Choice })

const ChoiceModel = Schema.Struct({
  sheet: Sheet.Sheet,
  // The note text as typed. The sheet trims it, so the field keeps its own copy: a trailing space stays.
  drafts: Schema.Record(Schema.String, Schema.String),
  // A link's sheet, waiting for the reader's answer while the saved sheet stays on screen.
  ask: Schema.NullOr(Sheet.Sheet),
  resetOpen: Schema.Boolean,
  status: Schema.String
})

export const ChoiceSheet = Html.component({
  name: "ChoiceSheet",
  props: Schema.Struct({ initiatives: Schema.Array(Initiative) }),
  model: ChoiceModel,
  message: ChoiceMessage
}).make({
  init: ($) => $.set({ sheet: Sheet.empty(), drafts: {}, ask: null, resetOpen: false, status: "" }),
  // Starts after mount, in the browser only: the load's message arrives once, and the sheet is then ours.
  subscriptions: () => [Subscription.make("load", Stream.fromEffect(loadChoices))],
  update: {
    // Order: a valid link that differs from saved choices asks first; else the link; else the saved
    // choices; else an empty sheet. Accepted choices are saved at once.
    Loaded: ($, { link, saved }) => {
      const known = $.props.initiatives.map((item) => item.id)
      const linked = link === null ? null : Option.getOrNull(Sheet.decode(link, known))
      const linkSheet = linked !== null && hasAnswers(linked) ? linked : null
      const savedSheet = saved === null ? Sheet.empty() : Option.getOrElse(Sheet.decode(saved, known), () => Sheet.empty())
      if (linkSheet !== null && hasAnswers(savedSheet) && Sheet.encode(linkSheet) !== Sheet.encode(savedSheet)) {
        return $.evolve({
          sheet: savedSheet,
          drafts: draftsOf(savedSheet),
          ask: linkSheet,
          status: "Your saved choices stay on screen until you answer about the link."
        })
      }
      if (linkSheet !== null) {
        return $.evolve({
          sheet: linkSheet,
          drafts: draftsOf(linkSheet),
          ask: null,
          status: "Loaded your choices from the link and saved them in this browser."
        }).run(SaveChoices.make({ code: codeOf(linkSheet) }))
      }
      if (hasAnswers(savedSheet)) {
        return $.evolve({
          sheet: savedSheet,
          drafts: draftsOf(savedSheet),
          ask: null,
          status: "Loaded your saved choices."
        }).run(SaveChoices.make({ code: codeOf(savedSheet) }))
      }
      // A link that holds nothing usable is cleared from the address bar, so no stale hash stays there.
      if (link !== null) {
        return $.evolve({
          sheet: Sheet.empty(),
          drafts: {},
          ask: null,
          status: "No choices yet. They save in this browser as you go."
        }).run(SaveChoices.make({ code: "" }))
      }
      return $.evolve({
        sheet: Sheet.empty(),
        drafts: {},
        ask: null,
        status: "No choices yet. They save in this browser as you go."
      })
    },
    PickedChoice: ($, { id, choice }) => {
      const sheet = Sheet.set($.model.sheet, id, choice)
      return $.evolve({ sheet, status: SAVED }).run(SaveChoices.make({ code: codeOf(sheet) }))
    },
    ClearedChoice: ($, { id }) => {
      const sheet = Sheet.clear($.model.sheet, id)
      return $.evolve({ sheet, status: SAVED }).run(SaveChoices.make({ code: codeOf(sheet) }))
    },
    UpdatedNote: ($, { id, text }) => {
      const draft = text.length > Sheet.NOTE_LIMIT ? text.slice(0, Sheet.NOTE_LIMIT) : text
      const sheet = Sheet.note($.model.sheet, id, draft)
      return $.evolve({ sheet, drafts: { ...$.model.drafts, [id]: draft }, status: SAVED }).run(
        SaveChoices.make({ code: codeOf(sheet) })
      )
    },
    RequestedReset: ($) => $.evolve({ resetOpen: true }),
    CanceledReset: ($) => $.evolve({ resetOpen: false }),
    ConfirmedReset: ($) =>
      $.evolve({ sheet: Sheet.reset(), drafts: {}, resetOpen: false, status: "Cleared. No choices yet." }).run(
        SaveChoices.make({ code: "" })
      ),
    AcceptedLink: ($) => {
      const sheet = $.model.ask
      if (sheet === null) return $.model
      return $.evolve({
        sheet,
        drafts: draftsOf(sheet),
        ask: null,
        status: "Loaded your choices from the link and saved them in this browser."
      }).run(SaveChoices.make({ code: codeOf(sheet) }))
    },
    KeptSaved: ($) => {
      if ($.model.ask === null) return $.model
      return $.evolve({ ask: null, status: "Kept your saved choices. The link was not loaded." }).run(
        SaveChoices.make({ code: codeOf($.model.sheet) })
      )
    },
    ClickedDownloadJson: ($) =>
      $.evolve({ status: "Downloaded project-room-choices.json." }).run(
        DownloadFile.make({
          name: "project-room-choices.json",
          type: "application/json",
          text: `${JSON.stringify($.model.sheet, null, 2)}\n`
        })
      ),
    ClickedDownloadMarkdown: ($) =>
      $.evolve({ status: "Downloaded project-room-choices.md." }).run(
        DownloadFile.make({
          name: "project-room-choices.md",
          type: "text/markdown",
          text: Sheet.toMarkdown($.model.sheet, $.props.initiatives)
        })
      )
  },
  head: () => [HtmlHead.style(chooseCss, { key: "project-choose" })],
  view: (h, model) => {
    const initiatives = h.props.initiatives
    const counts = { proceed: 0, "not-now": 0, discuss: 0, none: 0 }
    for (const item of initiatives) {
      const choice = model.sheet.entries[item.id]?.choice
      if (choice === undefined) counts.none++
      else counts[choice]++
    }

    const card = (item: typeof Initiative.Type) => {
      const choice = model.sheet.entries[item.id]?.choice ?? null
      const draft = model.drafts[item.id] ?? ""
      return h.article.key(item.id).class("project-card choose-card").attr("data-initiative", item.id).attr(
        "aria-labelledby",
        `choice-${item.id}`
      ).children(
        h.p.class("choose-tags").children(
          h.span.class("project-tag").children(AREA_TITLE[item.area]),
          item.tier === undefined ? null : h.span.class("project-tag").children(`Roadmap tier ${item.tier}`)
        ),
        h.h3.attr("id", `choice-${item.id}`).children(item.title),
        h.p.children(item.pitch),
        h.p.class("choose-meta").children(
          h.a.attr("href", AppRoute.Page.href({ params: { slug: item.source } })).children("Read the source page"),
          item.issue === undefined
            ? null
            : h.a.attr("href", `https://github.com/cchalc/holms-mechanical/issues/${item.issue}`).children(
              ` · Issue #${item.issue}`
            )
        ),
        ChoiceRadios(h, {
          key: `choice-${item.id}`,
          props: { value: choice, items: Sheet.Choices.map((value) => ({ value })), name: `choice-${item.id}` },
          onEmit: { Picked: ({ value }) => ChoiceMessage.PickedChoice({ id: item.id, choice: value }) },
          view: (group) =>
            group.root(h.div.class("choose-options").attr("aria-label", `Your choice for ${item.title}`)).children(
              Sheet.Choices.map((value) =>
                group.radio({ element: h.button.class("choose-radio"), value }).children(LABEL[value])
              )
            )
        }),
        choice === null
          ? null
          : h.button.class("choose-clear").on("click", ChoiceMessage.ClearedChoice({ id: item.id })).children("Clear answer"),
        Field(h, {
          key: `note-${item.id}`,
          props: { described: true, filled: draft !== "" },
          view: (field) =>
            field.root(h.div.class("choose-field")).children(
              field.label(h.label).children("Note (optional)"),
              field.control(h.textarea)
                .attr("rows", "2")
                .attr("maxlength", String(Sheet.NOTE_LIMIT))
                .value(draft)
                .on("input", ({ value }) => ChoiceMessage.UpdatedNote({ id: item.id, text: value })),
              field.description(h.p).children(`${draft.length} of ${Sheet.NOTE_LIMIT} characters`)
            )
        })
      )
    }

    // The copy button and the toasts sit under the provider, so the provider wraps the whole view.
    return ToastProvider(h, {
      props: { limit: 3 },
      view: (toasts) =>
        h.div.class("choose-sheet").attr("data-choices", Sheet.encode(model.sheet)).children(
          h.p.class("choose-status").attr("role", "status").children(model.status),
          Areas.map((area) => {
            const items = initiatives.filter((item) => item.area === area)
            return items.length === 0
              ? null
              : h.section.key(area).children(
                h.h2.children(AREA_TITLE[area]),
                h.div.class("project-grid").children(items.map(card))
              )
          }),
          h.section.class("choose-summary").attr("aria-label", "Your choices so far").children(
            h.p.class("choose-pills").attr("aria-live", "polite").children(
              h.span.class("project-tag").children(`Proceed ${counts.proceed}`),
              h.span.class("project-tag").children(`Not now ${counts["not-now"]}`),
              h.span.class("project-tag").children(`Discuss ${counts.discuss}`),
              h.span.class("project-tag").children(`No answer yet ${counts.none}`)
            ),
            h.div.class("choose-actions").children(
              ShareLink(h, { key: "share", props: { path: choosePath(), code: codeOf(model.sheet) } }),
              h.button.class("project-button").on("click", ChoiceMessage.ClickedDownloadJson()).children("Download JSON"),
              h.button.class("project-button").on("click", ChoiceMessage.ClickedDownloadMarkdown()).children(
                "Download Markdown"
              ),
              AlertDialog(h, {
                key: "reset",
                props: { open: model.resetOpen },
                onEmit: {
                  RequestedOpen: () => ChoiceMessage.RequestedReset(),
                  RequestedClose: () => ChoiceMessage.CanceledReset(),
                  Settled: () => undefined
                },
                view: (dialog) =>
                  h.div.children(
                    dialog.trigger(h.button.class("project-button")).children("Reset all"),
                    dialog.portal(h.div)?.children(
                      dialog.backdrop(h.div.class("choose-backdrop")),
                      dialog.viewport(h.div.class("choose-viewport")).children(
                        dialog.popup(h.div.class("choose-popup")).children(
                          dialog.title(h.h2).children("Reset all your choices?"),
                          dialog.description(h.p).children(
                            "Every answer and note on this page is cleared here and in the address bar. This cannot be undone."
                          ),
                          h.div.class("choose-dialog-actions").children(
                            dialog.initialFocus(dialog.close(h.button.class("project-button"))).children("Keep them"),
                            h.button.class("project-button is-primary").on("click", ChoiceMessage.ConfirmedReset()).children(
                              "Yes, reset everything"
                            )
                          )
                        )
                      )
                    )
                  )
              })
            )
          ),
          AlertDialog(h, {
            key: "link",
            props: { open: model.ask !== null },
            onEmit: {
              RequestedOpen: () => undefined,
              RequestedClose: () => ChoiceMessage.KeptSaved(),
              Settled: () => undefined
            },
            view: (dialog) =>
              h.div.children(
                dialog.portal(h.div)?.children(
                  dialog.backdrop(h.div.class("choose-backdrop")),
                  dialog.viewport(h.div.class("choose-viewport")).children(
                    dialog.popup(h.div.class("choose-popup")).children(
                      dialog.title(h.h2).children("Replace your saved choices with the link's?"),
                      dialog.description(h.p).children(
                        "This link holds different choices from the ones saved in this browser."
                      ),
                      h.div.class("choose-dialog-actions").children(
                        dialog.initialFocus(dialog.close(h.button.class("project-button"))).children("Keep mine"),
                        h.button.class("project-button is-primary").on("click", ChoiceMessage.AcceptedLink()).children(
                          "Replace with the link's choices"
                        )
                      )
                    )
                  )
                )
              )
          }),
          h.section.class("choose-next").children(
            h.h2.children("What happens next"),
            h.p.children(
              "The owner reviews your choices and turns them into cards on the team board. Nothing on this page is sent anywhere by itself."
            ),
            h.p.children(
              h.a.attr("href", Sheet.issueUrl({ path: choosePath() })).children("Report a technical problem"),
              " on GitHub. It opens a new issue with this page's name filled in. Your choices and notes are not included."
            )
          ),
          toasts.viewport(h.div.class("choose-toasts")).children(
            toasts.toasts.map((toast) =>
              toasts.root({ element: h.div.class("choose-toast"), toast }).children(
                toasts.title({ element: h.strong, toast }).children(toast.title),
                toast.description === undefined
                  ? null
                  : toasts.description({ element: h.p, toast }).children(toast.description),
                toasts.close({ element: h.button.attr("aria-label", "Dismiss"), toast }).children("×")
              )
            )
          )
        )
    })
  }
})

// Local storage in the browser. Where there is none (the server, a test), the sheet lives in memory for
// the length of the page's life, so nothing reads or writes a missing `localStorage`.
const hasLocalStorage = (): boolean => {
  try {
    return globalThis.localStorage !== undefined
  } catch {
    return false
  }
}
const browserStorage = hasLocalStorage()
  ? KeyValueStore.layerStorage(() => globalThis.localStorage)
  : KeyValueStore.layerMemory

// The sheet with the services its Commands and its load use. A test passes its own store and clipboard.
export const ChoiceSheetLive = (storage: Layer.Layer<KeyValueStore.KeyValueStore>, clipboard: Layer.Layer<CopyLink>) =>
  ChoiceSheet.pipe(
    Component.provide(storage, { server: false }),
    Component.provide(SaveChoices.layer.pipe(Layer.provide(storage)), { server: false }),
    Component.provide(clipboard, { server: false })
  )

const live = ChoiceSheetLive(browserStorage, CopyLink.layer)

// The choose section of the room. Its initiatives come from the room's data.
export const ChoiceSheetView = <Msg>(h: Html.H<Msg>, data: ProjectData) =>
  h.div.class("choose").attr("data-view", "choose").children(
    h.p.class("project-lede").children(`${data.initiatives.length} initiatives are waiting for a choice.`),
    h.p.children("For each one, pick Proceed, Not now or Discuss, and add a note if you like. Nothing is sent anywhere."),
    live(h, { key: "choice-sheet", props: { initiatives: data.initiatives } })
  )
