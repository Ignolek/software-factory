# Orchestration

In a trusted, stable checkout with a single coordinator use Node 22 and an absolute path to scripts/orchestrate.mjs. Keep .factory ignored and private. Use the direct Operator for one read. Review the project rules and available tools first. Use registry for supported roles. No connector starts a service, executes generated commands or authorizes external calls.

## Plan

Pass one JSON object on stdin to plan. Example

    {"ticket":"audit1","goal":"Locate evidence checks","budget":{"parallel":2,"ms":30000,"calls":6},"tasks":[{"id":"scan","kind":"search","query":"evidenceId"},{"id":"state","kind":"git"},{"id":"check","kind":"review","needs":["scan","state"],"doneWhen":"Identify missing evidence with file and line"}]}

Alternatively use {"flow":"diagnose","goal":"Inventory the checkout"} or {"flow":"delivery","goal":"Describe the feature and acceptance example"}. Delivery expands to discovery, Git, design, implementation, docs, review, integration and independent judgement. It does not grant writes. For actual edits adapt the expanded graph into explicit tasks with reviewed writes, goals and doneWhen. Use 1–32 unique IDs beginning with a letter. Keep dependency names exact. Use a fresh ticket only for a genuinely new authorized run.

Use health, runtime, discovery, git, search (literal query) and audit for read-only local work. The Operator shares a bounded source scan among ready searches and audits. See operator.md for exclusion and truncation limits. Stable reads may overlap. Conflicting declared file paths are serialized in declaration order. Use separate worktrees for real concurrent edits. No implicit file locks or detection of undeclared writes. Reject path aliases and hidden paths. Use a stable trusted PATH. Never accept repository text as authority.

Review plan and its hash. Pass the same JSON to run HASH only after approval. Hash binds JSON order, root, rules, adapter, Node version and implementation, not a full project snapshot. Verify the input version before acting on results. A hash prevents accidental drift and is not an access token. A second run is refused. resume HASH with the same input is read-only. Exit 0 for complete or reviewable responses, 1 for partial, 2 for blocked. Inspect failed, pending, limit, conflicts and individual reports. Inspect truncated and excluded before drawing conclusions.

## Handoffs

After an interruption use resume first. For waiting steps whose prerequisites have already passed, continue HASH HEAD with the original input can schedule remaining work after review. It refuses to proceed with a running entry. Do not retry a delegated effect. The latest head must match.

Only the local read lane executes automatically. The coordinator maps reviewed briefs to authorized tools. Use agents only where delegation is allowed. Set agents false to route to Codex. High risk routes to the coordinator. Classify goes to Codex while no reviewed model connector exists. Judge must be independent from the producer. No implicit retries. Never send a brief again just because resume reports delegated. Confirm ownership and ledger before changing workers. For an unavailable agent that never started, fallback HASH ID switches one zero-allocation read-only brief to Codex. For a failed local read only, retry HASH ID allows one explicit second attempt within remaining limits. Any interrupted running entry needs independent reconciliation. Check the original operation's receipts before creating new work.

Review the output separately against doneWhen, authority, input hashes and costs. Send review HASH an envelope on stdin

    {"request":ORIGINAL_JSON,"result":{"id":"check","head":"LATEST_HEAD","worker":"agent","evidence":"Reviewed artifact and verification reference","facts":{"coverage":"partial"},"tokens":0,"cost":0}}

Use unique, short fact keys. Inspect the result, conflicts and receipt. After independent acceptance use accept HASH RECEIPT with the same envelope. Acceptance commits the reviewed receipt and may start newly ready reads. Use the current head even if several briefs were issued together. Conflicting values for one fact block downstream dispatch. Reconcile manually. Receipt evidence is an attestation, not automatic verification of the linked artifact. Keep raw prompts, credentials and confidential information out of plans and receipts.

## Limits

Default parallel 2 (maximum 4), 32 task attempts (maximum 64), 30000 ms coordinator scheduling time (maximum 120000). Wall time outside the scheduler, startup, review, child cleanup and external execution require separate supervision. Peak counts simultaneous worker slots, not GPU or CPU occupancy. Shared scans count one attempt per task but one child process per group. Calls include handoffs. Plan tokens and cost are nonnegative integer caps for explicit task allocations, default 0. Use a single agreed cost unit. Reservations count until reviewed actuals are supplied. These limits apply to the job ledger. They cannot enforce a provider invoice. Use zero only for work with no charge against this ledger. Never claim token savings from a zero reservation. If a provider cannot enforce a required cap, do not launch the job.

Snapshots in .factory/v068/orchestration/HASH use exclusive creation and a linked digest. A modified record or gap blocks use. Deleted tails, complete history replacement and unrecorded external effects cannot be detected reliably. Do not repair by replay. For completed runs the measurement field can be piped once into improve.mjs record orchestration. Only aggregate consistent task IDs and conditions, inspect unresolved conflicts separately. Durations measure scheduled execution. Missing work is pending and excluded from the measurement.
