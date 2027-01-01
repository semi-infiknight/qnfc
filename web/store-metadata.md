# App Store Metadata — Horqrux

## Google Play Store

**App name:** Horqrux — Solana Card Wallet

**Short description (80 chars):**
Tap your post-quantum NFC card to sign Solana transactions.

**Full description:**
Horqrux turns a post-quantum NFC smart card into your Solana hardware wallet. Tap the card against your phone to sign — keys never leave the card's EAL6+ secure element.

Features:
• Hybrid signing: Ed25519 + ML-DSA-44 (FIPS 204) + FN-DSA-512
• Threshold 2-of-2: key split between card and phone — steal one, funds are safe
• Anti-relay protection: FWT distance bounding + nonce replay guard
• Q-Day ready: SIMD-0782 pq-key-registry + SIMD-0759 v2 transactions
• Tap-to-receive via dynamic Solana Pay NDEF
• SCP02 secure channel, biometric-gated signing

Non-custodial. Open source (MIT). Devnet by default — set your own RPC.

**Category:** Finance
**Content rating:** Everyone
**Privacy:** No data collected. See PRIVACY.md.

## Apple App Store

**App name:** Horqrux — Solana Card Wallet
**Subtitle:** Post-quantum NFC card signing

iOS supports reading the card's NDEF (Solana Pay) via Core NFC. Full APDU signing requires Apple's ISO 7816 entitlement (pending).

**Keywords:** solana, wallet, nfc, hardware, post-quantum, card, crypto, ml-dsa

## Screenshots (to capture)
1. Onboarding / tap-to-connect
2. Wallet home with address + balance
3. Signing confirmation
4. Settings (threshold, biometric, PIN)
