# Changelog

All notable changes to this project are documented here. The format is based on
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Added

- Two front doors: `README.md` is now the technical guide (guided and manual setup, every recipe,
  the render path from `content/` to a hydrated page, the frontmatter contract, the testing ladder
  and CI, how work flows), and `GUIDE.md` is the client's guide to the content, the issue maps and
  how decisions are made. The site home page (`content/index.md`) is the client landing page.
- Generated decisions page: `scripts/decisions_page.py` writes `content/decisions.md` from
  `.deciduous/graph.json` (`just decisions`, `just decisions-dry`), with titles, statuses and
  reasons only. Offline tests run in `just test-scripts`.
- Onboarding wizards: `scripts/onboard.sh` sets up a developer machine end to end, and
  `scripts/client-tour.sh` walks a client through the guide, decisions and issue maps.
- Oracle setup: `just oracles` runs the gap check over every owned file, `just lint-oracles` (in
  `just check`) lints oracle files with `@tanstack/eslint-plugin-oracles`, the oracle agent
  instructions in AGENTS.md, and skill pointers in `.claude/skills/`.
- Project plumbing: devenv + direnv, jj (primary worktree) + Worktrunk streams, AGENTS.md and
  behavior specs, deciduous decision graph, justfile gate (`just check`), leak scan.
- Toolchain: TypeScript, Effect 4 (`effect/ui`), Vite, vitest + `@effect/vitest`, tear, Bombadil,
  TanStack Oracles.
- Fizzy board mirror: `scripts/fizzy_sync.py` creates one card per open GitHub issue, one way, with
  `--no-comment` so nothing is written back to GitHub. Offline tests run in `just check`.
  `.fizzy-map.json` is committed so collaborators do not get duplicate cards.
- Hosted Fizzy MCP server in `.mcp.json`, and the `fizzy` CLI documented for collaborators in
  `docs/agents/issue-tracker.md`.
- tear property tests for the page rules (slug, frontmatter, tags, listing order) in
  `test/domain/Page.property.test.ts`, run by `just test`.
- tear model test for the root App's navigation in `test/ui/App.tear.ts`, run by `just test-tear`.
- Bombadil specification `bombadil/specification.ts`: every page has a title and exactly one h1, the
  nav is present, and no link lands on the not-found page, plus the default error properties.
  `just test-ui` runs it against the production host with chrome-headless-shell (`just browsers`),
  and a `ui` job in `.github/workflows/check.yml` runs it on pushes to main and on pull requests.
- Inline SVG icon in the App head, so browsers do not request a `/favicon.ico` that answers 404.
