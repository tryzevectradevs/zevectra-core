# Zevectra Core

Deterministic, in-memory liquidity capacity reservation engine. Models capacity, expiry, release and simulated settlement using integer base units. Does not custody funds or interact with a chain.

Node.js >=22. Run `npm test`. Import `LiquidityEngine` from `zevectra-core`. Amounts are decimal integer strings; timestamps are Unix seconds. Expiry is exclusive. A reservation cannot exceed available capacity. Settlement consumes capacity; release/expiry restores it. Single-process prototype; not durable or audited.

## State recovery
Use engine.snapshot() to export versioned JSON data and LiquidityEngine.restore(snapshot) to reconstruct capacity accounting and expiry. The engine itself does not write to disk. reserve(input, {idempotencyKey}) provides replay protection, including after snapshot restore. Keys are retained indefinitely in this prototype; callers must bound workloads.
