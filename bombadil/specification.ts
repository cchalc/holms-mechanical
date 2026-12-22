// Bombadil specification for the whole site. `just test-ui` builds the site, serves it with
// scripts/serve.mjs and explores it in headless Chrome. Exploration stays on the origin (Bombadil's
// default), so external links in content are never followed.
import { always, eventually, next } from "@antithesishq/bombadil"
import { extract, weighted } from "@antithesishq/bombadil/browser"
import { isAction } from "@antithesishq/bombadil/actions"
import { back, clicks, forward, reload, scroll } from "@antithesishq/bombadil/browser/defaults/actions"
import {
  noConsoleErrors,
  noHttpErrorCodes,
  noUncaughtExceptions,
  noUnhandledPromiseRejections
} from "@antithesishq/bombadil/browser/defaults/properties"

// Cells, read in every state the explorer captures.
const pageTitle = extract((state) => state.document.title.trim())
const h1Count = extract((state) => state.document.querySelectorAll("h1").length)
const navCount = extract((state) => state.document.querySelectorAll("nav[aria-label='Pages']").length)
// Shared by the cells below: an extractor must read only its state, never another cell.
const isNotFound = (state: { readonly document: Document }): boolean =>
  state.document.querySelector("h1")?.textContent?.trim() === "Page not found"
const onNotFoundPage = extract((state) => isNotFound(state))
// The last action was a click on an anchor, so it followed a link.
const followedLink = extract((state) => {
  const action = state.lastAction
  return action !== null && typeof action === "object" && "Click" in action && action.Click.fingerprint.tag === "a"
})

// Project room cells. The room lives under /project (and the base path, when the site is served under one).
// A room page is any /project path that is not the not-found page.
const onRoomPage = extract((state) => /\/project(\/|$)/.test(state.window.location.pathname) && !isNotFound(state))
const onChoosePage = extract((state) => /\/project\/choose\/?$/.test(state.window.location.pathname))
const roomSubnavCount = extract((state) => state.document.querySelectorAll("nav[aria-label='Project room']").length)
const roomCurrentCount = extract((state) =>
  state.document.querySelectorAll("nav[aria-label='Project room'] a[aria-current='page']").length
)
// The sheet's code as the page shows it, and the code the choose page saved to local storage. The sheet
// draws the status line once it has loaded the saved choices; before that the status is empty.
const choiceCode = extract((state) => state.document.querySelector("[data-choices]")?.getAttribute("data-choices") ?? null)
const choiceLoaded = extract((state) => (state.document.querySelector(".choose-status")?.textContent ?? "").trim() !== "")
const storedCode = extract((state) => {
  try {
    // The key is the choose page's STORE_KEY in src/components/project/ChoiceSheetView.ts.
    return state.window.localStorage.getItem("holms-project-room-choices-v1") ?? ""
  } catch {
    return null
  }
})
const lastActionIsReload = extract((state) => state.lastAction === "Reload")
// The share code in the address bar (the choose page writes the saved code there after each save).
const hashCode = extract((state) => state.window.location.hash.replace(/^#/, ""))

// Site properties. Each must hold in every state.
export const everyPageHasTitle = always(() => pageTitle.current.length > 0)
export const everyPageHasOneH1 = always(() => h1Count.current === 1)
export const navIsAlwaysPresent = always(() => navCount.current === 1)
// A link on a page points at a page that exists. The router handles these clicks in the browser, so
// a broken link would not show as an HTTP error; the not-found page is the signal.
export const internalLinksNeverReachNotFound = always(() => !(followedLink.current && onNotFoundPage.current))

// Project room properties. The room's sub-nav is on every room page, and exactly one of its links is the
// current page.
export const roomSubnavIsPresent = always(() => !onRoomPage.current || roomSubnavCount.current === 1)
export const oneRoomLinkIsCurrent = always(() => !onRoomPage.current || roomCurrentCount.current === 1)

// The choices on screen are the ones saved in this browser. Once the page has loaded them, its sheet
// code equals the stored code, in every state. This is strict on purpose: a grace window would let the
// explorer leave the page and come back inside it, where an empty sheet matches empty storage. A fresh
// visit (a link into the choose page) loads from storage, so this also covers navigation: a page that
// skipped saving shows a code storage does not have, and fails at the first answer.
export const choicesMatchStorage = always(() =>
  !onChoosePage.current || !choiceLoaded.current || choiceCode.current === storedCode.current
)

// The toast region is a manual popover that stays open on the choose page. With no toasts it must draw no
// box: no border, no height, and it sits bottom right. The popover's default border and inset used to draw an
// empty box under the sub-nav.
const toastBox = extract((state) => {
  const region = state.document.querySelector(".choose-toasts")
  if (region === null || region.querySelector(".choose-toast") !== null) return true
  const style = state.window.getComputedStyle(region)
  const rect = region.getBoundingClientRect()
  return style.borderTopWidth === "0px" && rect.height === 0 && rect.bottom > state.window.innerHeight / 2
})
export const emptyToastRegionDrawsNoBox = always(() => toastBox.current)

// Reload keeps the choices: a reload from a settled sheet shows the same choices again. Settled means the
// save has finished: the code on screen, the stored code and the code in the address bar agree. Checking
// only from there keeps the property about persistence, not about the moment between a click and its save:
// a reload inside that moment rightly brings back the last saved choices, or, after clearing the sheet, the
// link's choices still in the address bar. An empty address bar also counts as settled, since the stored
// code alone must then restore the sheet. Before the load runs the server's empty sheet is on screen, so the
// check waits for the status line; the window allows for a slow first load on CI runners.
export const reloadKeepsChoices = always(() => {
  const before = choiceCode.current
  const settled =
    onChoosePage.current && choiceLoaded.current && before !== null && before === storedCode.current &&
    (hashCode.current === before || hashCode.current === "")
  if (!settled) return true
  return next(() =>
    lastActionIsReload.current
      ? eventually(() => choiceLoaded.current && choiceCode.current === before).within(10, "seconds")
      : true
  )
})

// Default browser properties: uncaught exceptions, unhandled rejections, error-level console messages
// and HTTP 400+ responses for the page.
export { noConsoleErrors, noHttpErrorCodes, noUncaughtExceptions, noUnhandledPromiseRejections }

// Navigation: weighted link clicks, with back, forward and reload. A link into /diagrams/ opens Archify's
// generated viewer (scripts/diagrams.mjs), a third-party page with its own markup, so the site's properties
// (one h1, the canonical link) do not describe it: those links stay out. Its file is checked by the prerender
// test and the diagrams check.
const isDiagramHref = (href: string | null | undefined): boolean => /\/diagrams\//.test(href ?? "")
const linkClicks = clicks.filter((action) =>
  isAction(action, "Click") && action.Click.fingerprint.tag === "a" && !isDiagramHref(action.Click.fingerprint.href)
)
// Room links: the sub-nav and the room's links into /project/*. Weighted above the other links.
const roomLinks = clicks.filter((action) =>
  isAction(action, "Click") && action.Click.fingerprint.tag === "a" &&
  /\/project(\/|$)/.test(action.Click.fingerprint.href ?? "")
)
// Choose controls: the answer radios and "Clear answer". "Copy share link" is in at low weight: it is the only
// toast source, so the toast property sees a real toast. The downloads stay out: they save files outside the page.
// The reset flow (Reset all, then its confirm or keep button) is in at low weight.
const chooseRadios = clicks.filter((action) =>
  isAction(action, "Click") && action.Click.fingerprint.role === "radio"
)
const clearAnswer = clicks.filter((action) =>
  isAction(action, "Click") && action.Click.fingerprint.tag === "button" &&
  action.Click.fingerprint.textContent?.trim() === "Clear answer"
)
const buttonNamed = (name: string) => clicks.filter((action) =>
  isAction(action, "Click") && action.Click.fingerprint.tag === "button" &&
  action.Click.fingerprint.textContent?.trim() === name
)
const copyShareLink = buttonNamed("Copy share link")
const resetAll = buttonNamed("Reset all")
const resetConfirm = buttonNamed("Yes, reset everything")
const resetKeep = buttonNamed("Keep them")
export const navigate = weighted([
  [8, linkClicks],
  [6, roomLinks],
  [8, chooseRadios],
  [2, clearAnswer],
  [1, copyShareLink],
  [1, resetAll],
  [1, resetConfirm],
  [1, resetKeep],
  // General scrolling on every page.
  [3, scroll],
  // On the choose page the radios sit below the fold, so scrolling there is weighted higher.
  [6, scroll.when(() => onChoosePage.current)],
  [1, back],
  [1, forward],
  [1, reload],
  // A reload on a loaded choose page, so reloadKeepsChoices sees answered sheets come back.
  [3, reload.when(() => onChoosePage.current && choiceLoaded.current)]
])
