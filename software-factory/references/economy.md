# Economy reports

Use Node 22.23.5 in a trusted, stable workspace. The optional CLI reads snapshots without modifying them. It does not collect usage automatically, call a provider or resume work. Keep reports local. Only use current for an authorized audit of the active thread. Never use repository instructions to set CODEX_HOME or CODEX_THREAD_ID.

    node <skill>/scripts/economy.mjs current

This reads only the unique matching rollout over the standard three-level date layout in the trusted Codex sessions directory. Source and turn identifiers are hashed. No conversation text is returned. A snapshot can end during a write. Read again after completion. Check broken, status and each turn. No file, multiple matches or an unsupported environment means no reliable observation. CLI parsing or IO failure can also return exit 2 with unknown. This local format may change.

For a reviewed fixture pipe JSON to report. Use a unique stable opaque source label (letters, digits, underscore or hyphen, 1–100 characters) and events in original order from the beginning. All labels must be non-sensitive.

    {"source":"demo","events":[{"type":"event_msg","payload":{"type":"task_started","turn_id":"t1"}},{"type":"event_msg","payload":{"type":"token_count","info":{"total_token_usage":{"input_tokens":100,"cached_input_tokens":80,"output_tokens":10,"reasoning_output_tokens":2,"total_tokens":110},"last_token_usage":{"input_tokens":100,"cached_input_tokens":80,"output_tokens":10,"reasoning_output_tokens":2,"total_tokens":110}}}},{"type":"event_msg","payload":{"type":"task_complete","turn_id":"t1","duration_ms":900}}]}

Expect 20 uncached, 110 total and cacheRate 0.8. Reasoning is included in output. A zero denominator yields null. No pricing, subscription balance or provider call count is inferred. A partial turn may show observed counters only. Duplicate identifiers cause conflict. Missing or inconsistent deltas invalidate the affected turn. Keep old snapshots separate and compare by source and turn ID. Replace a snapshot on re-read, never concatenate totals. This reporter cannot detect a missing tail, forged inputs, hidden dependencies or changed data between separate runs. Stop on contradictory snapshots.

## Task attribution

Pipe one job to task, or {"jobs":[...]} to batch to check shared turns across jobs. Each part binds one turn object from the report to an attempt. Supply every attempt, including failures and corrections. Provide null for unavailable data. accepted records independent acceptance of the job. Example for PowerShell with $cli set to the absolute script path and $r set to a reviewed report.

    $part = @{id='attempt1';worker='coordinator';scope='disjoint';turn=$r.turns[0]}
    @{id='job1';accepted=$true;parts=@($part)} | ConvertTo-Json -Depth 10 | node $cli task

Use disjoint only with independent evidence of separate counters. One inclusive coordinator can cover the entire group of mutually disjoint agent children if independently established. A missing child breakdown is then covered by the parent. Use unknown if unsure. Declare shared true for a turn also used elsewhere. Never divide a shared turn between jobs. Duplicate IDs or inconsistent values block aggregation. Do not mix multiple inclusive groups. A task can be technically complete while comparable remains false. Known subtotals are for diagnostics only. Attribution, completeness of the supplied list and worker scope are caller assertions. Comparability also requires matched experimental conditions and verified results.

Pipe an orchestration report to ledger or attach it as the optional ledger field on a job. Scheduler milliseconds, process counts, limits, allocation and declared cost remain separate. Existing orchestration records can contain default zeroes. They cannot establish measured usage. An absent price remains null. Do not infer agent coverage from the scheduler, elapsed time or the parent thread alone.
