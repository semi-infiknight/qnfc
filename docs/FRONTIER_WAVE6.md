# Frontier Research — Horqrux wave 6

## 1. Post-quantum group signatures — anonymous multisig

**Research basis**: lattice-based group signatures (Boyen/CHES line; NIST round-4 LESS).

**What we built**: `GroupSignature.java`. A group of Horqrux cards shares one group public key; any member signs anonymously (~3.5KB lattice sig), verifiable against the group key. Treasury use case: "3-of-5 members approved" without revealing which. Designated opener (registry) can trace if needed.

## 2. Private balance proofs — homomorphic commitments

**Research basis**: Pedersen commitments + Bulletproofs-style range proofs.

**What we built**: `BalanceProof.java`. The card commits to its balance `C = balance·B + r·H` and proves `balance ∈ [0, 2^64)` in ZK — a dApp or exchange verifies "controls ≥ X SOL" without learning the exact balance or address.

## 3. PQ NFC PHY profile (Type-PQ tag)

**Research basis**: NFC Forum 2026 roadmap (relay protection, PQC hooks, 848 kbit/s); ISO/IEC 14443-4 Amd 3; ISO/IEC 22369.

**What we built**: `docs/PHY_PROFILE.md`. Ahead-of-standard PHY profile: FWI=0 tight FWT, FSCI=8 (4KB frames so 2,420B ML-DSA sigs fit in one R-APDU), ATS historical bytes carrying a PQ capability bitmap, distance-bounding handshake, ML-KEM hybrid channel. Fewer taps = smaller relay surface.

## 4. Benchmark suite

**What we built**: `benchmarks/BENCHMARKS.md`. Signing latency, sig/key sizes vs tx limits, energy-per-tap model, relay detection thresholds, tap counts per scheme — the numbers a reviewer or integrator needs.

## Cumulative frontier map

| Wave | Highlights |
|------|-----------|
| 1 (RESEARCH.md) | Hybrid PQC signing, threshold 2-of-2, anti-relay FWT, split-tap ML-DSA, Q-Day registry, NDEF Pay, FN-DSA, v2 hybrid tx |
| 2 (FRONTIER.md) | ML-KEM hybrid channel, Brands-Chaum DB, threshold ML-DSA, Tamarin model, stealth addresses |
| 3 (WAVE3) | PQ firmware updates, duress PIN, WOTS+ fallback, anonymous creds, energy scheduling |
| 4 (WAVE4) | Batch ML-DSA verify, zk-ML-DSA proofs, VDF timelocks, masked NTT |
| 5 (WAVE5) | Identifiable-abort threshold ML-DSA, stealth+zk txs, cross-chain PQ attestation, NDEF stego |
| 6 (this) | PQ group signatures, private balance proofs, Type-PQ PHY profile, benchmarks |
