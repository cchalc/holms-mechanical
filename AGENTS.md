# Agent guide

Holms Mechanical: an [Effect UI](https://ui.effect.website/) site that renders this project's
Markdown pages in `content/` as HTML. It also decodes the research records in `research/<topic>/`
into the findings views under `/findings`, and the data in `src/project/` into the client's Project
room at `/project`. `README.md` is the technical guide; `GUIDE.md` is for clients.

This file is canonical. `CLAUDE.md` imports it and adds the deciduous decision-graph block.

Start each session by reading `checkpoint.md` (where things stand and what is next); overwrite it
at the end of a session.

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
| Do the tests catch real bugs? | TanStack Oracles in `test/oracles/` (gap check) | `just oracles` |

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

GitHub Issues on `cchalc/holms-mechanical` are canonical. A Fizzy board mirrors issues one-way as
cards for collaborators, and never writes back to GitHub. See `docs/agents/issue-tracker.md`.

### Triage labels

The five canonical triage roles map to same-named labels, plus the `wayfinder:*` labels.
See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `CONTEXT.md` and `docs/adr/` at the root, created lazily. See
`docs/agents/domain.md`.

Skills from the `mattpocock-skills` plugin read these files. Skills that set
`disable-model-invocation` (for example `/to-spec` and `/wayfinder`) are invoked by the user as
`/mattpocock-skills:<name>`.

<!-- BEGIN @tanstack/oracles (template 4) -->

## Oracle tests

This repository tests its design with `@tanstack/oracles`. An oracle
captures the code's design as laws and enforces them against an independent
model. Work oracle first, production second.

**Who owns what.** The laws belong to the people who maintain this
repository: what the code promises, the authority for each promise, and its
limits. Propose a law, but do not adopt or change one without their
approval. The production code that the oracles own is yours. Whenever you
change it, do a good job, not a minimal or lazy one: the fast, small,
elegant version, as an optimizing compiler for the oracle would write it.
Anything that keeps every oracle passing is allowed, so a big refactor is
fine when it makes the code better; the oracle is the review. Keep it in
proportion to the task: improve the code the work touches, and when you see
a larger win elsewhere, offer it instead of turning the task into a long
optimization project.

**How the work goes.**

- **Probe first.** Before you propose anything, call the real code with
  small scripts and show what they print. Every law and every finding comes
  with a probe that can be rerun.
- **Propose the laws, then build only the approved ones.** Each law is a
  "For every …" sentence with where its promise is written: the docs, a
  test, or a maintainer's decision. A question nobody has decided is fine:
  state it as a limit.
- **Red first, like TDD, but the oracle goes red.** A bug becomes a law and
  a history that fail on the unchanged code. Then fix production at once,
  and show the run going green.
- **Never weaken or quarantine an oracle:** no skip, no `test.fails`, no
  loosened expectation, no switch that turns a check off.
- **Build the strongest model the laws need.** Compare every observable
  result they speak about. The model states the rule a user relies on,
  never the code's algorithm, even when the docs describe that algorithm.
  Give each law a calibration: a wrong answer the check must reject.
- **Run the oracles only through the gap check, never Vitest alone.** It
  prints each test file's result first, then each gap as it is judged, and
  ends with one `oracle-gaps: done` line. A run
  can take minutes: start it in the background with output to a log at a
  path of its own (never a fixed path under `/tmp`), and read the new lines
  every few seconds, acting on a failure first. Stop a
  run only by the process ID you recorded, never by name.
- **Green is not done.** A gap is a change to the owned code that no law
  notices. There are no equivalent mutants: never call one equivalent.
  Widen the histories or the check until the oracle sees it, and keep going
  until a bug or a design question turns up.
- **Report classes of bugs:** the rule broken, and the measured share of
  generated inputs that break it. Never call one minor.

**Skills.**

- To explore an area of the code (or the whole repository), find where an
  oracle would help, or propose a new one, read
  `node_modules/@tanstack/oracles/skills/oracles-explore/SKILL.md` in full
  and follow it.
- Before you create or change an oracle, or change production code that an
  oracle owns, read `node_modules/@tanstack/oracles/skills/oracles-design/SKILL.md`
  in full and follow it.
- Before you review oracle work, read
  `node_modules/@tanstack/oracles/skills/oracles-review/SKILL.md` in full.
- Before you act on review findings, read
  `node_modules/@tanstack/oracles/skills/oracles-evaluate-review/SKILL.md` in
  full.
- Lint each oracle file and each changed production file after you edit it.
  Fix every report. Do not disable a rule.
- Typecheck each oracle file after you edit it (Vitest strips types without
  checking them).
- Oracle files: `test/oracles/*.oracle.test.ts`. Gap check: `just oracles` (every owned
  file), or `just oracles <file>…` to narrow it. Lint: `just lint-oracles` (part of `just check`).

<!-- END @tanstack/oracles -->
