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

## Fizzy board (mirror, webhook back-sync + MCP)

A Fizzy board mirrors GitHub issues as cards for collaborators who work in Fizzy. GitHub is
canonical. `fizzy_sync.py` only creates cards and **never writes to GitHub**. The way back is the
webhook receiver (below), which carries card status and comments to the issues with every Fizzy
URL, the account id, emails and names stripped, because this repo is public.

- Ids: `FIZZY_ACCOUNT` and `FIZZY_BOARD` live in `.env.local` only, never in a tracked file, an
  issue or a commit message. `FIZZY_API_TOKEN` is the owner's personal token, entered by the owner.
- `just fizzy-check`: verifies the token, the account and the board. Read-only.
- `just fizzy-dry`, then `just fizzy-sync`: create one card per open issue that has no card yet.
  Both pass `--no-comment`. `fizzy-sync` writes to a shared board, so it runs only with the
  owner's OK (see `.agents/behaviors/human-only-gates`).
- `.fizzy-map.json` maps issue numbers to card numbers so re-runs do not duplicate cards. It is
  committed: it holds only `{"<issue>": {"card_number": N}}`, with no ids, URLs or account data.
  Never delete it to force a re-sync, and never add URLs or ids to it.
- Agents read and update cards through the hosted Fizzy MCP server (`fizzy` in `.mcp.json`), after
  the owner signs in with `/mcp`. The owner picks **Read only** or **Read and write** at sign-in.
  Card text follows the public-repo-hygiene behavior too.

### Webhook back-sync (card events → issues)

`scripts/fizzy_webhook.py` receives the board's webhook and applies card events to the mirrored
issue (found through `.fizzy-map.json`, or the card title's `#N` prefix):

| Fizzy event | GitHub change |
| :---- | :---- |
| Card moved to Done (`card_closed`) | Issue closed as completed |
| Card reopened (`card_reopened`) | Issue reopened |
| Column changed (`card_triaged`) | Label `fizzy:<column>`, other `fizzy:*` labels removed |
| Not Now, manual or inactivity (`card_postponed`, `card_auto_postponed`) | Label `fizzy:not-now` |
| Back to Maybe (`card_sent_back_to_triage`) | Label `fizzy:maybe` |
| Comment added (`comment_created`) | Issue comment "From the Fizzy board:", quoted plain text with Fizzy URLs, the account id and emails removed, and no author name |
| Card added, board changed, assigned, unassigned | Logged only. Assignee names stay off GitHub |

Running it is the owner's call (see `.agents/behaviors/human-only-gates`), because it comments on
public issues:

```bash
just fizzy-webhook-dry   # or just fizzy-webhook to write to GitHub; listens on 127.0.0.1:8787/fizzy
just fizzy-tunnel        # prints a https://<random>.trycloudflare.com URL (HTTP/2; QUIC is often blocked)
```

In Fizzy, create a webhook on the board whose URL is `<tunnel URL>/fizzy`. Fizzy cannot edit a
webhook's URL, so each new tunnel URL needs a new webhook (delete the old one). Put its signing
secret in `.env.local` as `FIZZY_WEBHOOK_SECRET`.

- The receiver checks `X-Webhook-Signature` (hex HMAC-SHA256 of the body), refuses deliveries more
  than five minutes old (`X-Webhook-Timestamp` isn't signed), and ignores other boards.
- Fizzy sends each delivery once, with a 7 s timeout and no retries. The receiver answers 202 at
  once and applies changes on a worker thread. A Fizzy webhook is switched off after 10
  consecutive failures over an hour, so stop it in Fizzy when the receiver is down for long.
- Each event id is recorded in `.fizzy-webhook.jsonl` (gitignored: ids, actions, numbers and
  outcomes only), so a duplicate delivery is never applied twice, including across restarts.
- GitHub writes go through `gh` as the active account. Pin it with `GH_TOKEN` in `.envrc.local`.

### Fizzy CLI (collaborators and agents)

The official `fizzy` CLI (basecamp/fizzy-cli) works against the same board from a shell. Install it
with its installer, which puts the binary in `~/.local/bin`, verifies a SHA256 checksum, and uses
no Homebrew. Download the script, read it, then run it:

```bash
curl -fsSL https://raw.githubusercontent.com/basecamp/fizzy-cli/master/scripts/install.sh -o "$(mktemp -d)/install.sh"
# read the file, then: bash <that file>
fizzy --version
```

Token mapping: the CLI reads `FIZZY_TOKEN`, but this repo names the owner's token `FIZZY_API_TOKEN`
in `.env.local`. Pass it under the CLI's name, and never on the command line:

```bash
set -a; source .env.local; set +a          # loads FIZZY_API_TOKEN and FIZZY_BOARD
export FIZZY_TOKEN="$FIZZY_API_TOKEN"
fizzy doctor                               # health check: token, connectivity, board access
fizzy board show "$FIZZY_BOARD"            # read the board
fizzy card list --board "$FIZZY_BOARD" --json
fizzy card list --board "$FIZZY_BOARD" --search "billing" --json
fizzy card show <card-number>              # a card is addressed by its number
fizzy comment list --card <card-number>
```

Writes to the shared board follow the human-only gate: `fizzy card create`, `card update`,
`card close` and `comment create` run only with the owner's OK for that specific action. Do not run
`fizzy setup` or `fizzy auth login TOKEN` in an agent session; those store credentials. Use the
env var above instead. Ids come from `.env.local` at run time and are never written into this file.
