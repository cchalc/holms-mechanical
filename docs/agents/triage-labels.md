# Triage labels

The skills speak in terms of five canonical triage roles. This file maps those roles to the
actual label strings used in this repo's GitHub Issues. The defaults are used as-is.

| Role in mattpocock/skills | Label in this tracker | Meaning                                  |
| ------------------------- | --------------------- | ---------------------------------------- |
| `needs-triage`            | `needs-triage`        | Maintainer needs to evaluate this issue  |
| `needs-info`              | `needs-info`          | Waiting on reporter for more information |
| `ready-for-agent`         | `ready-for-agent`     | Fully specified, ready for an AFK agent  |
| `ready-for-human`         | `ready-for-human`     | Requires human implementation            |
| `wontfix`                 | `wontfix`             | Will not be actioned                     |

Wayfinding labels, used by `/wayfinder` (not triage roles): `wayfinder:map`,
`wayfinder:research`, `wayfinder:prototype`, `wayfinder:grilling`, `wayfinder:task`.

Create them all with `gh label create <name> --force` (idempotent).
