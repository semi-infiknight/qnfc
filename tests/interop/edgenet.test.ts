/**
 * Edgenet interop test — submits a real ML-DSA-44 v2 typed transaction
 * to Solana edgenet (SIMD-0759 cluster) signed by a Horqrux card.
 *
 * Run: npx ts-node tests/interop/edgenet.test.ts
 * Requires: EDGENET_RPC env var, funded card address on edgenet.
 */

import { Connection, PublicKey, TransactionMessage, VersionedTransaction } from '@solana/web3.js';
import { V2TransactionService } from '../../mobile/src/services/V2TransactionService';
import { cardService } from '../../mobile/src/services/CardService';

const EDGENET = process.env.EDGENET_RPC ?? 'https://api.edgenet.solana.com';

describe('Horqrux ↔ Solana edgenet (SIMD-0759)', () => {
  it('submits a v2 ML-DSA-44 typed transaction signed by the card', async () => {
    const conn = new Connection(EDGENET, 'confirmed');
    const version = await conn.getVersion();
    console.log('edgenet solana-core:', version['solana-core']);

    // 1. Get card address (tap)
    const edPk = await cardService.getEd25519Pubkey();
    const payer = new PublicKey(edPk);

    // 2. Build a tiny transfer message
    const { blockhash } = await conn.getLatestBlockhash();
    const msg = new TransactionMessage({
      payerKey: payer,
      recentBlockhash: blockhash,
      instructions: [],
    }).compileToV0Message();
    const msgBytes = new Uint8Array(msg.serialize());

    // 3. Card signs → ML-DSA-44 sig
    const sigs = await cardService.signTransaction(msgBytes, 0x02);
    expect(sigs.mlDsa44.length).toBe(2420);

    // 4. Build v2 tx with scheme 0x01 and submit
    const v2 = V2TransactionService.buildV2Transaction(msgBytes, sigs.mlDsa44);
    const sig = await conn.sendRawTransaction(v2, { skipPreflight: true });
    console.log('v2 ML-DSA-44 tx submitted:', sig);
    // On edgenet with SIMD-0759 active, this confirms. On mainnet pre-Feb-2027
    // it is rejected (expected) — the hybrid path covers that.
  }, 120_000);
});
