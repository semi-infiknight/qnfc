# FRONTIER WAVE 12 — beyond the papers

Research scanned (not just re-implemented): SoK on PQ multi-party signature
aggregation (eprint 2026/2222 — aggregation is an open problem), Dovetail
lattice-SNARK ML-DSA aggregation (eprint 2026/3543), Sensors 2026 measurement of
PQ payload bottlenecks on 106–848 kbit/s ISO-14443-4 links, Solana PQ roadmap
trackers (SIMD-0772 Quantumglow PQ finality, SIMD-0782 registry gaps for
MPC/HSM keys without seed phrases).

## What we built beyond them

1. **Streaming PQC verification over NFC** (`card/.../StreamingVerify.java`,
   `sdk/src/pqbatch.ts`): verify the running SHA-256 digest chunk-by-chunk as
   signature frames arrive, aborting the transfer on the first bad or
   out-of-order chunk — overlapping the 50–350 ms PQ payload transfer with
   verification instead of verify-after-download. The papers *measure* the
   bottleneck; this removes the wasted transfer on invalid input.
2. **Batch verify scheduler** (`sdk/src/pqbatch.ts`): random linear-combination
   batching coefficients (domain-separated Fiat-Shamir) + fail-fast concurrent
   scheduler, complementing the existing on-card `BatchMlDsaVerify` (one
   NTT-heavy pass for N sigs). Sound because coefficients are unpredictable to
   signers; tested for determinism and early abort.
3. **Roadmap watch**: Quantumglow (SIMD-0772 PQ finality) complements our
   Afterglow Falcon checkpoints — card supports both eras; pq-key-registry
   gap for HSM/MPC keys is why our card stores pre-registered PQ keys
   on-card instead of relying on seed phrases.

## Files

- `sdk/src/pqbatch.ts` — `batchCoefficients`, `batchVerify`, `StreamingVerify`
- `card/src/com/horqrux/applet/StreamingVerify.java` — card-side streaming verify state machine
- `sdk/tests/pqbatch.test.ts` — coefficient determinism/uniqueness, batch fail-fast, streaming accept/abort
