---
name: parallel-streams
description: How several agents (and humans) work on this repo at once without colliding. One Worktrunk worktree and branch per stream, a clear owner for shared files like the lockfile, deciduous board labels for coordination, and same-day merges. Applies whenever more than one session or subagent is working, or when starting a stream for a subagent.
metadata:
  visibility: public
  format: https://www.agentbehavior.dev/
  sources:
    - AGENTS.md (Working workflow)
    - .config/wt.toml
    - CLAUDE.md (Parallel Agents: The Message Board)
---

# Parallel streams

**Intent:** Many streams run at once (app, tests, tracker, content), each one small enough to
merge the same day, so throughput goes up without merge pain.

## Evidence

- `wt list`: open worktrees, their branches and whether they are ahead of or behind `main`.
- `deciduous board read --unanswered <label>`: messages for your stream.
- `git -C <worktree> status`, and the stream's issue (`Refs: #N`).

## Decision

- **One stream = one branch = one worktree**, named `<type>/<slug>` (`feat/`, `fix/`, `test/`,
  `chore/`, `docs/`, `content/`). Worktrees are siblings: `holms-mechanical.<type>-<slug>`.
- **Shared files have one owner at a time.** `package.json` and `pnpm-lock.yaml` change only on
  `main` or in a stream whose purpose is the dependency change. The same goes for
  `tsconfig.json`, `vite.config.ts`, `justfile` and `.config/wt.toml`: if a stream must change
  one, it says so on the board first.
- **Content streams touch only `content/`.**
- **Coordinate on the deciduous board**, with `DECIDUOUS_AGENT_LABEL` set to the stream name.

## Execution

1. From the primary worktree: `just stream <type>/<slug>`. This runs `wt switch --create
   <type>/<slug> --no-cd`. The pre-start hooks link `.env.local` and `.leak-terms.local` and run
   `direnv allow`.
2. Subagents: create the worktree first, then pass its absolute path in the prompt. Do not use the
   Agent tool's `isolation: "worktree"`, which makes a throwaway branch outside this scheme.
3. In the worktree: small commits, `just check` before each one (commit-early-often).
4. `wt merge` when green (the pre-merge hook runs `just check`), then `wt remove`. Rebase onto
   `main` if it moved; never merge `main` into the stream.
5. Log decisions with deciduous from the primary checkout, passing `-b <branch>`.

## Recovery

- A lockfile conflict: take `main`'s `pnpm-lock.yaml`, rerun `pnpm install` in the stream, and
  commit only the lockfile change the stream actually needs.
- Two streams changing the same file: the later one rebases and resolves; if that is not trivial,
  stop and post on the board.
- A stream that cannot finish today: commit what is green, merge it behind a flag or as a
  smaller piece, and open an issue for the rest.

## Failure modes it prevents

- Two agents rewriting the lockfile in parallel.
- A second `.jj` store inside a worktree.
- Long-lived branches that drift from `main`.
- Agents waiting on each other with no channel to say so.
