---
name: package-management
description: Tooling installs never use Homebrew. Tools come from devenv.nix (preferred), npm/pnpm for project dependencies, or a reviewed official installer. Applies to any task that installs, upgrades, or runs a CLI tool or dependency.
metadata:
  visibility: public
  format: https://www.agentbehavior.dev/
  sources:
    - AGENTS.md (Working workflow)
    - devenv.nix
---

# Package management

**Intent:** Every contributor gets the same tools from the same place, with nothing installed
into the system behind the project's back.

## Evidence

- `devenv.nix` lists the shell's tools; `direnv exec . <tool> --version` shows what is active.
- `package.json` and `pnpm-lock.yaml` list project dependencies.

## Decision

- A tool every contributor needs goes in `devenv.nix`.
- A project dependency goes in `package.json` through `pnpm add` (on `main` or a dependency
  stream; see parallel-streams).
- A personal CLI that is not in nixpkgs (for example the Fizzy CLI) uses its official installer,
  after reading the script.
- Never Homebrew: not for a tool, not as a fallback, not in a suggestion.

## Execution

1. Add the tool to `devenv.nix`, reload with `direnv reload`, check the version.
2. For dependencies: `pnpm add -D <pkg>`, pinning `@effect/*` to the installed `effect` version.

## Recovery

- If a skill or setup script says `brew install`, override it with one of the paths above, or skip
  the step and report it as unavailable.

## Failure modes it prevents

- "Works on my machine" tools missing from the shell.
- A brew-installed binary shadowing the project's version.
