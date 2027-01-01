# Solana Integration Guide

## Overview

Horqrux signs Solana transactions using a hybrid Ed25519 + ML-DSA-44 approach. This document explains how transactions flow from the phone app through the card and onto the Solana network.

## Transaction Formats

### v0 Transactions (current, Ed25519)

```
VersionedTransaction {
  signatures: [ed25519_sig(64B)],
  message: VersionedMessageV0 {
    header, accountKeys, recentBlockhash, instructions
  }
}
```

- Max size: 1,232 bytes (legacy) / 1,664 bytes (with address lookup tables)
- Signature: 64-byte Ed25519 over the serialized message

### v2 Transactions (SIMD-0759, post-quantum)

```
VersionedTransaction {
  signatures: [typed_signature],
  message: VersionedMessageV2 {
    header, accountKeys, recentBlockhash, instructions,
    addressTableLookups
  }
}
```

Typed signature format:
- Scheme byte `0x00` = Ed25519 (65 bytes: 1 scheme + 64 sig)
- Scheme byte `0x01` = ML-DSA-44 (2,421 bytes: 1 scheme + 2,420 sig)

## Signing Flow

```typescript
import { cardService } from './services/CardService';
import { solanaService } from './services/SolanaService';

// 1. Get card's Ed25519 pubkey → derive Solana address
const edPk = await cardService.getEd25519Pubkey();
const address = SolanaService.pubkeyToBase58(edPk);

// 2. Build transaction
const { messageBytes } = await solanaService.buildTransferMessage({
  fromPubkey: new PublicKey(address),
  toPubkey: recipientPubkey,
  lamports: amount * LAMPORTS_PER_SOL,
  rpcUrl: 'https://api.devnet.solana.com',
});

// 3. Sign with card (tap phone to card)
const sigs = await cardService.signTransaction(messageBytes, 0x80);
// sigs.ed25519 → 64-byte Ed25519 signature
// sigs.mlDsa44 → 2,420-byte ML-DSA-44 signature (for future v2 txs)

// 4. Submit v0 transaction with Ed25519 sig
const tx = new VersionedTransaction(message, [sigs.ed25519]);
const signature = await connection.sendTransaction(tx);
```

## ML-DSA-44 on Solana (SIMD-0759)

When Solana activates post-quantum signatures:

1. The ML-DSA-44 public key (1,312 bytes) is registered as the account's PQC key
2. v2 transactions are signed with the ML-DSA-44 typed signature (scheme `0x01`)
3. The card already has the ML-DSA keypair — no firmware update needed
4. Verification cost: ~2,500 CU per ML-DSA-44 signature

## Devnet Testing

```bash
# Airdrop devnet SOL to card address
solana airdrop 1 <CARD_ADDRESS> --url devnet

# Or use the faucet: https://faucet.solana.com
```

## Key Sizes Reference

| Scheme | Public Key | Signature | Use |
|--------|-----------|-----------|-----|
| Ed25519 | 32 B | 64 B | Solana v0 (current) |
| ML-DSA-44 | 1,312 B | 2,420 B | Solana v2 (SIMD-0759, PQC) |
| ML-DSA-65 | 1,952 B | 3,309 B | Higher security (NIST Cat 3) |
