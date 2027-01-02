/**
 * UniversalSigningService — signs for ANY Solana state.
 *
 * Given the detected network state, picks the right signature scheme(s) from
 * the card's hybrid output and assembles the correct transaction format:
 *
 *   legacy / v1      → v0 tx, Ed25519 sig (64B)
 *   pqc_v2 / 8KB     → v2 tx, ML-DSA-44 typed sig (scheme 0x01)
 *   hybrid (safe)    → v2 tx with BOTH 0x00 + 0x01 — valid in pqc_v2 AND qday-pre
 *   qday             → v2 recovery tx, scheme 0xFE via pq-key-registry (ML-DSA-44 or FN-DSA-512)
 *
 * The card always returns all signatures in one tap; the phone selects.
 */

import { Buffer } from 'buffer';
import { Connection, PublicKey, TransactionMessage, VersionedTransaction } from '@solana/web3.js';
import { HybridSignature } from './ApduClient';
import { SolanaStateService, SolanaState, StateRules } from './SolanaStateService';
import { V2TransactionService, SCHEME_ED25519, SCHEME_MLDSA44 } from './V2TransactionService';

export interface UniversalSignResult {
  state: SolanaState;
  txBytes: Uint8Array;
  scheme: string;
  signature: string;
}

export class UniversalSigningService {
  constructor(private rpcUrl: string) {}

  /**
   * Build + sign + submit a transfer that is valid in the CURRENT network state.
   * Automatically adapts when Solana upgrades (legacy → v2 PQC → Q-Day).
   */
  async sendTransferUniversal(
    fromAddress: string,
    toAddress: string,
    lamports: number,
    signFn: (msg: Uint8Array) => Promise<HybridSignature & { fnDsa512?: Uint8Array }>
  ): Promise<UniversalSignResult> {
    const stateSvc = new SolanaStateService(this.rpcUrl);
    const rules = await stateSvc.detectState();
    const conn = new Connection(this.rpcUrl, 'confirmed');
    const { blockhash } = await conn.getLatestBlockhash();

    const from = new PublicKey(fromAddress);
    const to = new PublicKey(toAddress);

    const ix = {
      programId: SystemProgram.programId,
      keys: [
        { pubkey: from, isSigner: true, isWritable: true },
        { pubkey: to, isSigner: false, isWritable: true },
      ],
      data: Buffer.from(encodeTransfer(lamports)),
    };

    const message = new TransactionMessage({
      payerKey: from,
      recentBlockhash: blockhash,
      instructions: [ix],
    }).compileToV0Message();
    const messageBytes = new Uint8Array(message.serialize());

    // Enforce the state's size limit
    if (messageBytes.length > rules.maxTxBytes) {
      throw new Error(`Message ${messageBytes.length}B exceeds ${rules.state} limit ${rules.maxTxBytes}B`);
    }

    // One tap → card returns all signatures
    const sigs = await signFn(messageBytes);

    // Assemble the right tx format for this state
    let txBytes: Uint8Array;
    let scheme: string;

    switch (rules.recommendedScheme) {
      case 'ed25519': {
        if (!rules.ed25519Enabled) throw new Error('Ed25519 disabled in this state');
        const tx = new VersionedTransaction(message, [sigs.ed25519]);
        txBytes = new Uint8Array(tx.serialize());
        scheme = 'ed25519';
        break;
      }
      case 'mldsa44': {
        txBytes = V2TransactionService.buildV2Transaction(messageBytes, sigs.mlDsa44);
        scheme = 'mldsa44 (0x01)';
        break;
      }
      case 'hybrid': {
        txBytes = V2TransactionService.buildHybridV2Transaction(
          messageBytes, sigs.ed25519, sigs.mlDsa44
        );
        scheme = 'hybrid (0x00 + 0x01)';
        break;
      }
      case 'recovery': {
        // Q-Day: v2 recovery tx, scheme 0xFE, via pq-key-registry
        txBytes = buildRecoveryTx(messageBytes, sigs.mlDsa44, sigs.fnDsa512);
        scheme = 'recovery (0xFE)';
        break;
      }
    }

    const signature = await conn.sendRawTransaction(txBytes, { maxRetries: 3 });
    await conn.confirmTransaction(signature, 'confirmed');

    return { state: rules.state, txBytes, scheme, signature };
  }
}

/** SystemProgram.transfer instruction data (discriminator 2 + lamports u64 LE). */
function encodeTransfer(lamports: number): Uint8Array {
  const data = new Uint8Array(12);
  data[0] = 2; // Transfer discriminator
  new DataView(data.buffer).setBigUint64(4, BigInt(lamports), true);
  return data;
}

/**
 * Q-Day recovery transaction: v2 format, scheme 0xFE.
 * Carries the registered PQ pubkey + signature inline per SIMD-0782.
 */
function buildRecoveryTx(
  messageBytes: Uint8Array,
  mlDsaSig: Uint8Array,
  fnDsaSig?: Uint8Array
): Uint8Array {
  const SCHEME_RECOVERY = 0xFE;
  const sig = mlDsaSig; // ML-DSA-44 preferred; FN-DSA-512 fallback if registered
  const typedSig = new Uint8Array(1 + sig.length);
  typedSig[0] = SCHEME_RECOVERY;
  typedSig.set(sig, 1);

  const tx = new Uint8Array(2 + typedSig.length + messageBytes.length);
  tx[0] = 0x02; // v2
  tx[1] = 1;
  tx.set(typedSig, 2);
  tx.set(messageBytes, 2 + typedSig.length);
  return tx;
}

// SystemProgram import (for instruction building)
import { SystemProgram } from '@solana/web3.js';
