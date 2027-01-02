# Frontier Research — Horqrux v2

Second wave of novel contributions, grounded in 2025–2027 research.
Extends [RESEARCH.md](RESEARCH.md).

## 1. Post-quantum hybrid secure channel over NFC (SCP-PQ)

**Research basis**: FIPS 203 (ML-KEM-768); Alagic et al., *"The Best of Both KEMs"* (ACNS 2026); NIST SP 800-227 draft on hybrid key establishment; X-Wing-style robust combiners.

**What we built**: `PqSecureChannel.java` — per-tap hybrid key exchange. The phone and card run **ECDH (P-256) + ML-KEM-768** in parallel; the session key is `SHA-256(ss_classical ‖ ss_pq ‖ transcript)`. All subsequent APDUs are AES-256-GCM encrypted and authenticated. An attacker must break **both** the elliptic curve (via quantum computer) and the lattice (ML-KEM) to read or tamper with the channel. This replaces/augments the static-key SCP02 channel with a forward-secret, post-quantum one.

## 2. Brands-Chaum cryptographic distance bounding

**Research basis**: Brands & Chaum, *"Distance-Bounding Protocols"* (EUROCRYPT 1993); ISO/IEC 22369 (in development); Cicada/SPADE practical DB line of work.

**What we built**: `DistanceBounding.java` — a real distance-bounding protocol on top of the FWT timing check. The phone sends a random 32-bit challenge per round (4 rounds); the card answers `r ⊕ c` from a precommitted `H(r)`. The phone measures per-response RTT and computes `d ≤ RTT·c/2`. NFC's ~1ms RTT resolution bounds distance to ~10cm; any internet relay adds ≥10ms and is rejected **cryptographically**, not just by a timeout.

## 3. Threshold ML-DSA-44 (2-of-2 lattice threshold signing)

**Research basis**: Celi, del Pino et al., *"Efficient Threshold ML-DSA"* (ePrint 2025/675); *"Quorus: Threshold ML-DSA from MPC"* (2026).

**What we built**: `ThresholdMlDsa.java` — additive sharing of the ML-DSA secret vector `s = s_card + s_phone` over Z_q. Both parties sample masking vectors, aggregate `w = A·(y_card + y_phone)`, derive the same challenge `c = H(tr‖w)`, and produce `z = z_card + z_phone`. Neither side alone can sign — the **post-quantum key itself is threshold-split**, extending our Ed25519 2-of-2 to the PQ era. (Marked as a research prototype of the additive approach; production uses ePrint 2025/675's MPC with identifiable aborts.)

## 4. Formal verification model (Tamarin)

**Research basis**: Tamarin-Prover symbolic protocol verification (used for EMV, TLS 1.3 analyses).

**What we built**: `docs/models/horqrux_signing.spthy` — a Tamarin model of the signing protocol with lemmas for **key secrecy** (sk never leaves the card), **signature authentication**, and **nonce freshness** (replay/relay guard). Run with `tamarin-prover horqrux_signing.spthy`.

## 5. Stealth addresses for Solana

**Research basis**: ERC-5564 stealth addresses, adapted to Ed25519/Solana (stealthkit pattern).

**What we built**: `StealthAddressService.ts` — one-time receive addresses derived via ECDH between an ephemeral key and the recipient's view key (the view private key lives on the card; the card scans for incoming stealth payments). Senders can pay without learning the recipient's permanent address — privacy for the card's owner.

## What's next on the frontier

- Full ePrint 2025/675 threshold ML-DSA with identifiable aborts on-card
- ML-DSA batch verification for multisig
- Post-quantum anonymous credentials (selective disclosure of card attestation)
- Verifiable delay functions for Q-Day timelocks
- ZK proofs of correct card signing (zk-ML-DSA verification)
