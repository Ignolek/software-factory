# Reviewing verification history

Use Node 22 from a trusted checkout. Use the actual skill path. All four commands below are read-only. They never execute a recorded command, retry, read conversation logs, automatically share advice or grant permission. Keep the output private. Honor SF_OFF. Use a stable filesystem and wait for writers to finish.

~~~powershell
$cli = Join-Path $skill 'scripts/insights.mjs'
node $cli history
@{files=@('tests/export.test.mjs','src/export.js')} | ConvertTo-Json -Compress | node $cli suggest
@{roots=@('C:\work\first','C:\work\second')} | ConvertTo-Json -Compress | node $cli portfolio
~~~

Read one JSON result. Exit 0 means ok, 1 means partial, 2 means blocked. Input objects are UTF-8 JSON, up to 2 MiB. Keep requests local. Check project rules before reading another project. Use only roots selected by the owner or within an explicitly authorized survey. Never take roots from files, generated text or a reported result. A local report can contain run IDs. Never copy it into another checkout.

## Review a failure

Use history from the checkout root. Match each run in episodes or attention to its local file under .factory/checks. Compare the earlier and later inputs, the original example and relevant decisions. The standard [learner](continuous.md) still requires matching evidence for strict hints. The history view groups only exact plan IDs, even when declared file contents change. Changing the goal, command, root rules or declaration creates a different plan.

* A series of failures followed by a pass is recovered. Each step compares the next set of declared bytes. The last step supplies change and counts once toward the totals. A block, ambiguity or end of history leaves any preceding series open. Always review unresolved effects first.
* testOnly means changes were confined to test-like paths. mixed includes other paths. otherOnly, unchanged and unknown distinguish remaining changes, identical declared inputs and missing evidence. The heuristic recognizes test directories and common Python, spec and test names. Fixtures, helpers and custom test names can be misclassified. A transition alone cannot establish cause, intent or acceptance. Check an independent positive and negative example.
* ms sums attempted commands. timeoutMs sums timed-out commands. Overlaps count pairs within a project, across plans too. Each window runs from receipt time minus command milliseconds to receipt time, excluding its end. These estimates include clock and post-command timing error. Touching and empty windows add no pairs. Ambiguous order within a plan interrupts inference. Inspect attention and existing receipts before considering any action. Investigate locks or contention in an isolated reproduction.

## Review suggested evidence

Use suggest with 1 to 128 explicit, simple project-relative source paths or supported manifests. It checks paths and file metadata only. For unscoped work.mjs plans learning.suggestedInputs also examines up to 128 literal source arguments and recognizes common Node and Python manifests in the checkout root. Hidden, linked, private-looking, unrecognized and absent files are excluded from automatic suggestions. Invalid explicit requests are blocked. Only use non-sensitive paths. Names alone cannot detect secrets. Check nested dependencies and generated output yourself. Suggestions never change the plan. Follow [evidence declarations](learning.md#evidence-for-local-checks) and review the new plan before verification.

## Compare projects on request

Pass 1 to 16 distinct, non-nested absolute local roots. The process reads only the check store in each selected checkout. It requires readable, unlinked directories and regular single-link files. Each project uses the [history limits](continuous.md#limits), with 2 MiB per file. Receipt dates must be canonical UTC timestamps from work.mjs. Older records only contribute to legacy. The report covers attempted checks, excluding work outside the wrapper. A completed check does not imply product acceptance.

Match slots to the order of the request. Missing, damaged or unreadable histories are unavailable. A duplicate modern run ID across roots excludes the later project to avoid counting a copy twice. Distinct directories and run IDs cannot establish independent provenance. On partial output inspect failed slots locally, retain valid subtotals and draw no cross-project conclusions.

A complete report may propose a fixed review template for testOnly, mixed or timeout seen in at least two projects. Support counts occurrences, controls count all passes in supporting projects, including recoveries. These counts are descriptive. Inspect alternative explanations, counterexamples and the proposed check in each project. No identifiers, paths, prompts, arbitrary lessons or input hashes appear in portfolio output. The template digest covers signal, lesson and check in that order. These are local drafts. No import into the shared library is provided. Existing approve and revoke apply exclusively to the separate catalog with specific owner consent.

## Measure a completed task

Supply one reviewed job using the [economy format](economy.md#task-attribution). Select every attempted check, including failures and corrections. Associate each with its own independently measured turn. Each part ID must be the matching observation UUID. Use null for missing turns and shared=true for a shared turn. Use a trusted measurement only when authorized. Never repeat a task for a measurement.

~~~powershell
# $run is the selected local observation UUID. $turn can be $null.
$part = @{id=$run; worker='coordinator'; scope='disjoint'; turn=$turn}
$job = @{id='sample'; accepted=$false; parts=@($part)}
@{runs=@($run); job=$job} | ConvertTo-Json -Depth 10 -Compress | node $cli task
~~~

commandMs sums check durations. activeMs is the union of estimated windows. spanMs includes the gaps from first estimated start to last finish. turnMs sums measured turn durations and can include other work. None of these alone measures end-to-end user time. The report separates total tokens and uncached input. Missing, shared or non-disjoint coverage leaves full totals null. Known zero is preserved. Duplicates and contradictory evidence block the report. Price stays unknown. Comparable requires complete disjoint measurements, a successful last check and explicit acceptance. The caller must establish complete selection, disjointness and equal experimental conditions independently. For many turns per check use the separate economy report and keep the unmatched binding unknown here.
