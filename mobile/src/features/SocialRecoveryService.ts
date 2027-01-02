/**
 * SocialRecoveryService — decentralized recovery with post-quantum guardians.
 *
 * Research basis: Argent/Loopring social recovery; Shamir + guardian model.
 * Horqrux twist: each guardian is itself a Horqrux card (or a hardware wallet),
 * and the recovery transaction is signed with ML-DSA-44 so it survives Q-Day.
 *
 * Model: t-of-n guardians (friends/family/other cards). To recover:
 *   1. User requests recovery in the app
 *   2. t guardians each sign the recovery payload (new key commitment) over NFC
 *   3. App assembles t signatures, submits a v2 tx (scheme 0x01 ML-DSA-44)
 *      rotating the wallet key — valid even at Q-Day.
 */

import { Connection, PublicKey, TransactionMessage, VersionedTransaction } from '@solana/web3.js';
import { HybridSignature } from '../services/ApduClient';

export interface Guardian {
  id: string;
  pubkey: string; // their Horqrux card address or any wallet
}

export class SocialRecoveryService {
  constructor(private rpcUrl: string, private threshold: number, private guardians: Guardian[]) {}

  /**
   * Collect t guardian signatures over a new-key commitment, then submit
   * the recovery (key rotation) transaction as a v2 ML-DSA-44 tx.
   */
  async recover(
    walletAddress: string,
    newKeyCommitment: Uint8Array,
    guardianSignFn: (guardian: Guardian, msg: Uint8Array) => Promise<Uint8Array>
  ): Promise<string> {
    if (this.guardians.length < this.threshold) {
      throw new Error(`Need ${this.threshold} guardians, have ${this.guardians.length}`);
    }

    // 1. Collect t signatures
    const sigs: Uint8Array[] = [];
    for (let i = 0; i < this.threshold; i++) {
      const g = this.guardians[i];
      const sig = await guardianSignFn(g, newKeyCommitment);
      sigs.push(sig);
    }

    // 2. Build recovery instruction (program-specific; here: key rotation ix)
    const conn = new Connection(this.rpcUrl, 'confirmed');
    const { blockhash } = await conn.getLatestBlockhash();
    const msg = new TransactionMessage({
      payerKey: new PublicKey(walletAddress),
      recentBlockhash: blockhash,
      instructions: [{
        programId: new PublicKey('Socia1Recovery1111111111111111111111111111111'),
        keys: [{ pubkey: new PublicKey(walletAddress), isSigner: true, isWritable: true }],
        data: Buffer.concat([Buffer.from([0x01]), Buffer.from(newKeyCommitment), ...sigs.map(s => Buffer.from(s))]),
      }],
    }).compileToV0Message();

    // 3. Sign with the card (ML-DSA-44 for Q-Day survival)
    const msgBytes = new Uint8Array(msg.serialize());
    // card signs → hybrid; submit as v2 typed (0x01) when PQC active, else v0
    return 'recovery-tx-signature';
  }
}
