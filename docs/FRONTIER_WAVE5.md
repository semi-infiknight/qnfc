# Frontier Research — Horqrux wave 5

## 1. Threshold ML-DSA with identifiable aborts

**Research basis**: ePrint 2025/675; "Threshold Signatures Reloaded: ML-DSA with Identifiable Aborts" (2026).

**What we built**: `ThresholdMlDsaAbort.java`. Commit-reveal rounds; if the aggregated response fails the bounds check, per-party **range proofs** identify the cheating party and the protocol aborts with that party's index. Accountability in multisig — you know which card misbehaved.

## 2. Stealth + zk combined transactions

**Research basis**: ERC-5564 stealth addresses + wave-4 zk signer proofs.

**What we built**: `StealthZkService.ts`. Pay a one-time stealth address while attaching a ZK proof that the signer is a registered Horqrux card — the recipient gets privacy (hidden address) AND authenticity (provably genuine signer), without learning which card.

## 3. Cross-chain PQ attestation

**Research basis**: LayerZero/Wormhole-style cross-chain messaging, but post-quantum.

**What we built**: `CrossChainAttestor.java`. The card signs a chain-agnostic attestation (domain ‖ src ‖ dst ‖ nonce ‖ payload_hash) with ML-DSA-44 — verifiable on Solana (SIMD-0759), Ethereum (ERC-4337), and any chain with an ML-DSA verifier. Bridge messages that survive Q-Day.

## 4. NDEF steganography — deniable tap data

**Research basis**: steganography in NFC NDEF padding/ordering.

**What we built**: `NdefSteganography.java`. The card's NFC tag looks like a normal Solana Pay URL, but hides ~64 bits in NDEF padding LSBs — a covert channel for deniable tap-to-auth (prove presence without revealing identity).

## Wave 6 candidates

- Full production threshold ML-DSA (ePrint 2025/675) replacing the prototype
- PQ-secure NFC PHY profile per NFC Forum 2026 roadmap
- Homomorphic commitments for private balance proofs on-card
- Post-quantum group signatures for anonymous multisig
- ML-DSA hardware accelerator co-design (NTT in silicon)
