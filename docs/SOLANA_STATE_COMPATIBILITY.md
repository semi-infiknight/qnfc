# Solana State Compatibility — Horqrux works in every state of Solana

Horqrux detects the network state at runtime and automatically produces the
correct transaction format. One card, one tap — valid in every era of Solana.

## Compatibility matrix

| Solana state | When | Tx format | Scheme | Max tx size | Horqrux behavior |
|--------------|------|-----------|--------|-------------|----------------|
| **Legacy** | Today (mainnet) | v0 / legacy | Ed25519 (64B sig) | 1,232 B | v0 tx + Ed25519 — ✅ works now |
| **v1** (SIMD-0296/0385) | Merged | v0 | Ed25519 | 4,096 B | v0 tx + Ed25519 — ✅ works now |
| **PQC v2** (SIMD-0759, Solana 3.0) | Feb 2027 mainnet | v2 typed signers | `0x01` ML-DSA-44 (2,420B sig) | 4,096 B | v2 tx + ML-DSA-44 from card — ✅ ready |
| **8KB** (SIMD-0742) | Jan 2027 | v2 | `0x01` ML-DSA-44 | 8,192 B | v2 tx, more room for message — ✅ |
| **12KB** (Solana 3.0) | Feb 2027 | v2 | `0x01` ML-DSA-44 | 12,288 B | v2 tx — ✅ |
| **Q-Day** (SIMD-0782 cutover) | Emergency | v2 recovery | `0xFE` via pq-key-registry (ML-DSA-44 / FN-DSA-512) | 8,192 B | Recovery tx using pre-registered PQ key — ✅ registered at setup |

## How it works

```
Phone: SolanaStateService.detectState()  →  probes feature gates + version
                                              ↓
                    ┌─────────────────────────────────────┐
                    │  legacy/v1  → v0 tx, Ed25519 sig      │
                    │  pqc_v2    → v2 tx, ML-DSA-44 (0x01) │
                    │  8KB/12KB  → v2 tx, ML-DSA-44         │
                    │  qday      → v2 recovery (0xFE)        │
                    └─────────────────────────────────────┘
                                              ↓
        One NFC tap → card returns Ed25519 + ML-DSA-44 (+ FN-DSA-512)
                                              ↓
                    Phone selects the right sig(s) for the detected state
                                              ↓
                              submit → confirmed
```

## Hybrid mode (recommended default during transition)

During the Feb 2027 transition, Horqrux submits **hybrid v2 transactions**
carrying both `0x00` (Ed25519) and `0x01` (ML-DSA-44) typed signatures.
Valid under classical verification now, and under PQC verification after
the switch — zero migration for the user.

## Q-Day readiness (no action needed at cutover)

At card setup, the app calls `PqRegistryService.registerPqKey()` which stores
a 32-byte Merkle commitment to the card's ML-DSA-44 + FN-DSA-512 pubkeys in
the on-chain pq-key-registry, bound to the card's Ed25519 address. If the
Q-Day feature gates ever activate (Ed25519 disabled, recovery enabled),
the wallet submits a v2 recovery transaction (scheme `0xFE`) signed by the
card's PQ key — automatically, no firmware update, no user action.

## What the card signs (one tap, all schemes)

| Scheme | Size | Produced by |
|--------|------|-------------|
| Ed25519 | 64 B sig / 32 B pk | Secure element EC engine |
| ML-DSA-44 | 2,420 B sig / 1,312 B pk | SE PQC engine (single-tap or split-tap ×3) |
| FN-DSA-512 | 666 B sig / 897 B pk | SE PQC engine (Afterglow / SIMD-0461 compatible) |
