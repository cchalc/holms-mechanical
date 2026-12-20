# Issue tracker: GitHub

Issues and specs for this repo live as GitHub issues on `cchalc/holms-mechanical`. Use the `gh`
CLI for all operations. Infer the repo from `git remote -v`.

If several GitHub accounts are logged in, run `gh` as the repo's owner:
`GH_TOKEN=$(gh auth token --user cchalc) gh ...`. Pin it for the repo by exporting that
in `.envrc.local`.

## Conventions

- **Create an issue**: `gh issue create --title "..." --body "..."`. Use a heredoc for multi-line bodies.
- **Read an issue**: `gh issue view <number> --comments`.
- **List issues**: `gh issue list --state open --json number,title,body,labels,comments`, with `--label` and `--state` filters.
- **Comment on an issue**: `gh issue comment <number> --body "..."`
- **Apply / remove labels**: `gh issue edit <number> --add-label "..."` / `--remove-label "..."`
- **Close**: `gh issue close <number> --comment "..."`

## Pull requests as a triage surface

**PRs as a request surface: no.** _(Set to `yes` if external PRs should run through triage like issues.)_

GitHub shares one number space across issues and PRs, so a bare `#42` may be either: resolve with
`gh pr view 42` and fall back to `gh issue view 42`.

## When a skill says "publish to the issue tracker"

Create a GitHub issue.

## When a skill says "fetch the relevant ticket"

Run `gh issue view <number> --comments`.

## Wayfinding operations

Used by `/wayfinder`. The **map** is a single issue with **child** issues as tickets.

- **Map**: a single issue labelled `wayfinder:map`, holding the Notes / Decisions-so-far / Fog body. `gh issue create --label wayfinder:map`.
- **Child ticket**: an issue linked to the map as a GitHub sub-issue (`gh api` on the sub-issues endpoint). Where sub-issues aren't enabled, add the child to a task list in the map body and put `Part of #<map>` at the top of the child body. Labels: `wayfinder:<type>` (`research`, `prototype`, `grilling`, `task`). Once claimed, the ticket is assigned to the driving dev.
- **Blocking**: GitHub's native issue dependencies. Add an edge with `gh api --method POST repos/{owner}/{repo}/issues/<child>/dependencies/blocked_by -F issue_id=<blocker-db-id>`, where `<blocker-db-id>` is the blocker's numeric database id (`gh api repos/{owner}/{repo}/issues/<n> --jq .id`, not the `#number` or `node_id`). Where dependencies aren't available, fall back to a `Blocked by: #<n>` line at the top of the child body. A ticket is unblocked when every blocker is closed.
- **Frontier query**: the map's open children, minus any with an open blocker or an assignee; first in map order wins.
- **Claim**: `gh issue edit <n> --add-assignee @me`, the session's first write.
- **Resolve**: `gh issue comment <n> --body "<answer>"`, then `gh issue close <n>`, then append a context pointer (gist + link) to the map's Decisions-so-far.

## Fizzy board (one-way mirror + MCP)

A Fizzy board mirrors GitHub issues as cards for collaborators who work in Fizzy. GitHub is
canonical: closing or editing a card does not change the issue, and the mirror **never writes back
to GitHub** (no comments, no labels), because card URLs carry the Fizzy account id and this repo is
public.

- Ids: `FIZZY_ACCOUNT` and `FIZZY_BOARD` live in `.env.local` only, never in a tracked file, an
  issue or a commit message. `FIZZY_API_TOKEN` is the owner's personal token, entered by the owner.
- `just fizzy-check`: verifies the token, the account and the board. Read-only.
- `just fizzy-dry`, then `just fizzy-sync`: create one card per open issue that has no card yet.
  Both pass `--no-comment`. `fizzy-sync` writes to a shared board, so it runs only with the
  owner's OK (see `.agents/behaviors/human-only-gates`).
- `.fizzy-map.json` maps issue numbers to card numbers so re-runs do not duplicate cards. Never
  delete it to force a re-sync.
- Agents read and update cards through the hosted Fizzy MCP server (`fizzy` in `.mcp.json`), after
  the owner signs in with `/mcp`. Card text follows the public-repo-hygiene behavior too.
