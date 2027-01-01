/**
 * SolanaService — Solana transaction building and submission.
 *
 * Uses @solana/web3.js to build v0 transactions, serialize the message,
 * send it to the Horqrux card for hybrid signing, then submit the signed tx.
 */

import {
  Connection,
  PublicKey,
  TransactionMessage,
  VersionedTransaction,
  Transaction,
  SystemProgram,
  LAMPORTS_PER_SOL,
} from '@solana/web3.js';
import bs58 from 'bs58';
import { HybridSignature } from './ApduClient';

export interface TransferParams {
  fromPubkey: PublicKey;
  toPubkey: PublicKey;
  lamports: number;
  rpcUrl: string;
}

export class SolanaService {
  /**
   * Build a v0 transaction message for a SOL transfer, sign it with the card,
   * and submit to the network.
   */
  async transferAndSign(
    params: TransferParams,
    signFn: (messageBytes: Uint8Array) => Promise<HybridSignature>
  ): Promise<string> {
    const connection = new Connection(params.rpcUrl, 'confirmed');

    const { blockhash } = await connection.getLatestBlockhash();

    const ix = SystemProgram.transfer({
      fromPubkey: params.fromPubkey,
      toPubkey: params.toPubkey,
      lamports: params.lamports,
    });

    const message = new TransactionMessage({
      payerKey: params.fromPubkey,
      recentBlockhash: blockhash,
      instructions: [ix],
    }).compileToV0Message();

    const messageBytes = new Uint8Array(message.serialize());

    const sigs = await signFn(messageBytes);

    const tx = new VersionedTransaction(message, [sigs.ed25519]);
    const signature = await connection.sendTransaction(tx);
    await connection.confirmTransaction(signature, 'confirmed');

    return signature;
  }

  /**
   * Build a v0 transaction message without submitting — for preview/review
   * before sending to the card.
   */
  async buildTransferMessage(params: TransferParams): Promise<{
    messageBytes: Uint8Array;
    blockhash: string;
    feeLamports: number;
  }> {
    const connection = new Connection(params.rpcUrl, 'confirmed');
    const { blockhash } = await connection.getLatestBlockhash();

    const ix = SystemProgram.transfer({
      fromPubkey: params.fromPubkey,
      toPubkey: params.toPubkey,
      lamports: params.lamports,
    });

    const message = new TransactionMessage({
      payerKey: params.fromPubkey,
      recentBlockhash: blockhash,
      instructions: [ix],
    }).compileToV0Message();

    const messageBytes = new Uint8Array(message.serialize());
    const fee = await connection.getFeeForMessage(message);

    return {
      messageBytes,
      blockhash,
      feeLamports: fee.value ?? 0,
    };
  }

  /** Encode a pubkey as base58 (Solana address format). */
  static pubkeyToBase58(pubkey: Uint8Array): string {
    return bs58.encode(pubkey);
  }

  /** Decode a base58 address to pubkey bytes. */
  static base58ToPubkey(addr: string): Uint8Array {
    return new Uint8Array(bs58.decode(addr));
  }

  static lamportsToSol(lamports: number): number {
    return lamports / LAMPORTS_PER_SOL;
  }
}

export const solanaService = new SolanaService();
