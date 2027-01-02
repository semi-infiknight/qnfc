/**
 * X402Service — x402 (HTTP 402) micropayments on Solana: pay-per-request API
 * access paid in USDC. fetchWithPayment() handles the 402 challenge:
 * parse → build SPL transfer to payTo → sign with the card → retry with the
 * X-PAYMENT header.
 */

import {
  Connection,
  PublicKey,
  TransactionMessage,
  VersionedTransaction,
  MessageV0,
} from '@solana/web3.js';
import { isX402Response, parseX402Challenge, encodeX402Payment, X402Challenge } from '../../../sdk/src/stacks';
import { cardService } from './CardService';

const USDC_MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const TOKEN_PROGRAM_ID = new PublicKey('TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA');
const ATA_PROGRAM_ID = new PublicKey('ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL');

export class X402Service {
  constructor(private rpcUrl: string = 'https://api.mainnet-beta.solana.com') {}

  private async ata(owner: PublicKey, mint: PublicKey): Promise<PublicKey> {
    const [addr] = await PublicKey.findProgramAddress(
      [owner.toBuffer(), TOKEN_PROGRAM_ID.toBuffer(), mint.toBuffer()],
      ATA_PROGRAM_ID
    );
    return addr;
  }

  async buildPaymentMessage(payerAddress: string, challenge: X402Challenge): Promise<MessageV0> {
    const payer = new PublicKey(payerAddress);
    const payTo = new PublicKey(challenge.payTo);
    const mint = new PublicKey(challenge.asset || USDC_MINT);
    const source = await this.ata(payer, mint);
    const dest = await this.ata(payTo, mint);
    const amountBuf = Buffer.alloc(8);
    amountBuf.writeBigUInt64LE(BigInt(challenge.maxAmountRequired));
    const ix = {
      programId: TOKEN_PROGRAM_ID,
      keys: [
        { pubkey: source, isSigner: false, isWritable: true },
        { pubkey: dest, isSigner: false, isWritable: true },
        { pubkey: payer, isSigner: true, isWritable: false },
      ],
      data: Buffer.concat([Buffer.from([1]), amountBuf]),
    };
    const conn = new Connection(this.rpcUrl, 'confirmed');
    const { blockhash } = await conn.getLatestBlockhash();
    return new TransactionMessage({ payerKey: payer, recentBlockhash: blockhash, instructions: [ix] }).compileToV0Message();
  }

  async payChallenge(payerAddress: string, challenge: X402Challenge): Promise<string> {
    const message = await this.buildPaymentMessage(payerAddress, challenge);
    const sigs = await cardService.signTransaction(new Uint8Array(message.serialize()), 0x80);
    const tx = new VersionedTransaction(message, [sigs.ed25519]);
    const conn = new Connection(this.rpcUrl, 'confirmed');
    return conn.sendRawTransaction(tx.serialize());
  }

  async fetchWithPayment(url: string, payerAddress: string, init: RequestInit = {}): Promise<Response> {
    const res = await fetch(url, init);
    if (!isX402Response(res.status)) return res;
    const headers: Record<string, string> = {};
    res.headers.forEach((v: string, k: string) => (headers[k.toLowerCase()] = v));
    const body = await res.clone().json().catch(() => null);
    const challenge = parseX402Challenge(headers, body);
    if (!challenge) throw new Error('402 without a parseable x402 challenge');
    const txSignature = await this.payChallenge(payerAddress, challenge);
    const payment = encodeX402Payment({ scheme: challenge.scheme, network: challenge.network, txSignature, payer: payerAddress });
    return fetch(url, { ...init, headers: { ...(init.headers as Record<string, string> ?? {}), 'X-PAYMENT': payment } });
  }
}

export const x402Service = new X402Service();
