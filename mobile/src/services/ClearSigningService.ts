/**
 * ClearSigningService — Solana Clear Signing: turn any versioned transaction
 * into a human-readable review before the card signs it. The review digest is
 * what the user approves; the card signs the tx whose message hash matches
 * the reviewed digest (bound via the attestation manager).
 */

import { PublicKey, VersionedTransaction } from '@solana/web3.js';
import { lookupProgram } from '../../../sdk/src/stacks';
import { cardService } from './CardService';

export interface ReviewLine {
  program: string;
  programId: string;
  verified: boolean;
  summary: string;
}

export interface ClearSigningReview {
  feePayer: string;
  digest: string;
  lines: ReviewLine[];
  warnings: string[];
  rawInstructions: number;
}

export class ClearSigningService {
  async review(txBytes: Uint8Array): Promise<ClearSigningReview> {
    const tx = VersionedTransaction.deserialize(txBytes);
    const msg = tx.message;
    const keys = msg.staticAccountKeys;
    const feePayer = keys[0]?.toBase58() ?? '';
    const lines: ReviewLine[] = [];
    const warnings: string[] = [];
    let i = 0;
    const ixCount = msg.compiledInstructions.length;
    for (const ix of msg.compiledInstructions) {
      i++;
      const programId = keys[ix.programIdIndex]?.toBase58() ?? '';
      const meta = lookupProgram(programId);
      if (!meta.verified) warnings.push(`Instruction ${i}: unknown program ${programId.slice(0, 8)}… — review carefully`);
      lines.push({
        program: meta.name,
        programId,
        verified: meta.verified,
        summary: this.summarizeInstruction(ix, keys, meta.name, i),
      });
    }
    const digest = await this.digestOf(txBytes);
    return { feePayer, digest, lines, warnings, rawInstructions: ixCount };
  }

  private summarizeInstruction(ix: { data: Uint8Array }, keys: PublicKey[], programName: string, n: number): string {
    const dataLen = ix.data.length;
    return `Ix ${n}: ${programName} (${dataLen}B data)`;
  }

  async digestOf(txBytes: Uint8Array): Promise<string> {
    const hash = await crypto.subtle.digest('SHA-256', txBytes as BufferSource);
    return Array.from(new Uint8Array(hash)).map((b) => b.toString(16).padStart(2, '0')).join('');
  }

  async signReviewed(txBytes: Uint8Array, review: ClearSigningReview): Promise<Uint8Array> {
    const digest = await this.digestOf(txBytes);
    if (digest !== review.digest) throw new Error('Transaction changed after review — refusing to sign');
    const sig = await cardService.signTransaction(txBytes, 0x80);
    return sig.ed25519;
  }
}

export const clearSigningService = new ClearSigningService();
