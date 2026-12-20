# Changelog

All notable changes to this project are documented here. The format is based on
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Added

- Project plumbing: devenv + direnv, jj (primary worktree) + Worktrunk streams, AGENTS.md and
  behavior specs, deciduous decision graph, justfile gate (`just check`), leak scan.
- Toolchain: TypeScript, Effect 4 (`effect/ui`), Vite, vitest + `@effect/vitest`, tear, Bombadil,
  TanStack Oracles.
- Fizzy board mirror: `scripts/fizzy_sync.py` creates one card per open GitHub issue, one way, with
  `--no-comment` so nothing is written back to GitHub. Offline tests run in `just check`.
  `.fizzy-map.json` is committed so collaborators do not get duplicate cards.
- Hosted Fizzy MCP server in `.mcp.json`, and the `fizzy` CLI documented for collaborators in
  `docs/agents/issue-tracker.md`.
