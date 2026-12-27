# Learning across projects

Use this when deciding whether to reuse evidence, revisiting a recurring failure or comparing alternatives. Skip memory maintenance for routine work with no new observation.

## Three levels

1. **Project memory.** Read the project's decisions first. Preserve observations, constraints, chosen alternative, rationale, evidence location, uncertainty and reconsideration trigger in its existing record. If there is no record, use a local .factory/decision.md when useful. Keep identifiers, logs and project data local.
2. **Experience library.** Search an available owner-designated library by the decision and failure mechanism. If unavailable, use the portable questions below. Propose a short anonymized entry with context, competing explanations, measurable outcome, counterexample and evidence reference. Keep drafts local until approved for sharing. A similar case suggests a test, not a decision.
3. **Core.** Propose the smallest general rule only after a second context, a negative control and independent comparison. Keep exceptions and failures. Reconsider a rule when contradictory evidence appears. Never edit the installed skill, grant access or promote a draft automatically.

## Portable questions

- **Product decisions:** What observable outcome would reverse the choice even if tests pass?
- **Architecture:** Can a narrow simulator reproduce the failure? Which production boundary remains untested?
- **Technology:** Can alternatives run on matched inputs with separate evidence and equal budgets?
- **Agent coordination:** Which independent question could change the decision? Compare new failure classes and total effort against a solo run before claiming a benefit.
- **Cost:** Count calls, elapsed time, cost and missed defects when relevant. A simulation alone cannot establish savings.
- **Execution:** When reusing results, vary one factor and switch back. Separate request identity from the conditions under which it ran.

These are prompts for relevant decisions, not a mandatory checklist.

## Evidence for local checks

For version-sensitive comparisons set all three environment variables for both plan and verify in a task-scoped process. Example in PowerShell:

~~~powershell
$env:SF_INPUTS = '["src/main.js","tests/main.test.js","package-lock.json"]'
$env:SF_ENGINE = "node-22.23.5-win32"
$env:SF_EXPERIMENT = "release-check-1"
~~~

List reviewed, non-sensitive regular files under the checkout, including the test and relevant configuration. Use actual toolchain and experiment labels. Clear the variables after the task. The plan binds the declaration. Verification fingerprints the bytes at execution and checks them again afterwards. Changed files during the check block success. A changed declaration requires a new plan.

Compare evidenceId only for passed records. It identifies declared conditions, not output correctness, a unique run, or undisclosed dependencies. A file can change and revert between samples. A matching ID never replaces a required independent run. Without the declaration, checks still run but offer no version evidence. Never infer that a previous side effect should be repeated from a changed evidence ID.
