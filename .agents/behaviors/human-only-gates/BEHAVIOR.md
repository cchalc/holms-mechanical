---
name: human-only-gates
description: Some steps are the owner's alone. Agents may prepare, explain and remind, but never perform, forge or bypass them. Applies to hook approvals, logins and tokens, pushes and PRs, writes to shared boards, label or repo settings, and any change outside this repo.
metadata:
  visibility: public
  format: https://www.agentbehavior.dev/
  sources:
    - AGENTS.md (Working workflow)
    - .config/wt.toml
---

# Human-only gates

**Intent:** The owner keeps control of anything that is outward-facing, hard to undo, or proves
identity. An agent that "helpfully" approves its own hooks or pushes its own branch removes the
only check that exists.

## Evidence

The gates in this repo:
- `wt config approvals add`: approving the project hooks in `.config/wt.toml` (again after each
  change to that file).
- Logins and secrets: `/mcp` sign-in to Fizzy, `FIZZY_API_TOKEN` in `.env.local`, any
  `gh auth` scope change, a Codex or other provider login.
- Outward writes: `git push` / `jj git push`, opening or merging a PR, `gh label create`,
  `just fizzy-sync` (writes cards to a shared board), comments on issues, starting
  `just fizzy-webhook` or `just fizzy-tunnel` (while they run, card events close, reopen, label and
  comment on public issues).
- Anything outside this repo: global agent config, other repos, `nix profile` changes.

## Decision

- An agent may list a gate, explain what it does, and write the exact command for the owner.
- An agent does not run it unless the owner said yes to that specific action in this session.
  Approval of a plan that names the action counts; approval of one push does not cover the next.
- Never pass `--yes`, `--no-verify`, or an equivalent to skip a prompt that guards a gate.

## Execution

1. Stop at the gate. Say what is waiting and why, in one or two lines.
2. Give the command the owner can run, for example as `! wt config approvals add`.
3. Continue with work that does not depend on the gate.

## Recovery

- If a gate was crossed by mistake, say so immediately with what happened. Undoing it (deleting a
  pushed branch, closing a PR, revoking a token) is the owner's call.

## Failure modes it prevents

- An agent approving the hooks it is about to run.
- A surprise push, PR, label set or board full of cards.
- A token pasted into a transcript or a tracked file.
