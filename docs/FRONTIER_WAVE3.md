# Frontier Research — Horqrux v3 (wave 3)

Third wave. Extends [FRONTIER.md](FRONTIER.md).

## 1. Post-quantum firmware updates over NFC — the anti-Tangem feature

**Research basis**: NIST SP 800-208 + FIPS 204; GlobalPlatform signed load files (DAP); anti-rollback monotonic counters.

**What we built**: `FirmwareUpdater.java`. New firmware CAPs are signed with **ML-DSA-87** by a HSM-protected firmware key (separate from the wallet key). The card verifies the signature and a monotonic version check (rejects rollbacks), then atomically installs via GlobalPlatform. **The card is never frozen** — it can adopt new PQC schemes and Solana formats over NFC, each update post-quantum signed. This directly answers Tangem's un-updatable firmware.

## 2. Duress PIN — plausible deniability

**Research basis**: Ledger duress PIN; VeraCrypt hidden volumes adapted to a secure element.

**What we built**: `DuressPin.java`. Two PINs: the normal PIN opens the real wallet; the duress PIN opens a **decoy wallet** (independent keypair, small balance). Under coercion the card behaves normally but signs with the decoy key — indistinguishable, real keys untouched.

## 3. WOTS+ one-time signatures — hash-based Q-Day fallback

**Research basis**: NIST SP 800-208; Solana Winternitz vaults; Lamport OTS (1979).

**What we built**: `WotsSigner.java`. A pool of 32 WOTS+ keys (SHA-256, w=16) on-card. Each signs once. Signature = 2,048B; security rests only on the hash function — the ultra-conservative fallback if lattice assumptions ever fail. Smaller than ML-DSA-44's 2,420B.

## 4. Post-quantum anonymous credentials — unlinkable attestation

**Research basis**: BBS+ / Pointcheval-Sanders selective disclosure; W3C VC.

**What we built**: `AnonymousCredential.java`. Factory issues the card a credential signature over [uid, pq_key_hash, genuine]. Each tap, the card produces a **zero-knowledge proof** of a valid credential bound to a fresh nonce — the verifier learns "a genuine Horqrux card" without learning *which* card. Unlinkable across taps.

## 5. Energy-aware split-tap scheduling

**Research basis**: NFC energy-harvesting power budgets at 13.56 MHz.

**What we built**: `EnergyScheduler.java`. ML-DSA stages have different energy costs (stage 1 NTT ~60%, stage 2 ~30%, stage 3 ~10% of a tap). The card measures harvested energy per tap and runs as many stages as fit — strong coupling can finish in 1–2 taps instead of fixed 3.

## What's next (wave 4 candidates)

- Full ePrint 2025/675 threshold ML-DSA with identifiable aborts, on-card
- ML-DSA batch verification for multisig (verify N sigs in ~N/2 time)
- zk-ML-DSA: prove in ZK that a tx was signed by a card with a registered key
- VDF-based Q-Day timelocks for recovery keys
- Side-channel masked NTT implementation for ML-DSA on the SE
