# Privacy Policy — Horqrux

Effective: January 1, 2027

## What we collect

**Nothing.** Horqrux is a non-custodial hardware wallet. The mobile app:

- Does NOT collect, store, or transmit your private keys (they never leave the card)
- Does NOT track your transactions, balances, or addresses
- Does NOT use analytics, ads, or third-party SDKs
- Connects to a Solana RPC endpoint (default: public devnet/mainnet) only to read balances and submit transactions you approve

## What the card stores

- Ed25519 / ML-DSA-44 / FN-DSA-512 keypairs (in the secure element, non-exportable)
- PIN hash (salted SHA-256)
- Card UID + attestation data
- Optional: Solana Pay URL in NDEF

All data stays on the card. Factory provisioning records the card UID +
attestation public key only — no personal data.

## Your choices

- Use your own RPC endpoint via `EXPO_PUBLIC_RPC_URL`
- Factory reset the card to wipe all keys
- The source is MIT-licensed — audit it yourself

## Contact

privacy@horqrux.dev
