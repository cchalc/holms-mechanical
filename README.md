# Holm's Mechanical: research and automation notebook

[![check](https://github.com/cchalc/holms-mechanical/actions/workflows/check.yml/badge.svg)](https://github.com/cchalc/holms-mechanical/actions/workflows/check.yml)

Research, plans and automation prototypes for an independent auto repair shop, published as a
server-rendered [Effect UI](https://ui.effect.website/) site.

> **Here for the content, not the code?** Read **[GUIDE.md](GUIDE.md)**. It explains where every
> page is and how decisions were made, with no setup needed.

This README is for engineers and agents: how to get running, how the site is built, and how work
moves through the repository. [AGENTS.md](AGENTS.md) holds the binding working rules.

## Table of contents

- [Getting started](#getting-started)
- [Everyday commands](#everyday-commands)
- [Architecture](#architecture)
- [Adding or changing a page](#adding-or-changing-a-page)
- [Testing](#testing)
- [How work flows](#how-work-flows)
- [Repository map](#repository-map)
- [Contributing](#contributing)
- [License](#license)

## Getting started

### The guided way

```sh
git clone https://github.com/cchalc/holms-mechanical.git
cd holms-mechanical
scripts/onboard.sh
```

[`scripts/onboard.sh`](scripts/onboard.sh) is an interactive wizard. It checks your tools, builds
the dev shell, installs dependencies and the test browser, writes `.env.local`, pins your GitHub
account, optionally connects the Fizzy board, and finishes with `just check`. It shows each step
before running it, and it is safe to re-run.

### By hand

Prerequisites (nothing is installed with Homebrew):

| Tool | Why | Install |
| :---- | :---- | :---- |
| [devenv](https://devenv.sh/getting-started/) | Pins Node 22, pnpm, Bun, just, jq, Python | Nix-based installer from its docs |
| [direnv](https://direnv.net/) | Loads the devenv shell and `.env.local` on `cd` | `nix profile install nixpkgs#direnv` |
| [gh](https://cli.github.com/) | Issues, PRs, CI status | `nix profile install nixpkgs#gh` |
| [Worktrunk](https://worktrunk.dev/) (`wt`) | One worktree per work stream (`just stream`) | `cargo install worktrunk` |
| [deciduous](https://deciduous.dev/) | The decision graph and agent message board | `cargo install deciduous` |

```sh
direnv allow                 # builds the devenv shell the first time
just setup                   # pnpm install --frozen-lockfile
just browsers                # once per machine: headless Chrome for the browser tests
cp .env.example .env.local   # settings; gitignored, chmod 600, values never committed
just check                   # the gate: if this passes, you're set up
```

Settings live only in `.env.local` (see [`.env.example`](.env.example) for the names). Child
worktrees read the primary checkout's `.env.local`, so there is one copy per machine. An optional
`.leak-terms.local` lists private words the leak scan must block.

## Everyday commands

Run `just` for the full list. CI runs the same recipes.

| Recipe | What it does |
| :---- | :---- |
| `just dev` | Dev server with hot reload, server rendering included (http://localhost:5173) |
| `just build` | Production build: client to `dist/`, server bundle to `.vite/server` |
| `just preview` | Build, then serve it with the production host `scripts/serve.mjs` |
| `just check` | **The gate:** typecheck, lint-oracles, test, test-scripts, test-tear, leak-scan, check-lock |
| `just typecheck` | `tsc --noEmit` |
| `just test` | vitest: unit, property, Story/Play and oracle tests |
| `just test-scripts` | Python unittest for `scripts/` (Fizzy mirror, leak scan, decisions page) |
| `just test-tear` | tear model test of app navigation, run under Bun |
| `just test-ui` | Bombadil explores the built site in headless Chrome (about a minute) |
| `just oracles [files]` | TanStack Oracles gap check: do the oracles catch planted bugs? No arguments checks every owned file |
| `just lint-oracles` | Lints the oracle files and the code they own (`@tanstack/eslint-plugin-oracles`) |
| `just leak-scan` | Blocks credentials, personal paths, emails, `.env.local` values, private terms |
| `just check-lock` | Lockfile may only point at registry.npmjs.org |
| `just stream <type>/<slug>` | New Worktrunk worktree and branch for one piece of work |
| `just decisions` | Regenerate [`content/decisions.md`](content/decisions.md) from the decision graph |
| `just fizzy-check`, `fizzy-dry`, `fizzy-sync` | One-way mirror of open issues onto the Fizzy board (sync needs the owner's OK) |

## Architecture

The site is an Effect UI app with three sources, all read at build time:
- Every Markdown file in `content/` becomes a page with one canonical URL.
- The research records in `research/<topic>/` (JSON and JSONL) are decoded into the findings
  views under `/findings`.
- The two data files in `src/project/` feed the Project room at `/project`.

Pages are rendered on the server, then hydrated in the browser. GitHub Pages serves a static build
of the same pages.

```mermaid
flowchart LR
  MD["content/*.md<br/>frontmatter + body"] --> MV["MarkdownVite<br/>(vite.config.ts)<br/>validates PageFrontmatter"]
  MV --> CS["src/content/Content.ts<br/>pages, listed, findEntry"]
  RS["research/topic/*.json, *.jsonl"] --> FD["src/domain/Findings.ts<br/>decodeFindings (also run by<br/>vite.config.ts at build start)"]
  FD --> FS["src/content/Findings.ts<br/>overview, why Tilbury,<br/>prospect board, replay"]
  PJ["src/project/<br/>snapshot.json, initiatives.json"] --> PS["src/content/Project.ts<br/>projectData"]
  CS --> APP["src/App.ts<br/>route → page, head, layout"]
  FS --> APP
  PS --> APP
  R["src/routes.ts<br/>AppRoute"] --> APP
  APP --> SSR["src/entry.server.ts<br/>HtmlServerHttp.layerHttp<br/>status 200 / 404, prerender list"]
  SSR -->|dev| HSV["HtmlServerVite<br/>(just dev)"]
  SSR -->|prod| SRV["scripts/serve.mjs<br/>dist/ assets + handler"]
  SSR -->|static| GP["vite build → dist/<br/>GitHub Pages"]
  APP --> CL["src/entry.client.ts<br/>HtmlHydrate + BrowserRouter"]
```

1. **Content.** One file per page. The file name is the slug, and it must match
   `^[a-z0-9][a-z0-9-]*$`. `content/index.md` is the home page's body and is never listed.
2. **Validation at build time.** `MarkdownVite` checks every file's frontmatter against
   `PageFrontmatter` in [`src/domain/Page.ts`](src/domain/Page.ts), so a bad page fails the build
   rather than the reader. Directives are rejected (`islands: {}`).
3. **The content store.** [`src/content/Content.ts`](src/content/Content.ts) loads every page
   eagerly. It throws on any of these:
   - an invalid file name;
   - a reserved slug (`findings` or `project`; see `ReservedSlugs` in `src/domain/Page.ts`);
   - a missing `index.md`.

   It exposes `pages`, `listed` (the home-page order), `home` and `findEntry(slug)`.
4. **The findings data.** [`src/content/Findings.ts`](src/content/Findings.ts) reads every file under
   `research/` as text and decodes it with [`src/domain/Findings.ts`](src/domain/Findings.ts).
   `vite.config.ts` runs the same decoder when the build starts, so a record that breaks the data
   contract fails the build. A topic folder the contract doesn't name is left out, but these are
   refused:
   - a file directly under `research/`, or nested below a topic folder;
   - a folder whose name is a near miss of a contract topic and holds contract files.

   From the decoded `findings` it computes what each view reads:
   - the overview, which [`FindingsView`](src/components/FindingsView.ts) renders;
   - the Why Tilbury view ([`src/domain/WhyTilbury.ts`](src/domain/WhyTilbury.ts));
   - the ranked prospect board ([`src/domain/Prospects.ts`](src/domain/Prospects.ts) and
     [`ProspectScore.ts`](src/domain/ProspectScore.ts));
   - the method replay ([`src/domain/Replay.ts`](src/domain/Replay.ts)).
5. **The Project room data.** [`src/content/Project.ts`](src/content/Project.ts) decodes two files
   with closed schemas from [`src/domain/Project.ts`](src/domain/Project.ts). A private or unknown
   field fails the load.
   - `src/project/snapshot.json` is a public-safe projection of the decision graph and GitHub,
     written by `just project-data`.
   - `src/project/initiatives.json` is hand-written, and each initiative must cite a routable page.
6. **Routing.** [`src/routes.ts`](src/routes.ts) declares one `AppRoute` union:
   - Home `/`;
   - the findings group: `/findings`, `/findings/why-tilbury`, `/findings/prospects` (its filters and
     sort are in the query string), `/findings/prospects/:id` and `/findings/method`;
   - the Project room: `/project` and `/project/:section`, where the section is a closed list
     (`timeline`, `workstreams`, `decisions` and `choose`);
   - Page `/:slug`;
   - NotFound `/*`.

   Whether a slug names a page is up to the content store: unknown slugs, drafts and `index` all
   get the not-found page. So do unknown prospect ids and unknown room sections.
7. **Rendering.** [`src/App.ts`](src/App.ts) picks the page component from
   [`src/pages/`](src/pages/) (Home, Findings, WhyTilbury, FindingsProspects, Method, Project,
   Content or NotFound) and draws it inside [`Layout`](src/components/Layout.ts).
   [`MarkdownBody`](src/components/MarkdownBody.ts) renders the compiled document, demoting level-1
   headings to h2 so each page has exactly one h1. Titles follow the pattern "Page · Project
   notes", and each page declares its canonical URL. The room's screens are in
   [`src/components/project/`](src/components/project/), under the `.project` CSS scope. The
   findings views use the `.findings` scope.
8. **Serving.** [`src/entry.server.ts`](src/entry.server.ts) wraps the app with
   `HtmlServerHttp.layerHttp` and sets the HTTP status. It returns 404 for unknown slugs, drafts,
   `index`, unknown prospect ids and the catch-all, and 200 otherwise.
   - In development, `HtmlServerVite` renders each request.
   - In production, [`scripts/serve.mjs`](scripts/serve.mjs) serves `/assets/*` from `dist/` with a
     path-containment check, and sends everything else to the server bundle.
     [`scripts/request-target.mjs`](scripts/request-target.mjs) escapes malformed `%` sequences so
     they reach the real 404 page.
   - For GitHub Pages, `vite build` renders every path in the `prerender` list to static HTML under
     `BASE_PATH`, including `404.html`. `scripts/check-pages.mjs` then checks the built links.
9. **Hydration.** [`src/entry.client.ts`](src/entry.client.ts) hydrates `#app` with the same `App`
   and a `BrowserRouter`. Navigation after that runs in the browser. The Project room's choose
   screen is the one stateful screen:
   - it loads saved choices after hydration;
   - it keeps them in local storage (`KeyValueStore`) and in the URL hash;
   - it exports them as JSON or Markdown.

**Effect UI modules in use:**
- `effect/ui`: Route, Router, Head, UiSchema, Command, Component, Subscription.
- `effect/ui/html`: Html, HtmlHead, HtmlHydrate, HtmlFiles, HtmlSubscription, BrowserRouter,
  Markdown.
- `effect/ui/kit`, in the findings views and the room: Accordion, AlertDialog, Collapsible, Dialog,
  Field, Meter, NavigationLinks, Progress, `makeRadioGroup`, `makeTabs`, ToastProvider and
  ToggleGroup.
- The build and server: `effect/ui/html/{MarkdownVite, HtmlServerVite, HtmlServerHttp}`.
- The tests: `effect/ui/testing` and `effect/ui/html/testing`.

The authoritative docs are local, in `node_modules/effect/ai-docs/src/90_ui/*/LLMS.md`. Read them
before writing UI code; APIs from older Effect or Foldkit examples don't apply.

**Stack:** TypeScript (strict, `exactOptionalPropertyTypes`, `noUncheckedIndexedAccess`), `effect`
4.2.x with every `@effect/*` package on the same version, Vite 8, Node 22 (`engines >=22.19`),
pnpm. Bun is here only because tear runs model tests under it. `#*` imports map to `src/*.ts`
(`package.json` `imports`).

## Adding or changing a page

```markdown
---
title: "A clear title"
summary: "One sentence: what this page answers."
date: 2026-12-20
tags: research, fleet
draft: false
---

Body in Markdown. A level-1 heading here is rendered as h2.
```

- `title` and `summary` are required, trimmed, and can't be blank.
- `date` is optional, `YYYY-MM-DD`, and must be a real calendar day.
- `tags` is a comma-separated list. One pair of `[ ]` is tolerated; repeats are dropped.
- `draft` is `true` or `false`. A draft gets no URL (404) and isn't listed. Its body may still ship
  in the client bundle, so don't use drafts for anything private.
- Any other key fails the build.
- The home page lists dated pages newest first, then undated ones, then by title. The order is
  independent of locale.

Content-only work happens in a `content/<slug>` stream and touches only `content/` (and images
beside it). Preview it with `just dev`. `content/decisions.md` is generated: change the decision
graph and run `just decisions`, never edit the page by hand.

## Testing

Pick the cheapest layer that can catch the bug. Bug fixes start with a failing test at that layer.

| Layer | Tool | Where | Recipe |
| :---- | :---- | :---- | :---- |
| Types | TypeScript (strict) | everything | `just typecheck` |
| Units and components | vitest, `@effect/vitest`, Effect UI Story and Play | `test/domain/`, `test/content/`, `test/ui/` | `just test` |
| Properties | [tear](https://github.com/anomalyco/tear) property tests | `test/domain/*.property.test.ts` | `just test` |
| Models | tear model test of app navigation | `test/ui/App.tear.ts` | `just test-tear` |
| Scripts | Python unittest, offline (no network, no `gh`) | `scripts/test_*.py` | `just test-scripts` |
| Whole site in a browser | [Bombadil](https://antithesishq.github.io/bombadil/) | `bombadil/specification.ts` | `just test-ui` |
| Do the tests catch real bugs? | [TanStack Oracles](https://github.com/TanStack/oracles), its lint rules and gap check | `test/oracles/` | `just lint-oracles`, `just oracles` |

- **Bombadil** explores the built site through link clicks, back, forward and reload. It checks
  that every page has a non-empty title and exactly one h1, that the nav is present, and that no
  internal link reaches the not-found page. A broken link anywhere in `content/` fails it.
- **The oracles** cover how URLs map to pages, how the home page orders its list, and how
  frontmatter becomes a page. Their first run found and fixed eight classes of bug:

| Oracle | Bug class | How much it hit |
| :---- | :---- | :---- |
| Routes | No page declared a canonical URL, so `/example`, `/example/` and `/ex%61mple` were three pages to a search engine | every page |
| Routes | A malformed `%` escape got an empty 404 instead of the not-found page | 16 of 544 URLs tried |
| Listing | Home-page order depended on the machine's locale, so server and browser could disagree | 15% of title pairs |
| Listing | Different pages could compare equal, so file order decided the list | 0.5% of title pairs |
| Frontmatter | Impossible dates such as `2026-02-30` were accepted | 773 of 3,696 dates |
| Frontmatter | Blank titles and summaries were accepted | 40 of 85 blank strings |
| Frontmatter | Repeated tags were kept | 354 of 4,096 tag lists |
| Frontmatter | `tags: [seo, audit]` was read as the tags "[seo" and "audit]" | 8 of 20 content files |

**CI** ([`.github/workflows/check.yml`](.github/workflows/check.yml)) runs on pushes to `main` and on
every pull request. It has three jobs: `check` (`just setup`, then `just check`, with full history
for the leak scan), `ui` (`just browsers`, then `just test-ui`) and `whitespace`
(`git diff --check`). The oracle lint runs inside `just check`; the gap check doesn't, so run `just oracles` when you
change an oracle or the code it owns.

## How work flows

Work runs as many short **streams** at once. Each stream is one Worktrunk worktree on its own
branch, often with its own AI agent. Every stream commits early and often, and every change lands
through a pull request.

```mermaid
flowchart LR
  I[Issue or idea] --> S["just stream type/slug<br/>(own worktree + branch)"]
  S --> C["small signed commits<br/>just check before each"]
  C --> P[push + pull request]
  P --> CI["CI: check, ui (Bombadil), whitespace"]
  CI --> M["merge to main<br/>(merge commit)"]
  M --> D["decision graph and<br/>content/decisions.md"]
```

- **Streams and version control.** `just stream` runs `wt switch --create`. New worktrees link
  `.env.local` and `.leak-terms.local` from the primary checkout and install dependencies
  ([`.config/wt.toml`](.config/wt.toml)), and `wt merge` runs `just check` first. jj is colocated
  in the primary checkout only. Shared files (`package.json`, `pnpm-lock.yaml`, configs) have one
  owner at a time; dependency changes happen on `main` or in a stream made for them. See
  [`parallel-streams`](.agents/behaviors/parallel-streams/BEHAVIOR.md) and
  [`commit-early-often`](.agents/behaviors/commit-early-often/BEHAVIOR.md).
- **Commits.** Header `type(scope): imperative lowercase description`, 50 characters or fewer,
  where type is feat, fix, docs, style, refactor, perf, test or chore. Issue work starts the body
  with `Refs: #N`; the body has `Problem:` and `Solution:` paragraphs. Commits are signed and never
  use `--no-verify`. Stage files by name, never `git add -A` or `git add .`.
- **Decisions.** Choices are recorded as they're made in a [deciduous](https://deciduous.dev/)
  graph: goal → options → decision (chosen or rejected, with the reason) → actions → outcomes. The
  graph is committed at `.deciduous/graph.json`, and a session-end hook imports each Claude Code
  transcript into it. Browse it with `deciduous serve`, or read the generated
  [decisions page](content/decisions.md). Decisions that outlive a session become ADRs in
  `docs/adr/` (created when the first one is needed).
- **Parallel agents** coordinate on the deciduous message board (`deciduous board read --unanswered
  <label>`), never through scratch files.
- **Tracking.** [GitHub Issues](https://github.com/cchalc/holms-mechanical/issues) are canonical.
  Larger efforts are *maps* (`wayfinder:map`) with child tickets; triage labels are in
  [`docs/agents/triage-labels.md`](docs/agents/triage-labels.md). A Fizzy board mirrors open issues
  one-way for collaborators and never writes back to GitHub
  ([`docs/agents/issue-tracker.md`](docs/agents/issue-tracker.md)).
- **Steps only the owner takes.** Pushes, pull requests and merges, shared-board writes, logins and
  secrets need the owner's say-so ([`human-only-gates`](.agents/behaviors/human-only-gates/BEHAVIOR.md)).
- **Public by default.** This repository is public. `just leak-scan` runs in every `just check`
  and on every merge ([`public-repo-hygiene`](.agents/behaviors/public-repo-hygiene/BEHAVIOR.md)).
  Settings stay in `.env.local` and `.envrc.local`; `.envrc` is committed and holds no secrets.

## Repository map

```text
content/              Markdown pages, one per file; the file name is the URL slug
  decisions.md        Generated decision log (just decisions); don't edit by hand
research/             Evidence behind the cited research (sources, claims, records as JSON/JSONL); decoded into /findings
src/
  domain/             Pure schemas and functions: Page (frontmatter, slugs, reserved slugs, listing),
                      Findings (the research data contract), WhyTilbury, Prospects, ProspectScore,
                      AreaMap, Replay, Project (the room's snapshot) and ChoiceSheet (the share code)
  content/            Build-time loaders: Content (content/*.md), Findings (research/), Project (src/project/)
  project/            The room's data: snapshot.json (just project-data) and initiatives.json
  routes.ts           AppRoute: /, the /findings group, the /project room, /:slug, and the catch-all
  App.ts              Root component: route, head, layout
  pages/              One component per route: home, findings views, method, Project room, content, not found
  components/         Layout, Markdown body, the findings views, and project/ (the room's screens and theme)
  entry.server.ts     Server rendering, HTTP status (200 or 404) and the prerender list for Pages
  entry.client.ts     Hydration in the browser
scripts/
  onboard.sh          Developer setup wizard
  client-tour.sh      A guided tour of the content and decisions for clients
  serve.mjs           Production server (Node), used by just preview and the browser tests
  request-target.mjs  Makes malformed % escapes reach the real 404
  decisions_page.py   Builds content/decisions.md from the decision graph
  leak-scan.sh        Blocks private content from reaching this public repo
  fizzy_sync.py       One-way mirror from GitHub issues to the Fizzy board
  project_snapshot.py Writes src/project/snapshot.json from the decision graph and GitHub (just project-data)
  choices_to_fizzy.py Turns a client's choice sheet into Fizzy cards (just choices-dry / choices-sync)
  project-tour.sh     The guided tour of the Project room (just project-tour)
  check-pages.mjs     Checks the static build for Pages: base-path links, canonicals, 404.html, .nojekyll
test/                 Unit, property, Story/Play, tear model, oracle and research-ledger tests
bombadil/             Browser properties Bombadil checks while exploring the built site
.agents/behaviors/    Rules every agent follows (agentbehavior.dev format)
.claude/              Project skills (Effect v4, marketing), deciduous commands, hooks
.deciduous/           Decision graph: config.toml and graph.json are committed, the DB is local
.github/              CI workflows, issue and pull-request templates
docs/agents/          Issue-tracker, triage-label and domain-doc conventions
.fizzy-map.json       GitHub issue to Fizzy card numbers (no ids or URLs)
AGENTS.md             The working guide for people and agents; CLAUDE.md imports it
CONTEXT.md            Domain glossary: use its terms in issues, code and content
GUIDE.md              The client's guide to the content and the decisions
```

## Contributing

Read [AGENTS.md](AGENTS.md) first; it applies to people and agents alike.

1. Open or pick an [issue](https://github.com/cchalc/holms-mechanical/issues).
2. `just stream <type>/<slug>`, where type is `feat`, `fix`, `test`, `docs`, `chore` or `content`.
3. Make small signed commits, running `just check` before each one.
4. Push and open a pull request using the template. CI runs the same recipes.

Keep everything publishable: this repository is public.

## License

Not licensed yet. Until a license is chosen, all rights are reserved.
