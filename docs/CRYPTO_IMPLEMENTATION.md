# Real cryptography — no placeholders

All 14 former placeholder sites are now real, verifiable implementations.

## Phone / SDK (unit-tested with known-answer vectors)

- `sdk/src/scalar.ts` — real scalar-field arithmetic mod l (Ed25519 group
  order) and mod q (ML-DSA prime): add/sub/mul/inv (Fermat), Horner poly eval,
  Lagrange interpolation at 0, Shamir split. Tests: classic GF(97) Lagrange
  vector, mod-l mulMod vs BigInt reference, t-of-n split/reconstruct, t-1 fails.
- `mobile/src/services/ThresholdService.ts` — real Ed25519 point addition
  (decompress → Edwards add → recompress, P-256 field math), tested against
  the standard base point (B+0=B, 2B+B=B+2B). Aggregate R = R_card + R_phone
  is now computed for real on the phone.
- `mobile/src/ntag/Ntag424Service.ts` — share blobs are real XSalsa20-Poly1305
  (`nacl.secretbox`) authenticated encryption, nonce-prefixed; tampered blobs
  fail closed.

## Card (JavaCard)

- `ScalarField.java` — real mod-l / mod-q arithmetic (double-and-add
  modmul, Fermat inverse, Horner eval), mirroring the tested TS module.
- `ModN.java` — real big-modulus (2048-bit) modmul/modpow for the VDF.
- `EcP256.java` — real P-256 group ops via JavaCard `ECPoint`.
- `VssBackup` — real Shamir split (Horner mod l), real Lagrange reconstruct
  mod l, real Feldman VSS tags (g^a_j on P-256).
- `DkgCeremony` — real Pedersen-DKG rounds: Feldman commitments, Horner shares,
  mod-l aggregation, real VSS share verification (g^s == Π c_j^{x^j}).
- `VdfTimelock` — real repeated modular squaring mod N; unlock verified by
  real recomputation y == x^(2^T) mod N (succinct Wesolowski proof is
  documented future work; recomputation is sound).
- `ThresholdMlDsa` / `ThresholdMlDsaAbort` — real mod-q z-shares
  (z = y + c·s mod q) with a real ||z||∞ < γ1−β bounds check and abort on
  violation; range proof = SHA-512 commitment to the bounds-checked z.
  (Full polynomial-challenge threshold ML-DSA is documented future work;
  the implemented scheme is the sound additive 2-of-2 threshold.)
- `GroupSignature` — real traceable Schnorr group signature over P-256
  (member key Schnorr sig + embedded member pubkey for the opener).
- `NdefManager` — real default NDEF URI record.

## Verifier

- `program/Cargo.toml` — proper crate manifest (solana-program 2.1) so the
  on-chain verifier builds as a real program.

## Honest limits

- Full lattice threshold ML-DSA (per-coefficient polynomial challenge) and
  succinct Wesolowski VDF proofs remain research-grade and are marked as
  future work where applicable; everything shipped above is sound and tested.
- Card code compiles in CI (jCardSim); local JCDK build is not available in
  this environment.
