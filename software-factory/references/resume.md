# Resume a single local operation

Run `node <skill>/scripts/resume.mjs <id> <payload> <adapter.mjs>` from the same project root on every attempt. Use only non-sensitive text, a stable operation ID and a trusted, fixed ES module. Include target and operation version in the payload. Keep one writer, a durable .factory directory and an unchanged adapter. Do not delete the journal to force a retry. This prototype covers process interruptions on a local disk, not concurrent workers or power loss.

The adapter's async execute(id,payload) returns {id,payload,artifact} with a nonempty string artifact verified by the adapter. A matching local receipt is reusable. A conflict or uncertain result exits 2 and requires reconciliation. Never treat missing evidence as permission to repeat a side effect.

After an interruption the helper asks async lookup(id,payload) for a verified receipt. Return null only if the receiver guarantees that the operation has no effect and cannot still complete. Throw on uncertainty, including stale reads and timeouts. Omit lookup if no reliable check exists. An authoritative null allows execute to run again. A foreign receipt blocks the operation.
