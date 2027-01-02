# Migration Guide — Tangem / other wallets → Horqrux

How to move funds from an existing NFC wallet (Tangem, Solflare Shield) to a
Horqrux card without exposing keys.

## Step 1: Set up the Horqrux card
1. Tap card in the Horqrux app → onboarding generates keys on-card
2. (Optional) Clone to backup cards: Settings → Backup → tap backup card
3. (Optional) Enable threshold 2-of-2: card + phone both required
4. Register PQ key: Settings → Q-Day → registers ML-DSA-44 in pq-key-registry

## Step 2: Receive on the new card
- Share the Horqrux card's address (or its NDEF Solana Pay URL — tap-to-receive)
- For privacy: use a stealth address (StealthAddressService)

## Step 3: Move funds from the old wallet
- In the OLD wallet app (Tangem etc.), send to the Horqrux address
- Do it in batches; verify each on-chain
- Keep the old card as cold backup until you're confident

## Step 4: Q-Day readiness (automatic)
- Your ML-DSA-44 pubkey is already in the pq-key-registry (step 1.4)
- At SIMD-0782 cutover, submit a v2 recovery tx (scheme 0xFE) — the Horqrux
  app does this automatically when it detects the Q-Day feature gates
- No firmware update needed; the card was PQ from day one

## Why switch
| | Tangem | Horqrux |
|--|--------|---------|
| Post-quantum on card | ❌ frozen firmware | ✅ ML-DSA-44 + FN-DSA-512 |
| Firmware updates | ❌ | ✅ ML-DSA-87-signed over NFC |
| Open source | ⚠️ app only | ✅ everything |
| Threshold / anti-relay / duress | ❌ | ✅ |
| Q-Day recovery | ❌ | ✅ registered |
