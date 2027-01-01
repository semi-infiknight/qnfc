/**
 * V2TransactionService — SIMD-0759 v2 typed transaction support.
 *
 * Research basis: SIMD-0759 (accepted Dec 2026) introduces v2 transactions
 * with typed signatures. Scheme byte 0x01 = ML-DSA-44 (2,420-byte sig).
 *
 * v2 transaction format:
 *   [version_prefix(1B: 0x02) | num_signatures(1B) | typed_signatures... | message]
 *
 * Typed signature: [scheme_id(1B) | signature_bytes]
 *   scheme 0x00 = Ed25519 (64B sig, 65B total)
 *   scheme 0x01 = ML-DSA-44 (2,420B sig, 2,421B total)
 *
 * The Horqrux card produces both signatures. For v2 PQC transactions, the phone
 * uses the ML-DSA-44 typed signature. This is the Q-Day ready path.
 */

import {
  Connection,
  PublicKey,
  TransactionMessage,
  VersionedTransaction,
} from '@solana/web3.js';
import { HybridSignature } from './ApduClient';

export const SCHEME_ED25519 = 0x00;
export const SCHEME_MLDSA44 = 0x01;
export const TX_VERSION_V2 = 0x02;

export interface V2SignParams {
  payerPubkey: PublicKey;
  rpcUrl: string;
  instructions: any[];
}

export class V2TransactionService {
  /**
   * Encode a typed signature: [scheme_id(1B) | sig_bytes].
   */
  static encodeTypedSignature(schemeId: number, signature: Uint8Array): Uint8Array {
    const out = new Uint8Array(1 + signature.length);
    out[0] = schemeId;
    out.set(signature, 1);
    return out;
  }

  /**
   * Build a v2 transaction with an ML-DSA-44 typed signature.
   *
   * Serialized v2 tx:
   *   [0x02 | num_sigs(1B) | typed_sig(s) | v0_message_bytes]
   */
  static buildV2Transaction(
    messageBytes: Uint8Array,
    mlDsaSignature: Uint8Array
  ): Uint8Array {
    const typedSig = this.encodeTypedSignature(SCHEME_MLDSA44, mlDsaSignature);

    const tx = new Uint8Array(2 + typedSig.length + messageBytes.length);
    tx[0] = TX_VERSION_V2;
    tx[1] = 1; // one signature
    tx.set(typedSig, 2);
    tx.set(messageBytes, 2 + typedSig.length);

    return tx;
  }

  /**
   * Build and submit a v2 transaction signed with ML-DSA-44 (post-quantum).
   * This is the Q-Day ready transaction path.
   */
  async sendV2PqTransaction(
    params: V2SignParams,
    signFn: (messageBytes: Uint8Array) => Promise<HybridSignature>
  ): Promise<string> {
    const connection = new Connection(params.rpcUrl, 'confirmed');
    const { blockhash } = await connection.getLatestBlockhash();

    const message = new TransactionMessage({
      payerKey: params.payerPubkey,
      recentBlockhash: blockhash,
      instructions: params.instructions,
    }).compileToV0Message();

    const messageBytes = new Uint8Array(message.serialize());
    const sigs = await signFn(messageBytes);

    // Build v2 transaction with ML-DSA-44 typed signature
    const v2TxBytes = V2TransactionService.buildV2Transaction(
      messageBytes,
      sigs.mlDsa44
    );

    const signature = await connection.sendRawTransaction(v2TxBytes, {
      skipPreflight: false,
      maxRetries: 3,
    });
    await connection.confirmTransaction(signature, 'confirmed');

    return signature;
  }

  /**
   * Build a hybrid v2 transaction with BOTH Ed25519 and ML-DSA-44 signatures.
   * Defense in depth: valid under both classical and post-quantum verification.
   */
  static buildHybridV2Transaction(
    messageBytes: Uint8Array,
    ed25519Sig: Uint8Array,
    mlDsaSig: Uint8Array
  ): Uint8Array {
    const edTyped = this.encodeTypedSignature(SCHEME_ED25519, ed25519Sig);
    const mlTyped = this.encodeTypedSignature(SCHEME_MLDSA44, mlDsaSig);

    const tx = new Uint8Array(2 + edTyped.length + mlTyped.length + messageBytes.length);
    tx[0] = TX_VERSION_V2;
    tx[1] = 2; // two signatures
    tx.set(edTyped, 2);
    tx.set(mlTyped, 2 + edTyped.length);
    tx.set(messageBytes, 2 + edTyped.length + mlTyped.length);

    return tx;
  }
}

export const v2TransactionService = new V2TransactionService();
