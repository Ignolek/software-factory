# How Software Factory verifies work

[Overview](../README.md) · [Polski](README.pl.md) · [Skill guide](../software-factory/SKILL.md)

The [shipping example](../examples/compare.mjs) exercises the same command-line entry points that a coding agent uses. A developer supplies a goal, a trusted command and a list of files. Each run produces a local JSON record called a **receipt**. Reviewers can ask two separate questions. Did the command pass? Did the original requirement still hold?

## Follow one check

```mermaid
flowchart TD
    A["Goal, command, rules and declared paths"] --> B["Save plan"]
    B --> C{"Plan still matches?"}
    C -->|No| D["Stop for review"]
    C -->|Yes| E["Hash declared inputs"]
    E --> F["Run command"]
    F --> G["Hash inputs again"]
    G --> H["Save receipt with outcome"]
    H --> I["Group attempts by plan"]
    I --> J["Review changes against original requirement"]
```

[work.mjs](../software-factory/scripts/work.mjs) stores the plan under `.factory/checks/`. A mismatch in the command, rules or declaration stops verification before the command runs. For a matching plan, [evidence.mjs](../software-factory/scripts/evidence.mjs) samples the declared inputs on each side of the command.

| Identifier | Inputs | Purpose |
| --- | --- | --- |
| Plan ID | Mode, goal, executable, arguments, rules hash and optional declaration | Group attempts at the same check across edits. |
| Evidence ID | Plan ID plus SHA-256 digests of the declared files | Identify the file contents checked in a specific revision. Only available with a declaration. |
| Run ID | A fresh UUID | Distinguish repeated executions, even on identical files. |

When the command exits successfully but a declared input changed during execution, the receipt says `blocked` with reason `INPUT_CHANGED`. [The drift test](../tests/history.test.mjs) checks both fields and the command’s zero exit code. Files omitted from the declaration and changes reverted between samples can escape detection.

[history.mjs](../software-factory/scripts/history.mjs) compares the declared files across attempts. It uses path conventions to recognize tests. A change to a shared helper can therefore appear as `otherOnly`. A `testOnly` change may correct a faulty expectation. The independent boundary check in the demo resolves that ambiguity for this example.

## Recover a single export

Suppose an export worker writes an invoice and exits before it can record success. Repeating the export could create a duplicate. [resume.mjs](../software-factory/scripts/resume.mjs) writes a pending entry first and asks a trusted adapter to look up that operation after an interruption.

| What the receiver reports | Next action |
| --- | --- |
| Matching operation, payload and artifact | Save `done` and return the existing artifact. |
| Definitive absence, with no possibility of late completion | Allow execution again. The adapter must explicitly return `null`. |
| Missing lookup, timeout or unknown outcome | Return `uncertain` and stop. |
| Receipt for a different operation | Return `conflict` and stop. |

The [crash tests](../tests/resume.test.mjs) terminate a child process after it appends the export. Every follow-up checks the actual number of exports on disk. The guarantee depends on a single writer, stable storage and an authoritative receiver. Concurrent writers and power loss are outside the [adapter contract](../software-factory/references/resume.md).

A [session checkpoint](../software-factory/scripts/session.mjs) serves a different purpose. It restores project context and can flag stale evidence. It cannot confirm delivery of an invoice.

## Coordinate several tasks

The [planner](../software-factory/scripts/planner.mjs) builds a dependency graph. If one task declares a write to `src` and another declares `src/routes.mjs`, the second waits for the first. A documentation task writing `README.md` can stay independent. The planner rejects cycles before dispatch. Declared writes describe intended access and do not lock files.

The [scheduler](../software-factory/scripts/orchestrate.mjs) can combine ready searches into one local scan. Each task still counts against its call budget. It runs local read operations and returns briefs for work that requires a developer or external agent. It does not start a model service. A partial result identifies unfinished tasks.

## Reproduce the checks

Run `node --test` from the repository root with Node.js 22. The suite uses Node’s built-in test runner and synthetic fixtures.

| Suite | Tests | Observable behavior |
| --- | ---: | --- |
| [Verification](../tests/factory.test.mjs) | 4 | Four modes record outcomes and reject changed rules. |
| [History](../tests/history.test.mjs) | 2 | Two passing edits give different outcomes at the boundary. Mid-run input changes block verification. |
| [Recovery](../tests/resume.test.mjs) | 3 | A crash, an unavailable receiver and a conflicting receipt leave exactly one export. |
| [Planning](../tests/planner.test.mjs) | 3 | Overlapping writes are ordered. Cycles and writes by read-only tasks are rejected. |
| [Scheduling](../tests/orchestration.test.mjs) | 2 | Two searches share one process. Resuming leaves the journal unchanged. A one-call budget stops dependent work. |

The [v0.14.9 skill](../software-factory/) is a 28-file snapshot. Tests, the example and these notes live outside that directory. The repository excludes project histories, machine configuration, model weights and development experiments. The test counts describe this suite only.
