# Frontier Research — Horqrux wave 10

## 1. Afterglow validator integration
**Basis**: blueshift-gg/afterglow (Dec 31, 2026). `AfterglowService.ts` — a Horqrux card as the Falcon-512 checkpoint signer: holds the validator's FN-DSA-512 key in the SE, signs the 126-byte attestation, 666B padded sig is byte-compatible with the Afterglow on-chain verifier. PDA derivation + BLS-authorized registration included.

## 2. DKG key ceremony on card
**Basis**: Pedersen DKG + Feldman VSS. `DkgCeremony.java` — t-of-n cards run a distributed keygen over NFC; no single card knows the full key; group pubkey aggregated from commitments.

## 3. 848 kbit/s NFC ATS
**Basis**: NFC Forum 2026 roadmap (106→848 kbit/s). `HighSpeedAts.java` — ATS advertises 848 kbit/s both directions + 4KB frames + FWT=0; a 2,420B ML-DSA sig transfers in ~23ms instead of ~180ms → fewer taps, smaller relay window.

## 4. Constant-time audit checklist
`docs/CONSTANT_TIME_AUDIT.md` — 20-item checklist (secret-dependent branches/indices, masked NTT, constant-time PIN compare, TRNG usage, zeroization, fuzz gate) for the pre-audit review.

## 5. Social recovery with PQ guardians
`SocialRecoveryService.ts` — t-of-n guardians (each a Horqrux card), recovery tx signed with ML-DSA-44 (scheme 0x01) so it works even at Q-Day.

---

## Project cumulative (14 PRs, 10 waves, main @ 4e51e6f+)

**Card**: 32 JavaCard classes — hybrid PQC signing (Ed25519/ML-DSA-44/FN-DSA-512), threshold (both schemes, identifiable aborts), distance bounding, split-tap + energy scheduling, backup (blob + VSS), DKG, duress PIN, WOTS+, PQ firmware updates, anonymous creds, group sigs, balance proofs, VDF timelocks, masked NTT, ML-KEM channel, stego, 848k ATS, attestation.

**Chain**: Solana verifier program (all schemes + pq-registry), edgenet interop test, universal state compat.

**Apps**: mobile (onboarding→stealth+zk→Seeker→Afterglow→social recovery), SDK, CLI.

**Assurance**: 2 Tamarin models, STRIDE, constant-time checklist, fuzz harness, jCardSim tests, benchmarks.

**Ops**: CI, release script, manufacturing runbook, hardware bring-up, web, legal, whitepaper.
