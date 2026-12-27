# Software Factory

**A local toolkit for reviewing work done by coding agents.** It records which files a check covered, shows what changed between a failure and a pass, and helps a developer decide whether an interrupted operation can resume safely.

**v0.14.9** · JavaScript (ES modules) · Node.js 22 · No npm dependencies

[Polski](docs/README.pl.md) · [Architecture](docs/architecture.md) · [Runnable example](examples/compare.mjs) · [Tests](tests/)

## Two passing tests, one fix

An online store promises free shipping on orders of **$50 or more**. The code uses `total > 50`, so an order right at the threshold fails. Two edits turn the check green.

| Edit | Test result | What the history report sees | Free shipping at $50? |
| --- | --- | --- | --- |
| Change the rule to `total >= 50` | Fail → Pass | `otherOnly` · only the implementation changed | **Yes** |
| Change the test input from `50` to `51` | Fail → Pass | `testOnly` · only the test changed | **No** |

Software Factory flags the second result for review. The [demo](examples/compare.mjs) then checks the original $50 order independently. That last check tells us which edit fixed the bug.

### Try it locally

Run these commands from the repository root with Node.js 22. The demo creates two temporary projects, runs the actual CLI and removes the projects when it finishes. It needs no model, API key or global installation.

```sh
node examples/compare.mjs
node --test
```

```text
Free shipping starts at $50
implementation   failed -> passed  otherOnly  free at $50? yes
test             failed -> passed  testOnly   free at $50? no
```

## What is implemented

| Capability | Design decision | Inspect it |
| --- | --- | --- |
| Reproducible checks | Bind the command to project rules. Fingerprint declared files before and after the check. Block a result if an input changes mid-run. | [Runner](software-factory/scripts/work.mjs) · [Drift test](tests/history.test.mjs) |
| Review history | Group attempts by plan and classify changes to tests and other files. Flag timeouts and overlapping attempts for review. | [Analysis](software-factory/scripts/history.mjs) · [Report guide](software-factory/references/insights.md) |
| Recovery after a crash | Record a pending operation before execution. Ask the receiver for a receipt before considering a retry. | [Recovery logic](software-factory/scripts/resume.mjs) · [Crash tests](tests/resume.test.mjs) |
| Task orchestration | Reject dependency cycles, order overlapping writes and enforce call budgets. Run local reads and prepare other tasks for review. | [Planner](software-factory/scripts/planner.mjs) · [Scheduler tests](tests/orchestration.test.mjs) |
| Session handoff | Save a verified checkpoint and flag it as stale when its inputs, rules or sources change. | [Session logic](software-factory/scripts/session.mjs) · [Usage](software-factory/references/projects.md) |

## Scope and verification

The [Codex skill](software-factory/SKILL.md) contains the v0.14.9 implementation and its operating guides. The example and **14 automated tests** run independently of Codex. The [engineering notes](docs/architecture.md) explain the data model, recovery guarantees and limits of each check.

Use a trusted checkout. Commands run with the caller’s permissions. The operation journal assumes a single writer and a reliable receiver. Keep local records under `.factory/` out of Git.
