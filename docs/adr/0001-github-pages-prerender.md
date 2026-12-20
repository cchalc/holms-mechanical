# 0001. Host the site on GitHub Pages from a prerendered build

- Status: accepted (owner decision, 2026-12-20)
- Issue: #31, under the findings spec #25

## Context

The site is an Effect UI app. Its pages are rendered on each request by a Node host
(`scripts/serve.mjs`), and the same components hydrate in the browser. The findings view (#25) needs a
shareable public link, and the content and research it shows change only when the repository changes.
Nothing on the site reads a database or calls an API at runtime: content and research are decoded at
build time.

## Options

1. **GitHub Pages, from a prerendered static build.** `vite build` renders every route with the same
   server entry and writes the HTML into `dist/`. The client hydrates that HTML. The repository is
   already on GitHub, and the deploy is a workflow step. Pages serves a project site under
   `/holms-mechanical/`, and answers an unknown path with `404.html` and status 404.
2. **Cloudflare Pages, from the same static build.** It is also static and would serve the same
   output, with a configurable 404 and redirects. It needs a new account and a second place to
   manage the site's settings, and it would be the only host outside GitHub.
3. **A Node host** (the current `scripts/serve.mjs`, deployed to a container or platform). Every
   request is rendered, so the status codes and redirects of the routes oracle hold exactly. It needs
   an always-on process, a platform account, and a runtime that must stay in step with the build.

## Decision

Host the site on GitHub Pages, from a prerendered static build that hydrates in the browser
(option 1). The Pages workflow (`.github/workflows/pages.yml`) runs `just check`, then
`BASE_PATH=/holms-mechanical/ just prerender`, then uploads `dist/` and deploys it. It deploys only
after the gate passes on `main`.

The build renders through the server entry, so there is one render path. The server entry lists the
paths to prerender (`prerender` in `src/entry.server.ts`), and the Effect UI Vite plugin writes each
one. The base path is set with `BASE_PATH` at build time, and the default `/` keeps local dev,
preview and the tests at the root.

## Consequences

- **Status codes.** A static host has no server to answer a status. An unknown path gets the
  prerendered `404.html`, which Pages serves with status 404. The routes oracle's not-found law holds
  for that path. Any other status fails the build.
- **Trailing slashes.** A page is written as `<slug>.html`, with no `<slug>/` directory, so a
  trailing-slash spelling such as `/<slug>/` finds no file and answers `404.html` on the live site. The
  routes oracle allows a 301 or the page with its canonical link, and the static host can give neither.
  The canonical URL is `/<slug>`, and that is what the site links.
- **Base path.** Every canonical, nav, listing, body and asset URL carries the prefix when
  `BASE_PATH` is set. The routes oracle checks this under `BASE_PATH=/holms-mechanical/` (law
  `routes/base-path`). Local dev, preview and tests run at the root.
- **Prerender list.** A route is live on the static site only if it is in the `prerender` list. The
  prerender test fails when a link on a prerendered page is not in that list, so a new findings
  subroute must be added to the list as it lands.
- **No runtime API.** Pages has no server, so the site cannot add a route that reads data at request
  time. Findings and content are decoded at build time, which the site already does.
- **Preview.** `just preview` still runs the Node host, which is not the deployed artifact. Bombadil
  runs against the prerendered output with `just test-ui-static`, and against the Node host with
  `just test-ui`.
- **Public repository.** Pages serves the built site publicly. The build holds only what the
  repository already publishes, and the leak scan runs before every deploy.
- **Deploy control.** The workflow deploys on push to `main` and on manual dispatch. Enabling Pages
  and choosing the deploy source is a repository setting that the owner changes.
