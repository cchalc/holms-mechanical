# Agent guide

Holms Mechanical: an [Effect UI](https://ui.effect.website/) site that renders this project's
Markdown content and research as HTML.

This file is canonical. `CLAUDE.md` imports it and adds the deciduous decision-graph block.

Run `just` for the recipes and use them rather than the underlying tools: CI calls the same
recipes. `just check` must pass before work is reported finished.

## Layout

| Path | Holds |
| :---- | :---- |
| `content/` | Markdown pages (frontmatter + body). The site renders every file here |
| `src/` | The Effect UI app: components, domain schemas, the SSR server and client entry |
| `test/` | vitest + `effect/ui/testing` tests, and tear property/model tests (`*.tear.ts`) |
| `bombadil/` | Bombadil browser specifications (`specification.ts`) |
| `scripts/` | `serve.mjs` (production SSR host), `leak-scan.sh`, `fizzy_sync.py` |
| `docs/agents/` | Tracker, triage-label and domain-doc conventions for the agent skills |
| `.agents/behaviors/` | Project behavior specs (agentbehavior.dev format; see its README) |
| `.deciduous/` | Decision graph: `config.toml` and `graph.json` are committed, the DB is local |
| `.claude/skills/effect/` | Project-scoped Effect v4 skill (kitlangton/skills, pinned in `skills-lock.json`) |

## Stack

- TypeScript, strict, with `exactOptionalPropertyTypes` (Effect UI requires it).
- `effect` 4.x, including `effect/ui`, `effect/ui/html` and `effect/ui/kit`. Every `@effect/*`
  package is pinned to the **same** version as `effect`; they release in lockstep.
- Vite (`HtmlServerVite`, `MarkdownVite`) and `@effect/platform-node` for server rendering.
- The authoritative Effect UI docs are local, in `node_modules/effect/ai-docs/src/90_ui/*/LLMS.md`
  (and `node_modules/effect/AGENTS.md` for core Effect). Read them before writing UI code; do not
  guess APIs from older Effect or Foldkit examples.
- Node runs the app; pnpm owns `pnpm-lock.yaml`; Bun is present only because `tear test` runs
  model tests under Bun.

## Working workflow

- **Streams.** Every piece of work is a stream: one short-lived Worktrunk branch, created with
  `just stream <type>/<slug>` (`wt switch --create … --no-cd`). The primary worktree stays on
  `main`. See `.agents/behaviors/parallel-streams/BEHAVIOR.md`.
- **Commit early and often.** A commit is one green step. `just check` before each commit; merge
  with `wt merge` (the pre-merge hook runs `just check`), the same day. See
  `.agents/behaviors/commit-early-often/BEHAVIOR.md`.
- **jj** is colocated in the primary worktree only. Child worktrees use Worktrunk and git; never
  create a second `.jj` inside a worktree.
- **Commits:** `type(scope): imperative lowercase description`, header 50 characters or fewer,
  type one of feat|fix|docs|style|refactor|perf|test|chore. Issue work puts `Refs: #N` as the
  first body line. Body: `Problem:` and `Solution:` paragraphs. Signed. Never `--no-verify`.
- **Stage by name.** Never `git add -A` or `git add .`.
- **Dependencies** change only on `main` or in a stream whose purpose is the dependency change, so
  parallel streams never fight over `pnpm-lock.yaml`.
- **Decisions** go in the deciduous graph as you make them (see `CLAUDE.md`).
- **No Homebrew.** Tools go in `devenv.nix`, or come from npm, nix, or a reviewed official
  installer.
- Pushes and PRs need the owner's say-so.

## Testing ladder

Pick the cheapest layer that can catch the bug.

| Layer | Tool | Recipe |
| :---- | :---- | :---- |
| Types | `tsc --noEmit` | `just typecheck` |
| Unit / component | vitest + `@effect/vitest`, Effect UI `Story`/`Scene`/`Play` | `just test` |
| Properties (rule holds for every input) | tear `@anomaly/tear/pbt` | `just test` |
| Models (history, concurrency, state) | tear `tear test *.tear.ts` | `just test-tear` |
| Whole site in a real browser | Bombadil against the production host (`scripts/serve.mjs`), with chrome-headless-shell from `just browsers` (once per machine) | `just test-ui` |
| Do the tests catch real bugs? | TanStack Oracles (`oracle-gaps`) | `just oracles` |

Bug fixes start with a failing test at the lowest layer that reproduces the bug.

## Content

- One Markdown file per page in `content/`, with YAML frontmatter (`title`, `summary`, optional
  `date`, `tags`, `draft`). The file name is the slug.
- Content streams (`just stream content/<slug>`) touch only `content/` (and images beside it).
  Preview with `just dev`.

## Constraints

- **This repo is public.** No hosts, workspace or account IDs, emails, tokens, keys, personal paths
  or private terms in tracked files or commit messages. `just leak-scan` (part of `just check`)
  enforces it. Settings go in `.env.local` and `.envrc.local` (gitignored); `.env.example` lists
  names only. See `.agents/behaviors/public-repo-hygiene/BEHAVIOR.md`.
- `.envrc` is committed. Never add a `.env*` glob to `.gitignore`.
- Tests run with no credentials and no network.

## Agent skills

### Issue tracker

GitHub Issues on `cchalc/holms-mechanical` are canonical. A Fizzy board mirrors issues as cards for
collaborators. While the owner runs the webhook receiver, card status and sanitized comments flow
back to the issues. See `docs/agents/issue-tracker.md`.

### Triage labels

The five canonical triage roles map to same-named labels, plus the `wayfinder:*` labels.
See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `CONTEXT.md` and `docs/adr/` at the root, created lazily. See
`docs/agents/domain.md`.

Skills from the `mattpocock-skills` plugin read these files. Skills that set
`disable-model-invocation` (for example `/to-spec` and `/wayfinder`) are invoked by the user as
`/mattpocock-skills:<name>`.
