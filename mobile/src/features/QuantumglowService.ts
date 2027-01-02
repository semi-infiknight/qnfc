/**
 * QuantumglowService — SIMD-0772 post-quantum finality: the Horqrux card
 * holds the validator's PQ vote key and signs finality votes / checkpoints in
 * both PQ eras:
 *   - Afterglow (Dec 2026): Falcon-512 checkpoints in PDA ["falcon", vote]
 *   - Quantumglow (SIMD-0772): PQ finality-gadget votes signed with ML-DSA-87
 * The same card key signs both; the scheme byte selects the format.
 */

import { PublicKey } from '@solana/web3.js';
import { cardService } from '../services/CardService';

export const QUANTUMGLOW_VOTE_PROGRAM = 'QG1ow1111111111111111111111111111111111111';
export const AFTERGLOW_PROGRAM = 'Afterg1ow11111111111111111111111111111111111';

export type PqEra = 'afterglow' | 'quantumglow';

export interface FinalityVote {
  slot: bigint;
  blockhash: string;
  era: PqEra;
  signature: Uint8Array;
  scheme: number;
}

export class QuantumglowService {
  /** Build + card-sign a finality vote for the current PQ era. */
  async signVote(slot: bigint, blockhash: string, era: PqEra = 'quantumglow'): Promise<FinalityVote> {
    const msg = new TextEncoder().encode(
      `HORQRUX-FINALITY-v1|${era}|${slot.toString()}|${blockhash}`
    );
    const sigs = await cardService.signTransaction(msg, 0x80);
    return {
      slot,
      blockhash,
      era,
      signature: era === 'afterglow' ? sigs.ed25519 : sigs.mlDsa44,
      scheme: era === 'afterglow' ? 0x00 : 0x02,
    };
  }

  /** PDA for a validator's checkpoint under a PQ program. */
  async checkpointPda(voteAccount: string, program: string): Promise<PublicKey> {
    const [pda] = await PublicKey.findProgramAddress(
      [new TextEncoder().encode('falcon'), new PublicKey(voteAccount).toBuffer()],
      new PublicKey(program)
    );
    return pda;
  }
}

export const quantumglowService = new QuantumglowService();
