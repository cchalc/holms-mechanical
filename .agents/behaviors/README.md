# Agent behaviors

Each directory here holds one `BEHAVIOR.md` in the [agentbehavior.dev](https://www.agentbehavior.dev/)
format: Intent, Evidence, Decision, Execution, Recovery, and Failure modes. They are evaluation
specs for an agent's conduct, not executable skills.

| Behavior | Governs |
| :---- | :---- |
| `commit-early-often` | Small green commits on short Worktrunk branches, merged the same day |
| `parallel-streams` | Many agents at once: one worktree per stream, shared-file ownership, the board |
| `decision-recording` | ADRs for architecture, deciduous for in-session reasoning |
| `human-only-gates` | Steps only the owner takes: approvals, logins, pushes, shared-board writes |
| `public-repo-hygiene` | Nothing private in a tracked file or commit message; `just leak-scan` |
| `package-management` | Tools from devenv, npm or reviewed installers; never Homebrew |

Add a behavior here only when it is specific to this project. Review recurring conduct against
these specs before acting on anything one of them governs.
