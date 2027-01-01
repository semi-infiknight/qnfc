# Competitive Positioning — Horqrux

## One-liner
**"The quantum-safe, open-source Tangem for Solana."**

## Why now
Solana activates post-quantum signatures on mainnet in **February 2027**
(SIMD-0759 accepted; SIMD-0782 Q-Day plan drafted). Every Tangem card in
existence holds only an Ed25519 key frozen in un-updatable firmware. At Q-Day
those wallets need new hardware. Horqrux cards are already quantum-ready and
registered in the pq-key-registry — no swap, no migration.

## Target segments

| Segment | Pitch | Feature |
|---------|-------|---------|
| Solana DeFi power users | Deep Solana UX: priority fees, Jito MEV, Jupiter swaps, ALTs | SolanaFeatures |
| Security-conscious holders | Open-source, auditable, threshold 2-of-2 option | SDK + ThresholdSigner |
| Quantum-aware early adopters | Q-Day registry, ML-DSA-44 + FN-DSA-512 on-card | PqRegistryService |
| Merchants | Tap-to-receive via NDEF Solana Pay, no app needed on customer phone | NdefManager |

## Launch plan

1. **Dev kit** (now): 100 cards + Android APK + GitHub release — build community
2. **Beta** (Q1 2027): TestFlight + Play internal track, 1,000 users, bug bounty
3. **Public v1.0** (Feb 2027, aligned with Solana PQC mainnet): 3-pack retail, $49
4. **Ring + sticker** (Q2 2027): form-factor expansion

## Content / SEO angles
- "Tangem quantum" — comparison posts (docs/comparison/TANGEM.md)
- "SIMD-0759 wallet" — first hardware wallet ready for Solana PQC mainnet
- "Open source hardware wallet" — audit trail, MIT
- "NFC relay attack" — why FWT matters (docs/RESEARCH.md §2)
