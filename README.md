# Holm's Mechanical: research and automation notebook

[![check](https://github.com/cchalc/holms-mechanical/actions/workflows/check.yml/badge.svg)](https://github.com/cchalc/holms-mechanical/actions/workflows/check.yml)

Research, plans and automation prototypes for an independent auto repair shop, published as an Effect UI site.

The subject is Holm's Mechanical, an independent auto repair and tire shop (NAPA AUTOPRO) in Delta,
BC. This repository holds three things that grow together:

1. **The research**: the shop's market, customers and competitors, a 30-day marketing kickstart,
   and a ranked roadmap of what to automate first. It's written as plain Markdown in
   [`content/`](content/).
2. **The site** that publishes the research: a small server-rendered
   [Effect UI](https://ui.effect.website/) app in [`src/`](src/). Every Markdown file becomes a
   page.
3. **The machinery** that lets one owner and many AI agents work on it at once: parallel worktree
   streams, a decision graph, a public-repo leak scan, and a testing ladder from types up to
   browser exploration and oracles.

The analytics and automation prototypes (document parsing, fleet compliance, shop data) are planned
in the research. They'll be built in a separate Python repository.

## Table of contents

- [Start here: the reading list](#start-here-the-reading-list)
- [What's happening now](#whats-happening-now)
- [Repository map](#repository-map)
- [Install](#install)
- [Usage](#usage)
- [How the work happens](#how-the-work-happens)
- [Testing](#testing)
- [Contributing](#contributing)
- [License](#license)

## Start here: the reading list

Every page below is a Markdown file in [`content/`](content/). `just dev` serves them all as a
site. Read [the research summary](content/research-summary.md) first; it links to the rest.

| Theme | Page | What it answers |
| :---- | :---- | :---- |
| **Start** | [Research summary](content/research-summary.md) | What the research found, with opportunities ranked and open questions |
| | [Questions for the owner](content/questions-for-the-owner.md) | The seven answers that decide which automation goes first |
| | [Business baseline](content/holms-baseline.md) | What the shop offers and says about itself today |
| | [Brand profile](content/brand-profile.md) | Identity, values, tone, contact details and services on one page |
| **Market and customers** | [Industry operations](content/industry-operations.md) | How independent repair and tire shops run in Canada and the Lower Mainland (cited) |
| | [Competitive landscape](content/competitive-landscape.md) | Who competes for Delta, Ladner, Tsawwassen and Tilbury drivers |
| | [Voice of the customer](content/user-research-synthesis.md) | Themes, jobs to be done and four personas |
| | [Customer journeys](content/customer-journey.md) | Seven service flows end to end, from tire changeover to fleet accounts |
| **Marketing** | [Marketing kickstart](content/marketing-plan.md) | 30 days, one outcome, one number, five free tools, nothing paid |
| | [Brand brief](content/brand-brief.md) | Positioning, one message per customer group, and the words to use |
| | [Marketing tools](content/marketing-tools.md) | Each AI tool's single job, its free limits and Canadian availability |
| | [Content calendar](content/content-calendar.md) | The January 2027 posting rhythm |
| | [First-week drafts](content/first-week-drafts.md) | Ready-to-approve posts, Reel script, bio and review ask |
| | [Blog and local SEO audit](content/blog-content-audit.md) | Which searches the site can win, and the gaps to fix first |
| | [Social media audit](content/social-media-audit.md) | Every profile scored against local competitors |
| **Automation** | [Automation roadmap](content/automation-roadmap.md) | Use cases ranked by money back per dollar spent and data readiness |
| | [Data model](content/data-model.md) | The repair order at the centre, with fleets and supplier documents around it |
| | [Fleet use cases](content/use-cases-fleet.md) | CVSE compliance, due-soon service and a fleet portal |
| | [Shop operations use cases](content/use-cases-shop-ops.md) | Declined work, the tire-season rush and stored tire sets |
| | [Document use cases](content/use-cases-documents.md) | Supplier invoices, fleet contracts and warranties as data |

The domain vocabulary (repair order, declined work, due-soon, margin leakage and so on) is in
[`CONTEXT.md`](CONTEXT.md). Use those terms in issues, code and content.

## What's happening now

- **Research:** the market picture, the marketing kickstart (first posts planned for January 2027)
  and the automation roadmap are drafted. The roadmap is waiting on the
  [questions for the owner](content/questions-for-the-owner.md), above all which shop management
  system holds the repair orders. A "keep moving" campaign is being written in its own stream.
- **Site:** pages are rendered on the server, then hydrated in the browser. Each has one canonical
  URL (`/<slug>`), and unknown paths get a real 404 page.
- **Quality:** three [TanStack Oracles](https://github.com/TanStack/oracles) now guard how URLs map
  to pages, how the home page orders its list, and how frontmatter becomes a page. Between them
  they found and fixed eight classes of bug (see [Testing](#testing)).
- **Next:** the oracle setup (lint preset and agent instructions), then the analytics repository
  for the automation prototypes.

Open work is tracked in [GitHub Issues](https://github.com/cchalc/holms-mechanical/issues), and
the reasoning behind each choice is in the [decision graph](#decisions).

## Repository map

```text
content/              Markdown pages, one per file. The file name is the URL slug
research/             Raw evidence behind the cited research (sources, claims, numbers as JSONL)
src/
  domain/Page.ts      Frontmatter schema, slugs, tags, drafts, listing order (pure functions)
  content/Content.ts  Loads every content/*.md at build time
  routes.ts           The URLs the site answers: /, /:slug, and the catch-all
  App.ts              Root component: route, head, layout
  pages/              Home, content page and not-found page
  components/         Layout and Markdown body
  entry.server.ts     Server rendering and HTTP status (200 or 404)
  entry.client.ts     Hydration in the browser
scripts/
  serve.mjs           Production server (Node), used by `just preview` and the browser tests
  leak-scan.sh        Blocks private content from reaching this public repo
  fizzy_sync.py       One-way mirror from GitHub issues to the Fizzy board
test/
  domain/ content/    Unit and property tests (vitest, tear)
  ui/                 Effect UI Story and Play tests, and the tear model test (App.tear.ts)
  oracles/            TanStack Oracles: routes, listing, frontmatter
bombadil/             Browser properties that Bombadil checks while exploring the built site
.agents/behaviors/    Rules every agent follows (agentbehavior.dev format)
.deciduous/           Decision graph (config.toml and graph.json are committed)
docs/agents/          Issue-tracker, triage-label and domain-doc conventions
AGENTS.md             The working guide for humans and agents. CLAUDE.md imports it
CONTEXT.md            Domain glossary
```

## Install

You need [devenv](https://devenv.sh/) and [direnv](https://direnv.net/). They provide Node 22,
pnpm, Bun (for tear), just, jq and Python. Nothing is installed with Homebrew.

```sh
git clone https://github.com/cchalc/holms-mechanical.git
cd holms-mechanical
direnv allow        # builds the devenv shell the first time
just setup          # pnpm install --frozen-lockfile
just browsers       # once per machine: headless Chrome for the browser tests
```

Settings live in `.env.local`, which is gitignored. [`.env.example`](.env.example) lists the
variable names; values never go in the repository.

## Usage

```sh
just              # list every recipe
just dev          # dev server with hot reload at http://localhost:5173
just preview      # production build, served by scripts/serve.mjs
just check        # the gate: types, tests, tear model test, leak scan, lockfile hosts
just test-ui      # Bombadil explores the built site in headless Chrome (about a minute)
just stream content/<slug>   # start a new work stream in its own worktree
```

To add a page, write `content/<slug>.md` with this frontmatter, then run `just dev`:

```markdown
---
title: "A clear title"
summary: "One sentence: what this page answers."
date: 2026-12-20
tags: [research, fleet]
draft: false
---
```

Dates must be real calendar days. Titles and summaries can't be blank. Tags may be a
comma-separated list or one bracketed list. A draft has no URL and isn't listed.

## How the work happens

Work runs as many short **streams** at once. Each stream is one Worktrunk worktree on its own
branch, often driven by its own AI agent. Every stream commits early and often, and every change
lands through a pull request.

```mermaid
flowchart LR
  I[Issue or idea] --> S["just stream type/slug<br/>(own worktree + branch)"]
  S --> C["small signed commits<br/>just check before each"]
  C --> P[push + pull request]
  P --> CI["CI: check, ui (Bombadil), whitespace"]
  CI --> M[merge to main]
  M --> D[decision graph updated]
```

- **Version control:** jj is colocated in the primary checkout only. Worktrunk (`wt`) creates the
  git worktrees for streams. Shared files (`package.json`, `pnpm-lock.yaml`, configs) have one
  owner at a time, so parallel streams don't collide. See
  [`parallel-streams`](.agents/behaviors/parallel-streams/BEHAVIOR.md).
- **Rules for agents:** the [behaviors](.agents/behaviors/README.md) cover small green commits,
  parallel streams, recording decisions, steps only the owner takes, public-repo hygiene, and
  package management.
- **Public by default:** `just leak-scan` runs in every `just check`. It blocks credentials,
  personal paths, email addresses, `.env.local` values and a private term list.
- **Environment:** `devenv.nix` pins the tools, and `.envrc` loads them, sharing the primary
  checkout's `.env.local` with every worktree.

### Decisions

Choices are recorded as they're made in a [deciduous](https://deciduous.dev/) decision graph:
goals, the options weighed, what was decided and how it turned out. The graph is committed at
`.deciduous/graph.json`. Browse it locally with `deciduous serve`. Decisions that outlive a session
become ADRs in `docs/adr/`.

### Tracking

[GitHub Issues](https://github.com/cchalc/holms-mechanical/issues) are where work is tracked, with
the triage labels in [`docs/agents/triage-labels.md`](docs/agents/triage-labels.md). A Fizzy board
mirrors open issues one-way for collaborators. The mirror never writes back to GitHub. See
[`docs/agents/issue-tracker.md`](docs/agents/issue-tracker.md).

## Testing

Each layer catches bugs the cheaper layers can't. Every new test is first shown to fail on a
planted bug.

| Layer | Tool | Where | Recipe |
| :---- | :---- | :---- | :---- |
| Types | TypeScript (strict, `exactOptionalPropertyTypes`) | everything | `just typecheck` |
| Units and components | vitest, `@effect/vitest`, Effect UI Story and Play | `test/` | `just test` |
| Properties | [tear](https://github.com/anomalyco/tear) property tests | `test/domain/` | `just test` |
| Models | tear model test of app navigation | `test/ui/App.tear.ts` | `just test-tear` |
| Whole site in a browser | [Bombadil](https://antithesishq.github.io/bombadil/) | `bombadil/` | `just test-ui` |
| Do the tests catch real bugs? | [TanStack Oracles](https://github.com/TanStack/oracles) and its gap check | `test/oracles/` | `just oracles <files>` |

What the oracles found on their first run, all now fixed:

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

## Contributing

Read [AGENTS.md](AGENTS.md) first; it applies to people and agents alike. In short:

1. Open or pick an [issue](https://github.com/cchalc/holms-mechanical/issues).
2. `just stream <type>/<slug>`, where type is `feat`, `fix`, `test`, `docs`, `chore` or `content`.
3. Make small commits with `type(scope): imperative description` (50 characters or fewer),
   signed, with a Problem and Solution body. Run `just check` before each one.
4. Push and open a pull request. CI runs the same recipes.

Content-only changes touch only `content/`. Keep everything publishable: this repository is
public.

## License

Not licensed yet. Until a license is chosen, all rights are reserved.
