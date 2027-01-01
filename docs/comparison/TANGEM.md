# Horqrux vs Tangem — head-to-head

Tangem is the category leader for NFC card wallets (millions of cards sold,
2-3 card packs, iOS+Android app). This doc is the honest competitive map.

## Where Tangem wins today

| Dimension | Tangem | Horqrux |
|-----------|--------|------|
| Brand / distribution | 5+ years, retail, millions of users | New |
| iOS full APDU | Yes (Apple NFC entitlement) | NDEF only until entitlement granted |
| Multi-chain | 80+ chains | Solana-first |
| Price | $30–70 for 2–3 pack | Target $29–49 for 3-pack |
| Certifications | EMV, payment brand certified | Chip EAL6+, product cert pending |
| App polish | Swaps, staking, NFTs, markets, dApp browser | Core signing + Solana features |

## Where Horqrux wins

| Dimension | Horqrux | Tangem |
|---------|------|--------|
| **Post-quantum security on-card** | ✅ ML-DSA-44 + FN-DSA-512 in secure element | ❌ Firmware frozen on most cards; PQC would need new hardware |
| **Open source** | ✅ Full applet + app + SDK (MIT) | ⚠️ App/SDK open, card firmware closed |
| **Threshold 2-of-2 (card+phone)** | ✅ Neither device alone can sign | ❌ Single card holds full key |
| **Anti-relay defense** | ✅ FWT distance bounding + nonce guard | ❌ None documented |
| **Split-tap PQC** | ✅ ML-DSA across 3 taps for passive cards | ❌ N/A |
| **Q-Day readiness** | ✅ SIMD-0782 registry + v2 hybrid tx pre-registered | ❌ No Q-Day path |
| **Solana depth** | ✅ Priority fees, Jito, ALTs, Jupiter, staking native | ⚠️ Solana is 1 of 80 chains |
| **Auditable trust** | ✅ Anyone can audit the signing code | ❌ Closed firmware = trust the vendor |

## The wedge strategy

Don't compete on brand or chain count. Compete on:

1. **"The quantum-safe Tangem"** — when Q-Day approaches (Solana targets Feb 2027
   for PQC mainnet), Tangem users with old cards need new hardware. Horqrux cards
   are already quantum-ready AND registered in the pq-key-registry.
2. **Open-source trust** — security researchers and enterprises can audit.
3. **Solana-native depth** — priority fees, MEV protection, fast confirmation
   UX that multi-chain wallets can't match.
4. **Threshold mode** — optional 2-of-2 for high-value holders.

## Pricing plan (3-pack)

| SKU | Contents | Price |
|-----|----------|-------|
| Horqrux Solo | 1 card + app | $29 |
| Horqrux Duo | 2 cards (backup) | $39 |
| Horqrux Family | 3 cards (backup) | $49 |

Unit cost ~$5/card at 10K → 3-pack costs ~$15 to make, sells at $49.

## Performance benchmark (targets)

| Metric | Horqrux target | Tangem (Ed25519) |
|--------|-------------|------------------|
| Tap-to-sign latency (Ed25519) | < 300ms | ~200–400ms |
| ML-DSA-44 sign (single tap) | ~800ms (HW accel) | N/A |
| ML-DSA-44 sign (split-tap ×3) | ~2.4s total | N/A |
| FN-DSA-512 sign | ~500ms | N/A |
| Cold start (app) | < 1s | ~1–2s |
