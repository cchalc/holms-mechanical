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
(option 1). The Pages workflow (`.github/workflows/pages.yml`) runs on `main` only. Its build job runs
`just check`, then `BASE_PATH=/holms-mechanical/ just prerender`, then `just check-pages` on `dist/`, then
`just test-ui-static` against the prerendered files, and uploads `dist/`. Its deploy job, which needs the build,
is the only job with `pages: write` and `id-token: write`. Manual dispatch on another ref builds nothing and
deploys nothing.

The build renders through the server entry, so there is one render path. The server entry lists the
paths to prerender (`prerender` in `src/entry.server.ts`), and the Effect UI Vite plugin writes each
one. The base path is set with `BASE_PATH` at build time, validated by `scripts/base-path.mjs`, and the
default `/` keeps local dev, preview and the tests at the root.

## Consequences

- **Status codes.** A static host has no server to answer a status. An unknown path gets the
  prerendered `404.html`, which Pages serves with status 404. The routes oracle's not-found law is
  judged on the Node host (`scripts/serve.mjs`), not on this static build. The static build is checked by
  `just check-pages` (the 404.html file) and by `just test-ui-static` (Bombadil, which requests an unknown
  path). Any other status fails the build.
- **Trailing slashes, case, double slashes and percent spellings.** A page is written as `<slug>.html`,
  with no `<slug>/` directory, so a trailing-slash spelling such as `/<slug>/` finds no file and answers
  `404.html` on the live site. The routes oracle's trailing-slash, case, double-slash and percent laws allow
  a 301 for some spellings, and Pages cannot give one. Those laws are not changed here. Open owner decision
  L3: should they be scoped to the Node host?
- **Base path.** Under `BASE_PATH`, the routes oracle's law `routes/base-path` judges the canonical,
  header, icon and stylesheet links on the page. It does not judge the body, the listing, or the scripts:
  vitest renders only the dev document, so the production scripts are judged on `dist/` by
  `just check-pages`. Open owner decision L1: should the law be extended to body links? Today
  `just check-pages` judges the root-relative links on the built files, body included. A relative link in a body, such as `(blog-content-audit)`, resolves against the page's own URL,
  which already carries the base path, so the gate does not judge it. `vite.config.ts` and the static server
  read the base from `BASE_PATH`. Vitest forces `BASE_URL` to `/`, so the law does not judge the default
  export under the base; the static build gate covers it.
- **Prerender list.** A route is live on the static site only if it is in the `prerender` list. The
  prerender test fails when a canonical link, an image or an anchor on a prerendered page names a path that
  is not in that list. Findings subroutes must be added as their PRs land: `/findings/method` (#75) and
  `/findings/prospects` (#76) are not yet in the list.
- **No runtime API.** Pages has no server, so the site cannot add a route that reads data at request
  time. Findings and content are decoded at build time, which the site already does.
- **Preview.** `just preview` still runs the Node host, which is not the deployed artifact. Bombadil
  runs against the prerendered output with `just test-ui-static`, and against the Node host with
  `just test-ui`.
- **Public repository.** Pages serves the built site publicly. The build holds only what the
  repository already publishes. `just check` runs the leak scan before the build, so it runs before every deploy.
- **Deploy control.** The workflow deploys only from `main`, with `if` guards on both jobs. The
  `github-pages` environment's deployment-branch policy already allows only `main` (checked read-only,
  2026-12-20), so L5 is in place. The guards are defense in depth: the environment would refuse another
  branch even without them. This change does not touch the environment or the Pages settings, which the owner
  changes.
- **Open owner decision L4.** Should the Pages `404.html` half of the approved law (item 4) get its own oracle
  law, or stay a build and deploy gate (`check-pages`, `test-ui-static`)?
