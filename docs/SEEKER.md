# Solana Seeker integration

Horqrux is the post-quantum cold signer for the **Solana Seeker** phone:
the Seeker's Seed Vault holds the hot key; the Horqrux card holds the
PQC signing key. One tap on the Seeker's NFC reader signs with the card.

## Integration points (`mobile/src/features/SeekerService.ts`)

- **MWA (Mobile Wallet Adapter)**: `MWA_METADATA` registers Horqrux as a
  signer option in Seeker dApps (chains solana:mainnet/devnet, features
  signAndSendTransaction / signTransaction / signMessage / signIn).
  dApp prepares the tx → card signs on tap (hybrid Ed25519+ML-DSA-44) →
  phone broadcasts (`mwaSignAndSendTransaction`).
- **Pairing with Seed Vault attestation**: card signs a pairing challenge
  (tap) AND the Seed Vault key's Android key-attestation cert chain is
  verified — key attestation extension OID `1.3.6.1.4.1.11129.2.1.17`,
  challenge match, Google attestation root (`verifySeedVaultAttestation`).
- **Genesis NFT detection**: DAS `getAssetsByOwner` scan for the Seeker
  Genesis token → Seeker-only perks.
- **High-value routing**: above a SOL threshold, signing always goes to
  the card, never the Seed Vault (`signHighValue`).

## Tests

`mobile/tests/seeker.test.ts`: MWA metadata, attestation accept/reject
(challenge mismatch), pairing, high-value routing.
