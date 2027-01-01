# @horqrux/sdk

Horqrux SDK — sign Solana transactions with a post-quantum NFC smart card from any app. The open-source equivalent of the Tangem SDK.

## Install

```bash
npm install @horqrux/sdk
# peer: npm install react-native-nfc-manager
```

## Usage

```typescript
import { HorqruxCard } from '@horqrux/sdk';

const card = new HorqruxCard();

// 1. Tap card → get Solana address
const address = await card.getAddress();

// 2. Verify PIN
await card.verifyPin('1234');

// 3. Build a Solana transaction, sign it with the card
import { TransactionMessage, PublicKey, SystemProgram } from '@solana/web3.js';
const msg = new TransactionMessage({
  payerKey: new PublicKey(address),
  recentBlockhash: blockhash,
  instructions: [SystemProgram.transfer({ fromPubkey: new PublicKey(address), toPubkey: recipient, lamports })],
}).compileToV0Message();

const sigs = await card.signTransaction(new Uint8Array(msg.serialize()));
// sigs.ed25519 → use in v0 tx today
// sigs.mlDsa44 → use in v2 tx when SIMD-0759 activates
```

## API

| Method | Description |
|--------|-------------|
| `getInfo()` | Card version, UID, supported schemes |
| `getAddress()` | Ed25519 pubkey as base58 Solana address |
| `verifyPin(pin)` | Unlock signing |
| `generateKeys()` | First-time on-card key generation |
| `signTransaction(msg)` | Hybrid Ed25519 + ML-DSA-44 signing |
| `signThreshold(msg, share)` | 2-of-2 threshold signing |

## License

MIT
