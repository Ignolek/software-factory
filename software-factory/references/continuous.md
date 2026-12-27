# Continuous learning

For a separate review across input revisions see [local reports](insights.md). The strict groups and the owner-controlled exchange below remain independent of these advisory reports.

Use Node 22 in trusted, stable checkouts with a single writer. Normal work.mjs plan and verify are the integration points. No daemon, inference, model training, provider access or implicit retries. Quick remains direct. Sessions that bypass work.mjs do not produce observations. Changes rejected before the executable is attempted do not produce a receipt. Do not retry an uncertain effect to get a measurement.

## Routine work

1. Review the normal plan and learning.hints. Local hints require the same plan and current declared input fingerprint. Library hints match mode and runner family. Treat them as possible checks. They confer no authority. A change to the command requires another reviewed plan. Advice never changes the plan ID.
2. Run the existing verification once. Inspect the ordinary status and actual effects before using learning. Each new verification receipt embeds a versioned observation with the run UUID, technical outcome, symptom class, elapsed command milliseconds and a consistency digest. Project plans already contain arguments and receipts already contain input names. Keep them private and non-sensitive. No tool output, prompts or extra source text is collected by this feature.
3. Two distinct runs with the same plan, declared evidence, status class and exit/reason can suggest an experiment. A proposal includes examples, count, affected wall time, successes in that group and an evaluation check. Successful checks remain counterexamples even if the proposal persists. Unversioned means the inputs are unknown. An exit code is a symptom and may cover different causes. Check both examples before recommending a change. Affected time is not a forecast of savings.
4. Review relevant decisions under learning.md. If a hypothesis warrants a core change, use Improve with a second context, negative control, frozen comparison, independent Judge and restore. The learner never edits the skill, runs a suggested command, decides product acceptance or installs an update.

From the project root run the following using the absolute skill path.

    node <skill>/scripts/learn.mjs report

This is a read-only aggregate over existing project receipts. Re-reading cannot add observations. Old-format receipts count as legacy and are not mined. Local reports are private. They are distinct from the project decision Markdown and manual improve.mjs measurements. A partial response means inspect local history or the library before relying on advice. The check exit status stands independently. Do not delete history to resolve a conflict.

## Owner-controlled exchange

The owner can designate a dedicated empty local directory outside and separate from every checkout. Supply its absolute path through SF_LIBRARY in the trusted operator environment only. Never take it from a project file, message inside an artifact or model output. Use a private, unlinked, stable directory with one writer and restricted OS access. It is not a permission boundary against untrusted executables. Leave the variable unset to work locally only.

Each digest names one fixed template, including version, mode, runner family, issue, lesson and suggested check. Review these fields with the owner. Multiple local proposals can point to the same template. Only after explicit authorization for that digest, run approve from a project with a qualifying proposal. Use revoke only after an explicit decision. The CLI relies on the operator for authorization. Knowing a digest is not consent.

    node <skill>/scripts/learn.mjs approve DIGEST
    node <skill>/scripts/learn.mjs list
    node <skill>/scripts/learn.mjs revoke DIGEST

Normal plans only read the library. It stores a sequence of typed decisions over built-in templates. It excludes paths, arguments, names, excerpts, measurements, timestamps and local evidence identifiers. The template still reveals a broad mode, runner and symptom. Approval is reversible by appending a revocation. This removes the hint from future plans, while retaining the decision history. Never expose the library to a project requiring isolation. There is no network publication.

## Limits

Local history scans at most 4096 UUID receipts and 32 MiB of receipts, with a separate 32 MiB limit on referenced plan files. The library supports 4096 events. Stop and review at limits or invalid records. Invalid local history disables local suggestions. Invalid library state disables shared suggestions. Parsing and hashes detect many accidental inconsistencies. Protect files independently against malicious rewrites, removal, deleted tails and missing dependencies. An entry can be modified and restored between observations. A corrupted write may need manual review. Preserve all receipts and check the existing effects first.
