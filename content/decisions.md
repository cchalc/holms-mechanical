---
title: "Decisions: what we chose and why"
summary: "Every piece of work on this project, the options we weighed, what we chose or turned down and why, and what happened. Generated from the project's decision graph."
date: 2026-12-20
tags: decisions, roadmap, how-we-work
draft: false
---

# Decisions: what we chose and why

We record decisions as we make them: the **goal**, the **options** we weighed, the
**decision** (✓ chosen, ✗ turned down, with the reason), what we **did**, and what
**happened**. This page is generated from that record, so it is complete and current as
of the date above. Newest goals come first. Linked commits show the exact change.

8 goals, 23 decisions.

## Front doors: technical README + client GUIDE, generated decisions page, onboarding wizards

*Status: done.*

**Decisions**

- **GUIDE.md + site home; generated decisions page; dev wizard + client tour; teach left to the owner** (done)
  - ✓ Client guide: root GUIDE.md (GitHub links) + rewritten site home *Why:* Readable on GitHub before deploy (#31)
  - ✗ Client guide: site page only *Why:* Links break on GitHub until deployed
  - ✓ Decisions: generated page from graph.json *Why:* Stays current as decisions are added
  - ✗ Decisions: hand-written summary *Why:* Goes stale
  - ✓ Onboarding: wizard scripts for devs and a client tour *Why:* Owner chose wizards for devs and client
  - ✗ Onboarding: teach lesson workspace (user-invoked only) *Why:* disable-model-invocation; owner can run it later

**What we did**

- Generate content/decisions.md from the decision graph (script, tests, just decisions) (done) ([fb8d53c](https://github.com/cchalc/holms-mechanical/commit/fb8d53c))
- Rewrite README as the technical guide: setup, recipes, architecture, page contract, testing, workflow (done) ([9378f4c](https://github.com/cchalc/holms-mechanical/commit/9378f4c))
- Add GUIDE.md for the client and rewrite the site home page as its landing page (done) ([9579dac](https://github.com/cchalc/holms-mechanical/commit/9579dac))
- Add onboarding wizards: scripts/onboard.sh (developers) and scripts/client-tour.sh (clients) (done) ([e4488ea](https://github.com/cchalc/holms-mechanical/commit/e4488ea))

**What happened**

- Gate green (702 vitest, 27 script tests); Bombadil passes; all 23 home links 200; /decisions renders with one h1 ([69068d3](https://github.com/cchalc/holms-mechanical/commit/69068d3))

## holms-mechanical-plumbing-bootstrap

*Status: done.*

**What happened**

- git commit failed
- That failed because the ! prompt can't answer worktrunk's interactive question. The listing it…

## Customer acquisition spike: why-Tilbury demand and fleet switch prospects

*Status: planned.*

**Decisions**

- **Public data, public-web sources, paid channels evaluated but flagged, GitHub Pages prerendered deploy** (planned)
- **Four specs: A why Tilbury, B fleet universe, C switch signals, D client app** (planned)
  - ✓ Four workstreams A-D, one spec each *Why:* Owner approved
  - ✗ Merge fleet universe and switch signals into one spec *Why:* Owner chose four
  - ✗ Split walk-in demand by segment *Why:* Owner chose four
- **Amend routes oracle laws for /findings: 200 routes, reserved slug, one nav link, base-path-aware links, 404.html on Pages** (planned)
- **Newton for-sale listing stays status open and becomes a being-sold switch signal; New Westminster shops out of fleet-competitor scope** (planned)
- **Posted in-house mechanic roles are context, not switch signals; RED-first via strict expected-failure so every commit passes just check** (planned)

**What we did**

- Added content/brand-profile.md and cross-links (done) ([b68bd74](https://github.com/cchalc/holms-mechanical/commit/b68bd74))
- Triaged #1-#15: enhancement labels, fleet questions on #2, fleet-offer notes on #4/#5 (done)
- Published specs #22 Why Tilbury, #23 Fleet universe, #24 Switch signals, #25 Findings app (done)
- Published 13 tracer-bullet tickets #26-#38 as sub-issues of specs #22-#25 with native blockers (done)
- Charted wayfinder map #40 with targeting-rules #41 (closed) and sources research #42 (done)
- Merged PR #44: Fizzy cards for #9-#40 and fizzy\_pat\_ leak-scan pattern (done)
- Merged PR #46: HTML layout mock of the findings views (#27) (done)
- Merged PR #47: fleet universe, 53 prospects (#30) (done)
- Merged PR #48: Why Tilbury segments and channel plays (#28) (done)
- Merged PR #49: fleet competitors, 33 shops (#29) (done)

**What we learned**

- Test seams: Findings module for data and scoring, App seam for the UI (owner confirmed)
- Fleet universe skews to trucking (36 of 53, FMCSA); fit score must weigh vehicle types Holm's serves

## Sync Fizzy card status and comments back to GitHub issues via webhook

*Status: dropped.*

**Decisions**

- **Two-way: status + comments via a local stdlib receiver behind a tunnel; writes through gh** (replaced)
  - ✓ Status + comments, ids and URLs stripped, no names *Why:* Owner choice
  - ✗ Status only (close/reopen/labels) *Why:* Owner wants comments too
  - ✓ Local receiver behind a tunnel, gh CLI for GitHub writes *Why:* Owner choice: try locally first
  - ✗ Cloudflare Worker receiver *Why:* Deferred until payloads are proven
- **Scrap the Fizzy webhook: GitHub canonical, fizzy-sync mirrors issues to cards, Fizzy MCP/CLI for card reads and updates** (done)

**What we did**

- Build Fizzy webhook receiver (HMAC, dedupe, status+comment sync via gh), recipes, tunnel, docs (done) ([44b6ed9](https://github.com/cchalc/holms-mechanical/commit/44b6ed9))
- Remove webhook back-sync: delete Fizzy webhook, close PR #20, revert receiver/recipes/docs (done) ([1a05a65](https://github.com/cchalc/holms-mechanical/commit/1a05a65))

**What happened**

- 30 offline tests pass; signed dry-run delivery mapped card 66 to issue 4; forged signature got 401 ([91fb521](https://github.com/cchalc/holms-mechanical/commit/91fb521))

**What we learned**

- Reconsidered: Reopen 'Fizzy one-way mirror that never comments on GitHub'
- Fizzy webhook URL is immutable; current webhook points at the issues page and must be recreated with the tunnel URL
- Quick tunnel never connected over QUIC on this network (error 1033); HTTP/2 worked

## Marketing kickstart: 30 days to more booked jobs for Holm's Mechanical

*Status: in progress.*

**Decisions**

- **Publish public shop facts; build strategy and drafts on the existing market research; four deliverables (pages, issues, skills, first-week drafts)** (done)
  - ✓ Publish shop facts publicly in content/ (owner said all of it may be public) *Why:* owner said shop details may be public
  - ✓ Build on the content/market-research pages instead of a fresh owner intake *Why:* eight research pages already cover facts, personas and channels
  - ✗ Keep private shop details in a gitignored local brief *Why:* owner chose public
  - ✗ Fresh owner intake questionnaire before any drafts *Why:* the site and research answer most intake questions; open ones go to the owner list
- **Free tools only for now: drop Spyglass and the paid phase 2 (Playad, Frase); no paid tiers or credits** (done)
  - ✗ Paid phase 2 after day 30 (Spyglass, Playad, Frase) *Why:* owner: no Spyglass, avoid paid for now

**What we did**

- Fix leak-scan sk- pattern to match only at a token start (false positive in vendored marketing skill) (done) ([b3300ee](https://github.com/cchalc/holms-mechanical/commit/b3300ee))
- Vendor 12 marketingskills skills and write .agents/product-marketing.md brain context (done) ([26e8ed5](https://github.com/cchalc/holms-mechanical/commit/26e8ed5))
- Add marketing plan, brand brief, tools, January calendar and first-week drafts pages (done) ([d1f4af7](https://github.com/cchalc/holms-mechanical/commit/d1f4af7))
- Rework tools page, plan, calendar and context for free tools only (done) ([a06e61b](https://github.com/cchalc/holms-mechanical/commit/a06e61b))
- Create GitHub map #9 and child issues #10-#15 (sub-issues, blocking edges) (done)

**What happened**

- leak-scan tests pass; just check clean; merged to main
- Skills pinned at 90606af, reviewed (Markdown + eval JSON only); brain doc v1 merged with \[confirm\] flags
- Five pages merged; just check green; Bombadil 1-minute run clean; all 12 internal links resolve
- Free-only pages merged; just check green

**What we learned**

- wt merge squash fails the commit-msg hook (generated 'Changes to N files' header); use --no-squash for multi-commit streams
- Tool check: Tesseract is desktop-only; Kit free plan has no automations; Buffer free = 3 channels x 10 queued posts; Pomelli free and available in Canada

## Break Holm's Mechanical services into prioritised automation use cases (TS prototypes + analytics platform)

*Status: done.*

**Decisions**

- **Prioritise Tier 0 data foundation + Tier 1 (CVSE calendar, due-soon board, declined work, invoice margin check); UC tables + metric views, Ontology layered on top** (done)
  - ✓ Fleet: CVSE compliance calendar + odometer due-soon board + read-only portal *Why:* Rule-based, data likely exists, recurring revenue
  - ✓ Documents: supplier invoice-to-RO margin check, price alerts, warranty and contract extraction *Why:* Margin check is direct money recovery
  - ✓ Shop ops: declined-work pipeline, tire changeover forecast, storage rack tracker *Why:* Declined work is the top revenue lever
  - ✗ Build ML failure prediction without telematics *Why:* Too little data for one shop; partner with telematics vendors later
  - ✗ Custom service reminders and courtesy-car calendar *Why:* Likely solved by existing DMS / TireConnect
  - ✗ Model on Unity Ontology as the system of record *Why:* Ontology entity-to-table mapping undocumented; maturity unclear

**What we did**

- Write automation roadmap content pages, data model and CONTEXT.md glossary (done)
- Relax content-store test to an open page set so content streams can merge (done) ([f2d2d8d](https://github.com/cchalc/holms-mechanical/commit/f2d2d8d))
- Open GitHub issues #1-#8: roadmap map, owner questions, Tier 0 DMS research, synthetic dataset, four Tier 1 prototypes (done)

**What happened**

- Roadmap, use-case, data-model and owner-question pages render; just check green ([8ba6a05](https://github.com/cchalc/holms-mechanical/commit/8ba6a05))

**What we learned**

- Booking runs on TireConnect (webhooks, no bulk export); shop management system holding ROs is unknown and gates everything
- Unity Ontology docs describe a Genie context layer (metric views, domains, certified data); no documented entity/table mapping or GA status
- ai\_parse\_document needs DBR 17.3+ and region/tier checks; ai\_query does not accept PDFs; ai\_extract v2.1 gives citations and confidence
- Fizzy mirror blocked: owner token not yet in .env.local; dry run shows 8 cards ready

## Market, competitive, journey and social research for Holm's Mechanical

*Status: done.*

**Decisions**

- **Auto repair industry; curated pages in content/, ultradeep depth** (done)
  - ✓ Research as auto repair (site is a NAPA AUTOPRO auto shop) *Why:* user confirmed auto repair
  - ✗ Research as plumbing/HVAC (per other session's name) *Why:* site is an auto shop
  - ✓ Write research to content/ in this public repo *Why:* user chose content/
  - ✗ Keep research private in ~/Documents *Why:* user chose content/

**What we did**

- Added baseline and blog/SEO audit pages (done) ([c9fe87f](https://github.com/cchalc/holms-mechanical/commit/c9fe87f))
- Added competitive landscape page (done) ([0514481](https://github.com/cchalc/holms-mechanical/commit/0514481))
- Added voice-of-customer synthesis page (done) ([00e70ac](https://github.com/cchalc/holms-mechanical/commit/00e70ac))
- Added ultradeep industry operations report and evidence store (done) ([3f4fa9f](https://github.com/cchalc/holms-mechanical/commit/3f4fa9f))
- Added customer journey blueprints (done) ([aecf386](https://github.com/cchalc/holms-mechanical/commit/aecf386))
- Added social media audit (done) ([fdebd3b](https://github.com/cchalc/holms-mechanical/commit/fdebd3b))
- Added research summary and index (done) ([7095d0d](https://github.com/cchalc/holms-mechanical/commit/7095d0d))

**What happened**

- Eight research pages and evidence store committed; gate green

**What we learned**

- No 'competitive-analysis' skill in knowledge-work-plugins; used competitive-brief, competitive-intelligence, seo-audit, review-reputation, user-research, research-synthesis
- Open data gaps: Holm's low-star review text, Meta insights, BC labour-rate and VIO data

## Set up project plumbing so content work can start in parallel

*Status: in progress.*

**Decisions**

- **Use Effect UI; Foldkit is its predecessor and gets only critical fixes** (done)
- **jj colocated in primary only; Worktrunk git worktrees per stream (wt has no jj workspace support)** (planned)
- **Pin all dev deps up front on main so parallel streams never fight over pnpm-lock.yaml** (planned)
- **Fizzy: hosted MCP plus one-way mirror that never comments on GitHub (public repo)** (replaced)
- **Analytics (Python, uv) deferred; recommend a dedicated repo later** (planned)
- **Two-way: status + comments via a local stdlib receiver behind a tunnel; writes through gh** (replaced)
  - ✓ Status + comments, ids and URLs stripped, no names *Why:* Owner choice
  - ✗ Status only (close/reopen/labels) *Why:* Owner wants comments too
  - ✓ Local receiver behind a tunnel, gh CLI for GitHub writes *Why:* Owner choice: try locally first
  - ✗ Cloudflare Worker receiver *Why:* Deferred until payloads are proven
- **Scrap the Fizzy webhook: GitHub canonical, fizzy-sync mirrors issues to cards, Fizzy MCP/CLI for card reads and updates** (done)

**Options considered**

- Effect UI (effect/ui in effect 4.2) with Vite SSR + MarkdownVite (done)
- Foldkit 0.x (not chosen)

**What we did**

- Foundation: devenv/direnv, agent guide and behaviors, toolchain and gate, CI and tracker docs (done) ([21cb560](https://github.com/cchalc/holms-mechanical/commit/21cb560))
- Build Fizzy webhook receiver (HMAC, dedupe, status+comment sync via gh), recipes, tunnel, docs (done) ([44b6ed9](https://github.com/cchalc/holms-mechanical/commit/44b6ed9))
- Remove webhook back-sync: delete Fizzy webhook, close PR #20, revert receiver/recipes/docs (done) ([1a05a65](https://github.com/cchalc/holms-mechanical/commit/1a05a65))

**What happened**

- Fizzy mirror merged: --no-comment everywhere, map file committed (numbers only), hosted MCP, CLI outside repo ([e02387b](https://github.com/cchalc/holms-mechanical/commit/e02387b))
- side-project skill v0.1.0 in the public skills repo, draft PR stacked on bootstrap-project
- 30 offline tests pass; signed dry-run delivery mapped card 66 to issue 4; forged signature got 401 ([91fb521](https://github.com/cchalc/holms-mechanical/commit/91fb521))

**What we learned**

- Smithers spike: CLI rc.23 (rc.28 gone); default flow seat is Claude; needs jj\>=0.46; kept in a separate sandbox
- Reconsidered: Reopen 'Fizzy one-way mirror that never comments on GitHub'
