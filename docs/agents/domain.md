# Domain docs

How the engineering skills should consume this repo's domain documentation.

**Layout: single-context.** One `CONTEXT.md` and `docs/adr/` at the repo root.

## Before exploring, read these

- **`CONTEXT.md`** at the repo root, if it exists. It is the domain glossary.
- **`docs/adr/`**: read the ADRs that touch the area you are about to work in.

If either doesn't exist, **proceed silently**. Don't flag the absence, and don't create them
upfront. The `/domain-modeling` skill creates them lazily when terms or decisions get resolved.

## Use the glossary's vocabulary

When your output names a domain concept (in an issue title, a refactor proposal, a test name),
use the term as defined in `CONTEXT.md`. Don't drift to synonyms the glossary avoids.

If the concept you need isn't in the glossary, either you are inventing language the project
doesn't use (reconsider), or there is a real gap (note it for `/domain-modeling`).

## Flag ADR conflicts

If your output contradicts an existing ADR, surface it explicitly rather than silently overriding:

> _Contradicts ADR-0007 (event-sourced orders), but worth reopening because…_
