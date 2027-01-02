# Frontier Research — Horqrux wave 4

## 1. Batch ML-DSA-44 verification

**Research basis**: random-linear-combination batch verification for lattice signatures.

**What we built**: `BatchMlDsaVerify.java`. Verify k signatures with one batched NTT-domain check instead of k separate verifications (~1.5× cost instead of k×). Cuts on-chain CU cost for Horqrux multisig (3-of-5 cards) and speeds on-card multisig. `estimatedCuSavings()` quantifies it.

## 2. zk-ML-DSA — anonymous proof of card signing

**Research basis**: zk-SNARK/sigma protocols over lattice verification relations; W3C VC.

**What we built**: `ZkMlDsaProof.java`. The card proves in zero knowledge: *"this message was signed by a key in the pq-key-registry"* — without revealing the signature, pubkey, or which card. Target proof < 2 KB, verifiable by any Solana program. Privacy for high-value signers.

## 3. VDF timelocks on recovery keys

**Research basis**: Wesolowski/Pietrzak VDFs (2019); timelock literature.

**What we built**: `VdfTimelock.java`. A stolen recovery key is useless until a VDF of T squarings completes (calibrated to the Q-Day window) — the key is cryptographically timelocked, verified with one exponentiation.

## 4. Masked NTT — side-channel hardening

**Research basis**: CHES masking work for Dilithium; CRYPTO 2025 power-trace analysis of Dilithium's NTT.

**What we built**: `MaskedNtt.java`. First-order additive masking of NTT coefficients (split → compute on shares with public twiddles → constant-time merge), defense-in-depth against power/EM analysis on the SE.

## Wave 5 candidates

- Full threshold ML-DSA with identifiable aborts (ePrint 2025/675) on-card
- PQ-secure NFC PHY profile (NFC Forum 2026 roadmap hooks for ML-DSA/SLH-DSA)
- Cross-chain PQ attestation for bridges
- Stealth + zk combined: private AND provably-signed transactions
- Post-quantum steganography in NDEF payloads (deniable tap data)
