# holms-mechanical recipes. Settings come from .env.local (gitignored; names in .env.example).
# CI calls the same recipes, so run these rather than the underlying tools.

set shell := ["bash", "-euo", "pipefail", "-c"]
set dotenv-load
set dotenv-filename := ".env.local"
set positional-arguments

port := env("HM_PORT", "5173")

# Show the recipes
default:
    @just --list

# === DEV ===

# Install dependencies exactly as locked
setup:
    pnpm install --frozen-lockfile

# Dev server with hot reload (http://localhost:{{port}})
dev:
    pnpm exec vite --port {{port}}

# Production build into dist/
build:
    pnpm exec vite build

# Static site for GitHub Pages in dist/: the server render path writes each prerender path as a page, and
# the not-found page as 404.html (any other status fails the build). BASE_PATH sets the URL prefix; the
# Pages project site is BASE_PATH=/holms-mechanical/.
prerender:
    pnpm exec vite build
    test -f dist/index.html && test -f dist/404.html && test -f dist/.nojekyll

# The build check on dist/, the artifact Pages publishes: every local URL carries BASE_PATH, and the files Pages
# needs are present. It reads the built HTML, so it covers the Markdown body's links that routes/base-path does not.
check-pages:
    BASE_PATH="${BASE_PATH:-/holms-mechanical/}" node scripts/check-pages.mjs dist

# Serve the production build with the server-rendering host (http://localhost:{{port}})
preview: build
    NODE_ENV=production HM_PORT={{port}} node scripts/serve.mjs

# Start a stream: a new Worktrunk worktree + branch beside this one (see parallel-streams)
stream name:
    wt switch --create "$1" --no-cd

# === CHECKS ===

# Type-check everything (src, test, bombadil, configs)
typecheck:
    pnpm exec tsc --noEmit -p tsconfig.json

# Unit, component (Effect UI Story/Scene/Play) and property tests. Offline, no credentials. The
# base-path cases run again under the GitHub Pages base path (see routes.oracle.test.ts).
test:
    pnpm exec vitest run --passWithNoTests
    BASE_PATH=/holms-mechanical/ pnpm exec vitest run test/oracles/routes.oracle.test.ts test/build

# Offline unit tests for scripts/fizzy_sync.py (stdlib unittest; no network, no gh)
test-scripts:
    python3 -m unittest discover -s scripts -p 'test_*.py'

# tear model tests (*.tear.ts, *.tear.tsx). Runs under Bun
test-tear runs="200":
    #!/usr/bin/env bash
    set -euo pipefail
    files=$(git ls-files --cached --others --exclude-standard '*.tear.ts' '*.tear.tsx')
    if [ -z "$files" ]; then echo "test-tear: no *.tear.ts files yet"; exit 0; fi
    for f in $files; do pnpm exec tear test "$f" --runs {{runs}}; done

# Bombadil explores the built site in headless Chrome and checks bombadil/specification.ts. Bombadil
# needs chrome-headless-shell: $CHROME if set, else the newest copy `just browsers` installed.
test-ui time="1m":
    #!/usr/bin/env bash
    set -euo pipefail
    if [ ! -f bombadil/specification.ts ]; then echo "test-ui: no bombadil/specification.ts yet"; exit 0; fi
    chrome="${CHROME:-}"
    if [ -z "$chrome" ]; then
        chrome=$(find "$HOME/.cache/puppeteer/chrome-headless-shell" -type f -name chrome-headless-shell 2>/dev/null | sort -V | tail -n 1 || true)
    fi
    if [ -z "$chrome" ]; then echo "test-ui: no chrome-headless-shell found; run 'just browsers' or set CHROME" >&2; exit 3; fi
    export CHROME="$chrome"
    pnpm exec vite build
    mkdir -p bombadil-output
    NODE_ENV=production HM_PORT={{port}} node scripts/serve.mjs >/dev/null 2>&1 &
    server=$!
    trap 'kill $server 2>/dev/null || true' EXIT
    for _ in $(seq 1 50); do curl -fsS "http://localhost:{{port}}/" >/dev/null 2>&1 && break; sleep 0.2; done
    # CI (ubuntu runners restrict the Chrome sandbox) runs without it; it only ever loads this site.
    sandbox=""
    if [ -n "${CI:-}" ]; then sandbox="--no-sandbox"; fi
    pnpm exec bombadil browser test --headless --chrome-variant headless-shell $sandbox --exit-on-violation \
      --time-limit={{time}} --output-path bombadil-output/trace.bin --output-path-overwrite \
      "http://localhost:{{port}}/" bombadil/specification.ts

# Bombadil against the static build, as GitHub Pages serves it: dist/ under the Pages base path, and 404.html
# for any other path (scripts/serve-static.mjs). Builds the prerendered site with BASE_PATH=/holms-mechanical/.
test-ui-static time="1m":
    #!/usr/bin/env bash
    set -euo pipefail
    if [ ! -f bombadil/specification.ts ]; then echo "test-ui-static: no bombadil/specification.ts yet"; exit 0; fi
    chrome="${CHROME:-}"
    if [ -z "$chrome" ]; then
        chrome=$(find "$HOME/.cache/puppeteer/chrome-headless-shell" -type f -name chrome-headless-shell 2>/dev/null | sort -V | tail -n 1 || true)
    fi
    if [ -z "$chrome" ]; then echo "test-ui-static: no chrome-headless-shell found; run 'just browsers' or set CHROME" >&2; exit 3; fi
    export CHROME="$chrome"
    BASE_PATH=/holms-mechanical/ just prerender
    mkdir -p bombadil-output
    BASE_PATH=/holms-mechanical/ HM_PORT={{port}} node scripts/serve-static.mjs >/dev/null 2>&1 &
    server=$!
    trap 'kill $server 2>/dev/null || true' EXIT
    site="http://127.0.0.1:{{port}}/holms-mechanical/"
    for _ in $(seq 1 50); do curl -fsS "$site" >/dev/null 2>&1 && break; sleep 0.2; done
    # CI (ubuntu runners restrict the Chrome sandbox) runs without it; it only ever loads this site.
    sandbox=""
    if [ -n "${CI:-}" ]; then sandbox="--no-sandbox"; fi
    pnpm exec bombadil browser test --headless --chrome-variant headless-shell $sandbox --exit-on-violation \
      --time-limit={{time}} --output-path bombadil-output/static-trace.bin --output-path-overwrite \
      "$site" bombadil/specification.ts

# Download chrome-headless-shell (the browser `test-ui` drives) into ~/.cache/puppeteer, outside the repo.
# Used locally and in CI; the Chrome that ships on ubuntu-latest is not used.
browsers:
    pnpm dlx @puppeteer/browsers install chrome-headless-shell@stable --path "$HOME/.cache/puppeteer"

# Every production file an oracle owns (src/content/Content.ts is left out: the gap check's
# instrumenter breaks import.meta.glob; reported upstream in the feedback log).
oracle_sources := "src/domain/Page.ts,src/routes.ts,src/entry.server.ts,src/App.ts,src/components/Layout.ts,src/pages/ContentPage.ts,src/pages/HomePage.ts,src/pages/NotFoundPage.ts,src/pages/FindingsPage.ts,src/pages/FindingsProspectsPage.ts,src/pages/ProjectPage.ts,src/pages/MethodPage.ts,src/pages/WhyTilburyPage.ts,scripts/request-target.mjs"

# TanStack Oracles gap check: run the oracles, mutate the owned code, report each change no law notices.
# With no arguments it checks every owned file; pass files to narrow it, extra flags after `--`.
oracles *sources:
    #!/usr/bin/env bash
    set -euo pipefail
    src="{{oracle_sources}}"
    if [ "$#" -gt 0 ]; then src="$(IFS=,; echo "$*")"; fi
    pnpm exec oracle-gaps --package . --source "$src"

# Lint the oracle files and the production code they own (@tanstack/eslint-plugin-oracles)
lint-oracles:
    pnpm exec eslint --max-warnings 0 test/oracles src scripts/request-target.mjs

# Scan tracked files and unpushed commit messages for private content (public repo)
leak-scan:
    bash scripts/leak-scan.sh

# Fail if pnpm-lock.yaml points at any registry other than public npm
check-lock:
    #!/usr/bin/env bash
    set -euo pipefail
    bad=$(grep -hoE 'https?://[^/ "]+' pnpm-lock.yaml | grep -vxE 'https://registry\.npmjs\.org' | sort -u || true)
    if [ -n "$bad" ]; then echo "check-lock: non-public hosts in pnpm-lock.yaml: $bad" >&2; exit 1; fi

# The gate: run before every commit and merge (the wt pre-merge hook runs it too)
check: typecheck lint-oracles test test-scripts test-tear leak-scan check-lock check-diagrams

# === DIAGRAMS (diagrams/*.json authored with Archify; see scripts/diagrams.mjs) ===

# Install the Archify skill this project pins in skills-lock.json (project scope, copied; not committed). The skills
# CLI is pinned too. `add` rewrites the lock when the site serves a different Archify, so a changed lock fails here,
# and `skills check` must report the installed copy unmodified against the lock's hash.
archify-install:
    npx -y skills@1.12.2 add https://archify.si --skill archify --agent claude-code --copy --yes
    @git diff --quiet -- skills-lock.json || { echo "archify-install: archify.si serves a different Archify than skills-lock.json pins. Review git diff skills-lock.json, then commit it in a dependency stream or run git checkout skills-lock.json" >&2; exit 1; }
    @npx -y skills@1.12.2 check archify --json 2>/dev/null | node -e 'const t = require("fs").readFileSync(0, "utf8"); const [s] = JSON.parse(t.slice(t.indexOf("["))); const pin = require("./skills-lock.json").skills.archify.computedHash; if (s?.status !== "up_to_date" || s.hash !== pin) { console.error(`archify-install: installed Archify is ${s?.status ?? "missing"}, not the pinned ${pin}`); process.exit(1) }'
    ARCHIFY_UPDATE_CHECK_DISABLED=1 node .claude/skills/archify/bin/archify.mjs doctor

# Build one diagram: Archify's finalize gates, then public/diagrams/<slug>.html and .svg, and the lock (needs Chrome)
diagram slug:
    node scripts/diagrams.mjs build "$1"

# Build every diagram in diagrams/manifest.json
diagrams:
    node scripts/diagrams.mjs build

# Offline: every manifest diagram has its source, viewer and SVG, each the build the lock records, with no local path
check-diagrams:
    node scripts/diagrams.mjs check

# === DECISIONS PAGE (content/decisions.md from the decision graph) ===
# The primary worktree holds the freshest graph export, so every worktree reads that one.

# Regenerate content/decisions.md from .deciduous/graph.json (titles, statuses, reasons only)
decisions:
    python3 scripts/decisions_page.py --graph "$(git worktree list --porcelain | sed -n '1s/^worktree //p')/.deciduous/graph.json"

# Print the decisions page without writing it
decisions-dry:
    python3 scripts/decisions_page.py --dry-run --graph "$(git worktree list --porcelain | sed -n '1s/^worktree //p')/.deciduous/graph.json"

# === PROJECT ROOM DATA (src/project/snapshot.json, committed; CI only reads it) ===

# Regenerate src/project/snapshot.json from the primary checkout's decision graph and GitHub (gh)
project-data:
    python3 scripts/project_snapshot.py --graph "$(git worktree list --porcelain | sed -n '1s/^worktree //p')/.deciduous/graph.json" --out src/project/snapshot.json

# === FIZZY MIRROR (needs FIZZY_* in .env.local; see docs/agents/issue-tracker.md) ===

# Verify the Fizzy token, account and board. Read-only
fizzy-check:
    python3 scripts/fizzy_sync.py check

# Mirror every open GitHub issue that has no card yet. Never comments on GitHub
fizzy-sync:
    python3 scripts/fizzy_sync.py sync --no-comment

# Same as fizzy-sync, printing what would happen and writing nothing
fizzy-dry:
    python3 scripts/fizzy_sync.py sync --no-comment --dry-run

# === PROJECT ROOM CHOICES (client choices to Fizzy; see docs/agents/issue-tracker.md) ===

# Read-only: print what a choice sheet (JSON export, share link or v1. code) would do to the board
choices-dry file:
    python3 scripts/choices_to_fizzy.py --dry-run "$1"

# Writes cards to the shared Fizzy board. Runs only with the owner's OK for that sheet
choices-sync file:
    python3 scripts/choices_to_fizzy.py --yes "$1"

# === PROJECT ROOM (client tour of the Project room; see docs/deck/project-room.md) ===

# Guided tour of the Project room for a client or the owner: opens each screen and shows how to send choices
project-tour:
    bash scripts/project-tour.sh
