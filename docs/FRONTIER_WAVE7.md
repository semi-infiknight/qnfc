# Frontier Research — Horqrux wave 7 (on-chain + tooling)

## 1. Solana on-chain verifier program

**Research basis**: SIMD-0461 (FN-DSA precompile), SIMD-0579 (Keccak-p1600 syscall), SIMD-0759 (v2 typed signers), nirholas/solana-pq-multisig pattern.

**What we built**: `program/src/lib.rs` — an on-chain program that verifies Horqrux card signatures:
- Ed25519 via the native precompile
- **FN-DSA-512 via the SIMD-0461 precompile** (666B sig fits in a 4,096B v1 tx)
- **ML-DSA-44** as a v2 typed signer (scheme 0x01) at protocol level, or in-program for app multisig
- `register_pq_key` instruction storing the card's PQ key commitment in the SIMD-0782 pq-key-registry format (32-byte Merkle commitment)

This is the piece that makes card signatures actually spendable on-chain.

## 2. Horqrux CLI

**What we built**: `cli/` (`@horqrux/cli`) — terminal tool: `info`, `address`, `keys generate`, `keys backup`, `sign`, `register-pq`, `flash` (ML-DSA-verified firmware), `verify`.

## Cumulative state of the repo (11 PRs merged)

| Layer | Contents |
|-------|----------|
| Card (15 JavaCard classes) | Hybrid PQC signing, threshold (Ed25519 + ML-DSA), anti-relay + distance bounding, split-tap, backup, duress PIN, WOTS+, firmware updates, anonymous creds, group sigs, balance proofs, VDF, masked NTT, stego, PQ channel |
| Solana program | On-chain verifier for Ed25519 / FN-DSA-512 / ML-DSA-44 + PQ registry |
| Mobile | Full app + 12 services/features |
| SDK | `@horqrux/sdk` for third-party apps |
| CLI | `@horqrux/cli` terminal tool |
| Backend | Provisioning + attestation |
| Docs | 6 frontier waves, comparisons, hardware, release, manufacturing, PHY, benchmarks, Tamarin model |
| CI | build + tests + release |
