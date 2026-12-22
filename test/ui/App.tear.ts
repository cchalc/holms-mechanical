// tear model test for the root App: a seeded sequence of navigation messages, checked at quiet.
//
// Run under Bun by `just test-tear`. src/content reads its pages with Vite's import.meta.glob, which
// Bun does not provide, so the app is loaded through Vite's SSR loader (the same transform the
// server uses). The loader is started once per test file; each trial gets a fresh Story.
import { choice, expect, host, test, type Choice } from "@anomaly/tear/mbt"
import { fileURLToPath } from "node:url"
import { Story } from "effect/ui/testing"
import { createServer } from "vite"
import type * as AppModule from "../../src/App.ts"
import type * as RoutesModule from "../../src/routes.ts"

const root = fileURLToPath(new URL("../../", import.meta.url))
const vite = await createServer({
  root,
  appType: "custom",
  logLevel: "silent",
  server: { middlewareMode: true, hmr: false, watch: null }
})
const { App, AppMessage } = (await vite.ssrLoadModule("/src/App.ts")) as typeof AppModule
const { AppRoute } = (await vite.ssrLoadModule("/src/routes.ts")) as typeof RoutesModule

// A navigation the test can make. The slugs are the seeded content: one routable page, one that has no
// page, and the home route.
type Nav =
  | { readonly to: "page"; readonly slug: string }
  | { readonly to: "home" }
  | { readonly to: "findings" }
  | { readonly to: "project" }
  | { readonly to: "project-section"; readonly section: "timeline" | "workstreams" | "decisions" | "choose" }

// What the test sent, in the shape the app's route takes. Only the test knows this: the app does not
// keep a log of the messages it was sent.
interface Expected {
  readonly tag: "Home" | "Page" | "Findings" | "Project" | "ProjectSection"
  readonly slug: string | null
}

const expectedFor = (nav: Nav): Expected =>
  nav.to === "home"
    ? { tag: "Home", slug: null }
    : nav.to === "findings"
    ? { tag: "Findings", slug: null }
    : nav.to === "project"
    ? { tag: "Project", slug: null }
    : nav.to === "project-section"
    ? { tag: "ProjectSection", slug: null }
    : { tag: "Page", slug: nav.slug }

const navigation = host({
  open: () => Story.start(App, { route: AppRoute.Home() }),
  act: (story, nav: Nav) => {
    const route = nav.to === "home"
      ? AppRoute.Home()
      : nav.to === "findings"
      ? AppRoute.Findings()
      : nav.to === "project"
      ? AppRoute.Project()
      : nav.to === "project-section"
      ? AppRoute.ProjectSection({ params: { section: nav.section } })
      : AppRoute.Page({ params: { slug: nav.slug } })
    story.send(AppMessage.ChangedRoute({ route }))
    return null
  },
  // The route the model holds, as plain JSON.
  observe: (story) => ({
    tag: story.model.route._tag,
    slug: story.model.route._tag === "Page" ? story.model.route.params.slug : null
  })
})

export default test<Nav, { expected: Expected }, { navigation: typeof navigation }>({
  id: "app-navigation",
  maxSteps: 10,
  hosts: { navigation },
  state: () => ({ expected: { tag: "Home", slug: null } }),
  choices: (): Choice<Nav>[] => [
    choice<Nav>({ to: "page", slug: "example" }),
    choice<Nav>({ to: "page", slug: "no-such-page" }),
    choice<Nav>({ to: "home" }),
    choice<Nav>({ to: "findings" }),
    choice<Nav>({ to: "project" }),
    choice<Nav>({ to: "project-section", section: "timeline" })
  ],
  act(w, nav) {
    w.state.expected = expectedFor(nav)
    w.hosts.navigation.send(nav)
  },
  check(w) {
    const seen = w.snapshots.navigation
    const want = w.state.expected
    // The route the app holds is the one the last navigation named, whether or not it has a page.
    expect(seen.tag, "route-kind-follows-navigation").toEqual(want.tag)
    expect(seen.slug, "route-slug-follows-navigation").toEqual(want.slug)
  }
})
