# Frontier Index — Horqrux

All research contributions across 11 waves, with papers. `main` @ v2.0.0.

| # | Contribution | Basis | Code / doc |
|---|-------------|-------|-----------|
| 1 | Hybrid PQC signing on-card (Ed25519 + ML-DSA-44 + FN-DSA-512) | FIPS 204, NIST IR 8547 | `SigningEngine`, `FalconEngine` |
| 2 | Threshold 2-of-2, Ed25519 + ML-DSA, identifiable aborts | ePrint 2025/675, Quorus | `ThresholdSigner`, `ThresholdMlDsa(Abort)` |
| 3 | Anti-relay: FWT + Brands-Chaum distance bounding | Brands-Chaum 1993, ISO 22369 | `RelayGuard`, `DistanceBounding` |
| 4 | Split-tap ML-DSA + energy scheduling | NFC energy budgets | `SplitTapPqc`, `EnergyScheduler` |
| 5 | Q-Day registry + v2 hybrid typed txs | SIMD-0782, SIMD-0759 | `PqRegistryService`, `V2TransactionService` |
| 6 | Dynamic NDEF Solana Pay | Solana Pay spec | `NdefManager`, `SolanaPayService` |
| 7 | Universal Solana-state compatibility | SIMD-0759/0742/0782 | `SolanaStateService`, `UniversalSigningService` |
| 8 | ML-KEM-768 hybrid PQ secure channel | FIPS 203, Alagic et al. ACNS 2026 | `PqSecureChannel` |
| 9 | PQ firmware updates (anti-rollback) | SP 800-208, FIPS 204 | `FirmwareUpdater` |
| 10 | Duress PIN / decoy wallet | Ledger duress, hidden volumes | `DuressPin` |
| 11 | WOTS+ hash-based fallback | SP 800-208 | `WotsSigner` |
| 12 | PQ anonymous credentials | BBS+/PS, W3C VC | `AnonymousCredential` |
| 13 | Batch ML-DSA verify | batch lattice verify | `BatchMlDsaVerify` |
| 14 | zk-ML-DSA signer proofs | zk lattice relations | `ZkMlDsaProof` |
| 15 | VDF timelocks on recovery keys | Wesolowski/Pietrzak 2019 | `VdfTimelock` |
| 16 | Masked NTT (side-channel) | CHES masking, CRYPTO 2025 | `MaskedNtt` |
| 17 | Stealth addresses + stealth-zk txs | ERC-5564 | `StealthAddressService`, `StealthZkService` |
| 18 | PQ group signatures | lattice group sigs (Boyen/LESS) | `GroupSignature` |
| 19 | Private balance proofs | Pedersen + Bulletproofs | `BalanceProof` |
| 20 | VSS backup + DKG ceremony | Feldman/Pedersen | `VssBackup`, `DkgCeremony` |
| 21 | Forward-secure key evolution | Bellare-Miner 1999 | `ForwardSecureKeys` |
| 22 | NDEF steganography | NDEF padding channels | `NdefSteganography` |
| 23 | Cross-chain PQ attestation | bridge attestation | `CrossChainAttestor` |
| 24 | Afterglow validator signing | blueshift afterglow 2026 | `AfterglowService` |
| 25 | Seeker / Seed Vault integration | Solana Mobile | `SeekerService` |
| 26 | Social recovery with PQ guardians | social recovery | `SocialRecoveryService` |
| 27 | Watchtower | watchtower literature | `WatchtowerService` |
| 28 | 848 kbit/s ATS + Type-PQ PHY | NFC Forum 2026 roadmap | `HighSpeedAts`, `PHY_PROFILE.md` |
| 29 | NTT accelerator ASIC spec | Dilithium HW literature | `NTT_ACCELERATOR.md` |
| 30 | Assurance: Tamarin ×2, STRIDE, fuzz, CT audit, jCardSim, benchmarks | — | `docs/models`, `docs/STRIDE.md`, `card/fuzz`, `CONSTANT_TIME_AUDIT.md` |

## What is NOT in code (needs hardware/funding)
Physical bring-up on JCOP 4, funded security audit, EAL6+/EMVCo product cert,
Apple ISO 7816 entitlement, manufacturing PO. See README roadmap.

## Wave 12 — beyond the papers (streaming PQ verify, batch scheduler)
See [FRONTIER_WAVE12.md](FRONTIER_WAVE12.md): streaming chunk-wise PQC verification over NFC (early abort), batch-verify coefficient scheduler, Quantumglow watch. Citations: eprint 2026/2222, eprint 2026/3543, Sensors 2026 NFC-PQ bottleneck study.

## Wave 13 — PQ aggregation (Dovetail-style) + Quantumglow finality
See [FRONTIER_WAVE13.md](FRONTIER_WAVE13.md): on-chain batched ML-DSA verify (ix 2), Groth16/BN254 aggregation-SNARK verify via alt_bn128 precompile (ix 3, program/src/snark.rs), Quantumglow finality-vote signing (SIMD-0772). Citations: eprint 2026/2222, eprint 2026/3543.
