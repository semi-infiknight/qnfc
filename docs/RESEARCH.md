# Horqrux Research Contributions

This document describes the novel research contributions implemented in Horqrux,
beyond a standard NFC hardware wallet. Each contribution is grounded in
published academic work and adapted for the constraints of a passive NFC
smart card (energy-harvesting, ~4KB RAM, EAL5+/EAL6+ secure element).

---

## 1. Threshold Ed25519 via Additive Key-Split (2-of-2 Card + Phone)

**Research basis**: FROST (RFC 9591), Lindell two-party ECDSA/EdDSA, CGGMP21.

**Novelty for NFC cards**: Existing NFC wallets (Tangem, Solflare Shield) store
the full private key on the card. Horqrux splits the Ed25519 scalar additively:

```
s = s_card + s_phone  (mod l)
```

Neither the card nor the phone can sign alone. A 3-round NFC protocol produces
a valid Ed25519 signature only when both parties participate:

```
Phone                          Card
  │── R_phone ────────────────→│
  │←── R_card ─────────────────│
  │   (both compute R = R_card + R_phone, k = H(R||P||m))
  │── S_phone = r_phone + k·s_phone ──→│
  │←── S = r_card + k·s_card + S_phone ─│  (valid Ed25519 sig)
```

**Security property**: Compromising the phone OR the card alone yields no
ability to move funds. This is strictly stronger than a single-device wallet.

**Implementation**: `card/.../ThresholdSigner.java`, `mobile/.../ThresholdService.ts`

---

## 2. Anti-Relay via FWT Distance Bounding + Nonce Replay Guard

**Research basis**:
- Hancke & Kuhn, "A Practical Relay Attack on ISO 14443" (2011)
- Chothia et al., "Relay Cost Bounding for Contactless EMV Payments" (FC 2015)
- Radu et al., "Practical EMV Relay Protection" (IEEE S&P 2022)
- ISO/IEC 14443-4 Frame Waiting Time (FWT)

**Novelty**: Most NFC wallets ignore relay attacks entirely. Horqrux implements
two layers:

1. **FWT-based distance bounding**: The card advertises FWI=0 (FWT ≈ 302µs) in
   its ATS. The phone measures round-trip time per APDU. Any RTT > 5ms indicates
   a relay (network hop adds ≥1ms each way). Session is aborted.

2. **Monotonic nonce challenge**: Each tap increments a card-side counter. The
   phone must echo the current challenge nonce. Captured/replayed sessions are
   rejected because the counter has advanced.

**Implementation**: `card/.../RelayGuard.java`, `mobile/.../RelayGuardClient.ts`

---

## 3. Split-Tap ML-DSA Signing for Passive NFC Cards

**Research basis**: Cryptnox ML-DSA on-card (~4KB working memory), NFC Forum
2026 Technology Roadmap (energy harvesting, quantum-resistant NFC).

**Problem**: A passive NFC card is powered only by the RF field during a tap
(~100-300ms). ML-DSA-44 signing requires multiple NTT-based matrix-vector
products exceeding a single tap's energy budget on energy-harvesting chips.

**Novelty**: Horqrux splits ML-DSA-44 signing into 3 stages, persisting state in
EEPROM between taps:

```
Tap 1: sample y, compute w = A·y, persist w (4KB) + y-seed (32B)
Tap 2: c = H(tr || w₁), z = y + c·s, check ||z|| bounds (rejection sampling)
       → if rejected, retry (expected ~1.5 taps for ML-DSA-44)
Tap 3: encode σ = (c, z) → 2,420-byte signature
```

This is the first known design for post-quantum signing split across multiple
NFC taps on a passive card.

**Implementation**: `card/.../SplitTapPqc.java`, `mobile/.../SplitTapClient.ts`

---

## 4. SIMD-0782 pq-key-registry: Q-Day Recovery Registration

**Research basis**: SIMD-0782 (Q-Day Cutover and PQ Wallet Recovery via
pq-key-registry), 0xNyk / Vardek / Builderz.

**Novelty**: Horqrux implements the client-side registration flow: the card's
ML-DSA-44 public key is registered on-chain in the pq-key-registry, linked to
the Ed25519 address. At Q-Day cutover, Solana rejects Ed25519 but allows
recovery for wallets with registered PQC keys. The card needs no firmware
update at Q-Day — the key is already registered.

**Implementation**: `mobile/.../PqRegistryService.ts`

---

## 5. Dynamic NDEF Solana Pay on Card (Tap-to-Receive)

**Research basis**: Solana Pay specification v1.1, NFC Forum Type 4 Tag.

**Novelty**: The card emulates an NFC Type 4 Tag whose NDEF record contains
a Solana Pay URL (`solana:<address>?amount=X`). Any phone tapping the card —
no app required — reads the URL and opens a payment flow. The URL is
dynamically updatable via APDU, enabling the card to rotate addresses, set
payment amounts, or switch modes.

**Implementation**: `card/.../NdefManager.java`, `mobile/.../SolanaPayService.ts`

---

## 6. FN-DSA (Falcon-512) Compact PQC Alternative

**Research basis**: SIMD-0461 (Falcon-512 precompile on Solana), NIST IR 8547.

**Novelty**: ML-DSA-44 signatures are 2,420 bytes — large for NFC transmission
and Solana tx limits. FN-DSA-512 produces 666-byte signatures (3.6× smaller)
with 897-byte public keys. Solana already has a Falcon verification precompile
(SIMD-0461). Horqrux implements FN-DSA-512 on-card as a compact PQC alternative,
giving users a choice: ML-DSA-44 (NIST FIPS 204 standard) or FN-DSA-512
(compact, smaller tx footprint).

**Implementation**: `card/.../FalconEngine.java`

---

## 7. SIMD-0759 v2 Hybrid Typed Transactions

**Research basis**: SIMD-0759 (accepted Dec 2026) — v2 transactions with typed
signatures. Scheme 0x01 = ML-DSA-44.

**Novelty**: Horqrux builds v2 transactions carrying BOTH an Ed25519 typed
signature (scheme 0x00) and an ML-DSA-44 typed signature (scheme 0x01).
This is defense-in-depth: the transaction is valid under classical verification
today and post-quantum verification at Q-Day, with no migration step.

**Implementation**: `mobile/.../V2TransactionService.ts`

---

## Comparison with State of the Art

| Feature | Tangem | Solflare Shield | Ledger | Horqrux |
|---------|:------:|:---------------:|:------:|:----:|
| NFC tap-to-sign | ✅ | ✅ | ❌ | ✅ |
| Open source | ❌ | ❌ | Partial | ✅ |
| PQC on-card (not in app) | ❌ | ❌ | ❌ | ✅ |
| ML-DSA-44 (FIPS 204) | ❌ | ❌ | ❌ | ✅ |
| FN-DSA-512 compact PQC | ❌ | ❌ | ❌ | ✅ |
| Threshold 2-of-2 (card+phone) | ❌ | ❌ | ❌ | ✅ |
| Anti-relay (FWT + nonce) | ❌ | ❌ | ❌ | ✅ |
| Split-tap PQC signing | ❌ | ❌ | ❌ | ✅ |
| Q-Day registry (SIMD-0782) | ❌ | ❌ | ❌ | ✅ |
| Dynamic NDEF Solana Pay | ❌ | ❌ | ❌ | ✅ |
| SIMD-0759 v2 hybrid tx | ❌ | ❌ | ❌ | ✅ |
| Solana-native | ✅ | ✅ | ✅ | ✅ |
