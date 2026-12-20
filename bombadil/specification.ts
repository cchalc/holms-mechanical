// Bombadil specification for the whole site. `just test-ui` builds the site, serves it with
// scripts/serve.mjs and explores it in headless Chrome. Exploration stays on the origin (Bombadil's
// default), so external links in content are never followed.
import { always } from "@antithesishq/bombadil"
import { extract, weighted } from "@antithesishq/bombadil/browser"
import { isAction } from "@antithesishq/bombadil/actions"
import { back, clicks, forward, reload } from "@antithesishq/bombadil/browser/defaults/actions"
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
const onNotFoundPage = extract((state) => state.document.querySelector("h1")?.textContent?.trim() === "Page not found")
// The last action was a click on an anchor, so it followed a link.
const followedLink = extract((state) => {
  const action = state.lastAction
  return action !== null && typeof action === "object" && "Click" in action && action.Click.fingerprint.tag === "a"
})

// Site properties. Each must hold in every state.
export const everyPageHasTitle = always(() => pageTitle.current.length > 0)
export const everyPageHasOneH1 = always(() => h1Count.current === 1)
export const navIsAlwaysPresent = always(() => navCount.current === 1)
// A link on a page points at a page that exists. The router handles these clicks in the browser, so
// a broken link would not show as an HTTP error; the not-found page is the signal.
export const internalLinksNeverReachNotFound = always(() => !(followedLink.current && onNotFoundPage.current))

// Default browser properties: uncaught exceptions, unhandled rejections, error-level console messages
// and HTTP 400+ responses for the page.
export { noConsoleErrors, noHttpErrorCodes, noUncaughtExceptions, noUnhandledPromiseRejections }

// Navigation: weighted link clicks, with back, forward and reload.
const linkClicks = clicks.filter((action) => isAction(action, "Click") && action.Click.fingerprint.tag === "a")
export const navigate = weighted([
  [8, linkClicks],
  [1, back],
  [1, forward],
  [1, reload]
])
