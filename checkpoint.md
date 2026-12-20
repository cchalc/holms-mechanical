# Checkpoint

A hand-off for the next session. Overwrite it at the end of each session. The
[README](README.md) has the reading list and the repository map, [AGENTS.md](AGENTS.md) the
rules, and the decision graph (`deciduous serve`) the reasoning.

**Last updated:** 2026-12-20, at the end of the plumbing session.

## State

- **Plumbing: done and on `main`.**
  - devenv and direnv, jj in the primary checkout, Worktrunk streams.
  - AGENTS.md and six behaviors, the deciduous graph, the justfile gate, the leak scan.
  - CI with three jobs: `check`, `ui` (Bombadil) and `whitespace`.
  - GitHub labels, issue and PR templates, and the Fizzy mirror (one-way, never comments).
- **Site: working.**
  - Effect UI 4.2.1 renders on the server and hydrates in the browser.
  - Every `content/*.md` is a page with one canonical URL (`/<slug>`). Unknown paths get the
    not-found page with status 404.
  - Production is served by `scripts/serve.mjs`.
- **Testing: in place.**
  - Types, vitest with Effect UI Story and Play tests, tear property tests and a tear model test.
  - Bombadil over the built site, and three TanStack Oracles (routes, listing, frontmatter).
  - `just check` takes about 10s. `just oracles` runs the full gap check (about 2 min, 31 known
    gaps; see below). `just test-ui` takes about 1 min.
- **Research: ongoing in other sessions.**
  - 20+ pages in `content/`, plus raw evidence in `research/` (JSONL).
  - Open PRs at the time of writing: #47 (fleet universe), #48 (why Tilbury) and #49 (fleet
    competitors).

## Next: a richer UI for the results

The owner's next session builds more of a user interface in Effect UI, to present the research
and results.

Coordinate first. Another session (`holms-customer-acquisition-spike`) started an overnight run
on 2026-12-20 that adds:

- a `/findings` route group in `src/`: routes, components, a Findings domain module, and theme CSS
  scoped to `/findings`;
- a prerender script, a `just prerender` recipe, and GitHub Pages
  (`.github/workflows/pages.yml`), with base-path-aware links and a `404.html`;
- amended routes laws, which the owner approved: `/findings` pages return 200 with a canonical
  link, `findings` is a reserved slug, and the nav gains a `/findings` link.

Before you start, run `wt list` and `gh pr list`, and read that work. Build on it rather than
beside it.

How to work on the UI:

1. `just stream feat/<slug>`, one stream per screen or feature. Commit early, push, open a PR.
2. Read the Effect UI docs that ship in the package before you write code:
   `node_modules/effect/ai-docs/src/90_ui/*/LLMS.md`.
   - `01_basics`: component shape.
   - `02_composition`: structure and Layers.
   - `04_data`: queries.
   - `05_state`.
   - `08_routing`: typed routes and the head.
   - `09_server`: SSR, hydration, Markdown with islands.
   - `10_testing`: Story, Scene and Play.
   - `11_kit`: unstyled accessible components such as Dialog, Select and Field.

   Also read the project `effect` skill in `.claude/skills/effect/`.
3. **Oracles own** `src/routes.ts`, `src/App.ts`, `src/entry.server.ts`, `src/pages/*`,
   `src/domain/Page.ts` and `scripts/request-target.mjs`.
   - Before you change any of them, read `.claude/skills/oracles-design`.
   - Propose law changes and get the owner's OK. Never weaken a law.
   - Run `just oracles` before merging.
4. Data worth showing:
   - Page frontmatter: tags, dates, drafts.
   - The use-case pages, ranked in [automation-roadmap](content/automation-roadmap.md).
   - The claims, sources and numbers in `research/industry-operations/*.jsonl`.
   - Vocabulary from [CONTEXT.md](CONTEXT.md).
5. Markdown islands (`MarkdownVite`) let a page embed a component. Today the vocabulary is
   closed (`islands: {}` in `vite.config.ts`), so adding an island is a deliberate change.

## Conventions that matter

- **Commit, push, PR, always.** Small signed commits, with `just check` before each one.
  Headers are 50 characters or fewer; avoid a first word ending in -ed or -ing. The body has a
  Problem and a Solution paragraph.
- **The decision graph is shared.** Log decisions with `deciduous add` from the primary checkout.
  Streams never commit `.deciduous/graph.json`. Other sessions leave uncommitted nodes there, so
  don't stash or reset it. Commit it from a branch, as this checkpoint does.
- **This repo is public.** The leak scan blocks private terms; see `.leak-terms.local`, which is
  gitignored. Databricks may be named in pages, but not in stored deciduous prompts.
- **Merging streams:**
  - Locally, use `wt merge --no-squash --stage none`, because the default squashes.
  - The `!` prompt can't answer `wt config approvals add`. Use `--yes` after reading the list,
    or a terminal.
  - Before any push, check `git log origin/main..HEAD`: other sessions commit to the same `main`.
  - The repository uses SHA-256 object IDs, so the pre-push hook prints a harmless "bad object
    0000…" for a new branch.

## Open items

- [ ] Review the draft `side-project` skill: PR #13 in the owner's skills repo, stacked on #12 and #11.
- [ ] Fizzy: `/mcp` sign-in, `FIZZY_API_TOKEN` in `.env.local`, then `just fizzy-check`. The
      overnight session may have run `fizzy-sync` already.
- [ ] Send `oracles-feedback.md` (repo root, git-excluded) to the Oracles maintainers, GitHub
      KyleAMathews. It includes two suspected tool bugs: the instrumenter breaks
      `import.meta.glob`, and one false gap in the frontmatter spot.
- [ ] The 31 open gaps:
  - About 24 are client-side; they belong to Story/Play tests and Bombadil.
  - 4 are the not-found wording, which the owner kept minimal.
  - 1 is the empty-listing branch.
  - 1 is a suspected tool bug.
  - The count moves a little with machine load.
- [ ] The Vite dev server still gives a bare 404 for malformed `%` escapes (production is fixed).
- [ ] Analytics (Python, uv, a separate repo) is deferred. The pattern is in the side-project
      skill's `analytics-companion.md`.
- [ ] Smithers sandbox in `~/Projects/Public/smithers-sandbox`: the flow plans, but a run needs an
      Anthropic credential, and `smthrs flow start` is the owner's call.
- [ ] Choose a license. The README says it is not licensed yet.
