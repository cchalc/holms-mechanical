# Checkpoint

A hand-off for the next session. Overwrite it at the end of each session. The
[README](README.md) has the reading list and the repository map, [AGENTS.md](AGENTS.md) the
rules, and the decision graph (`deciduous serve`) the reasoning.

**Last updated:** 2026-12-22, after a review of the project and a housekeeping pass.

## State

- **Plumbing: done and on `main`.**
  - devenv and direnv, jj in the primary checkout, Worktrunk streams.
  - AGENTS.md and six behaviors, the deciduous graph, the justfile gate, the leak scan.
  - CI: `check`, `ui` (Bombadil) and `whitespace`. `pages.yml` deploys every push to `main` to
    GitHub Pages at `https://cchalc.github.io/holms-mechanical/` (`BASE_PATH=/holms-mechanical/`).
    The last 8 runs of `check` and `pages` on `main` (up to #98) are green.
- **The Effect UI site: live on GitHub Pages.**
  - Every `content/*.md` is a page at `/<slug>`.
  - `/findings`: the overview, Why Tilbury, the ranked prospects with the area map and a drawer for
    each prospect, and the method replay. Map #40 and specs #22 to #25 stay open until the owner
    walks through it.
  - `/project`, the **Project room**: overview, timeline, workstreams, decisions and choose. Map
    #57. The data is `src/project/snapshot.json` (`just project-data`, run by hand) and
    `src/project/initiatives.json`. The choices go to Fizzy through `just choices-dry`, then
    (owner only) `just choices-sync`.
  - The site theme (#98) brands every page.
- **Not started: the shop's own software.** The Tier 1 prototypes in roadmap #1 have no code yet:
  the synthetic shop dataset (#4), then the CVSE board (#5), the due-soon board (#6), the
  declined-work pipeline (#7) and the invoice margin check (#8).
- **Testing:** types; vitest with Story, Scene and Play; tear properties and models; Bombadil;
  TanStack Oracles (frontmatter, listing, routes, project).

## Oracle gaps (2026-12-22)

`just oracles` over the 14 files in `oracle_sources` judged 586 mutants: it killed 530 and left
**56 gaps**. Every baseline test passed. Every gap is in a known class:

- **49 client-side.** The oracles read server HTML, so they never run messages, `update`, `init`
  or subscriptions. These are in `src/App.ts` (4), `src/pages/FindingsProspectsPage.ts` (32) and
  `src/pages/WhyTilburyPage.ts` (13). They wait on the owner's decision in #81.
- **5 in the `RoomData` props guard** in `src/pages/ProjectPage.ts`, which no law reaches. Whether
  the room law should grow is a question on #57.
- **2 from before the findings work** (#80): the "No pages yet." text in `HomePage` and an
  extra-work `&&`/`||` swap in `isCalendarDate`.

The not-found wording and the suspected tool-bug gaps from 2026-12-20 no longer appear. The count
rose from 31 because the two findings pages joined `oracle_sources`, not because the code
regressed.

## Next

1. **Start Tier 1 with #4**, the synthetic shop dataset:
   - Effect Schemas for the data model;
   - a seeded generator with no network;
   - tear properties for referential integrity.

   Then build the first board (#5 CVSE is the likeliest) as its own route group.
2. **The owner's open items:**
   - #60, the reaction to the mock and the live room;
   - #63, what clients see of the agent process;
   - #64, what choices mean on the board;
   - #81, whether to add a client-side law;
   - #80, the two pre-existing gaps.
3. **PR #56** (README, GUIDE and AGENTS for `/findings` and `/project`):
   - It was refreshed and reviewed on 2026-12-22, and `just check` passes.
   - Its new title and description are ready, but the managed gh account can't edit the PR. The
     owner applies them, then merges.
4. **`research/fleet-sources`:** the source survey behind decision #42, merged with `main`. It
   needs a PR (`Refs: #42`) from the owner's gh account.
5. **Remote branches:** 34 merged branches remain on `origin`. Deleting them is the owner's call.
6. After the first real client sheet, run `just choices-dry`, then (owner only) `just choices-sync`.
7. Rerun `just project-data` when the decision graph has moved, and commit the snapshot from a
   branch.

## Conventions that matter

- **Commit, push, PR, always.** Small signed commits, with `just check` before each one.
  Headers are 50 characters or fewer; avoid a first word ending in -ed or -ing. The body has a
  Problem and a Solution paragraph.
- **The gh account.** The active gh account may be the managed one. It can push, but it can't
  create, edit or merge PRs. Check `gh auth status`, and ask the owner rather than switching it.
- **The decision graph is shared.** Log decisions with `deciduous add` from the primary checkout.
  Streams never commit `.deciduous/graph.json`. Other sessions leave uncommitted nodes there, so
  don't stash or reset it. Commit it from a branch.
- **Generated pages.** `content/decisions.md` is written by `just decisions`. Don't carry a copy
  in a docs branch, because a stale copy can hold transcript-derived nodes.
- **This repo is public.** The leak scan blocks private terms; see `.leak-terms.local`, which is
  gitignored. Databricks may be named in pages, but not in stored deciduous prompts.
- **Merging streams:**
  - Locally, use `wt merge --no-squash --stage none`, because the default squashes.
  - Before any push, check `git log origin/main..HEAD`: other sessions commit to the same `main`.
  - The repository uses SHA-256 object IDs, so the pre-push hook prints a harmless "bad object
    0000…" for a new branch.
- **The oracle run takes about 25 minutes.** Start it in the background with a log of its own,
  and don't run `just check` alongside it: the load moves the count.

## Open items

- [ ] Oracle gaps: 56, sorted above. Every one waits on an owner decision (#80, #81, #57).
- [ ] Send `oracles-feedback.md` (repo root, git-excluded) to the Oracles maintainers, GitHub
      KyleAMathews. It reports that the instrumenter breaks `import.meta.glob`.
- [ ] The Vite dev server still gives a bare 404 for malformed `%` escapes (production is fixed).
- [ ] Review the draft `side-project` skill: PR #13 in the owner's skills repo, stacked on #12 and #11.
- [ ] Analytics (Python, uv, a separate repo) is deferred.
- [ ] Choose a license. The README says it is not licensed yet.
- [x] Housekeeping, 2026-12-22:
  - the primary checkout is at `origin/main`;
  - 30 merged worktrees are removed;
  - the two local branches with the withheld address (from closed PRs #90 and #94) are deleted.
