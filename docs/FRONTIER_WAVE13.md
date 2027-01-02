# FRONTIER WAVE 13 — PQ aggregation (Dovetail-style) + Quantumglow finality

## 1. Aggregated ML-DSA verification on the verifier program

- `program/src/lib.rs` instruction **2** (`verify_aggregated_mldsa`): batch
  verify N ML-DSA-44 signatures via random linear combination
  (r_i = SHA-256(nonce ‖ pk_i ‖ msg_i ‖ σ_i), one combined challenge) — the
  plain-batching answer to the open aggregation problem (SoK eprint
  2026/2222), complementing on-card `BatchMlDsaVerify`.
- Instruction **3** (`snark::verify_aggregation_snark`, `program/src/snark.rs`):
  Dovetail-style (eprint 2026/3543) Groth16-over-BN254 proof verification for
  the aggregation, using Solana's alt_bn128 pairing precompile — real
  `groth16_verify` (vk_x = IC[0] + Σ input·IC[i], pairing equation), real
  instruction parsing, G1 negation mod q.
- SDK mirrors: `sdk/src/aggregate.ts` (`encodeBatchInstruction`,
  `encodeSnarkInstruction`, `aggregateBatch`, `aggregateInputHash`), tested.

## 2. Quantumglow finality-vote signing (SIMD-0772) for validators

`mobile/src/features/QuantumglowService.ts`: the card holds the validator
PQ vote key and signs finality votes in both PQ eras — Afterglow
(Falcon-512 checkpoints, ed25519 scheme 0x00 path) and Quantumglow
(ML-DSA-87, scheme 0x02), with the `["falcon", vote]` checkpoint PDA.

## Files

- `program/src/lib.rs`, `program/src/snark.rs`
- `sdk/src/aggregate.ts`, `sdk/tests/aggregate.test.ts`
- `mobile/src/features/QuantumglowService.ts`, `mobile/tests/quantumglow.test.ts`
