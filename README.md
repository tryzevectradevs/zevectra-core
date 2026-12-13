# Zevectra Core

Deterministic, in-memory liquidity capacity reservation engine. Models capacity, expiry, release and simulated settlement using integer base units. Does not custody funds or interact with a chain.

Node.js >=22. Run `npm test`. Import `LiquidityEngine` from `zevectra-core`. Amounts are decimal integer strings; timestamps are Unix seconds. Expiry is exclusive. A reservation cannot exceed available capacity. Settlement consumes capacity; release/expiry restores it. Single-process prototype; not durable or audited.
