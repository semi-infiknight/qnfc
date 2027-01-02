/**
 * AfterglowService — use a Horqrux card as the Falcon-512 signer for
 * Blueshift's Afterglow validator finality sidecar.
 *
 * Research basis: blueshift-gg/afterglow (released Dec 31, 2026) — validators
 * register a Falcon-512 key in PDA ["falcon", vote] (authorized by the vote
 * account's BLS key) and sign 64-slot checkpoints with it, verified onchain.
 *
 * A Horqrux card can BE that signer: it holds the validator's FN-DSA-512
 * key in its secure element and signs the 126-byte checkpoint attestation
 * over NFC. The card's 666-byte padded signature is byte-compatible with the
 * Afterglow program's verifier (round-3 Falcon / FN-DSA format, SHAKE256
 * hash-to-point).
 *
 * Setup:
 *   1. Validator generates FN-DSA-512 keypair — private key imported INTO
 *      the Horqrux card's SE (never leaves).
 *   2. Register public key in ["falcon", vote] PDA via BLS-signed tx.
 *   3. Run this service: every 64 slots, tap card → 126-byte checkpoint sig.
 */

import { Connection, PublicKey, TransactionMessage, VersionedTransaction } from '@solana/web3.js';

export const AFTERGLOW_PROGRAM = 'Afterg1ow11111111111111111111111111111111111';

export interface Checkpoint {
  slot: number;
  blockhash: string;
  attestation: Uint8Array; // 126 bytes
}

export class AfterglowService {
  constructor(private rpcUrl: string) {}

  /**
   * Sign an Afterglow checkpoint with the card's FN-DSA-512 key.
   * The card produces a 666-byte padded Falcon signature, byte-compatible
   * with the Afterglow on-chain verifier.
   */
  async signCheckpoint(
    checkpoint: Checkpoint,
    signFnDsa: (msg: Uint8Array) => Promise<Uint8Array>
  ): Promise<{ signature: Uint8Array; slot: number }> {
    // attestation = 126-byte message the Afterglow program expects
    const sig = await signFnDsa(checkpoint.attestation);
    if (sig.length !== 666) {
      throw new Error(`Expected 666B Falcon sig, got ${sig.length}`);
    }
    return { signature: sig, slot: checkpoint.slot };
  }

  /** Derive the ["falcon", vote] PDA for a vote account. */
  static falconPda(voteAccount: PublicKey): [PublicKey, number] {
    return PublicKey.findProgramAddressSync(
      [Buffer.from('falcon'), voteAccount.toBuffer()],
      new PublicKey(AFTERGLOW_PROGRAM)
    );
  }

  /** Build the registration instruction (BLS-signed by vote account key). */
  static buildRegisterIx(voteAccount: PublicKey, falconPk: Uint8Array) {
    const [pda] = AfterglowService.falconPda(voteAccount);
    return {
      programId: new PublicKey(AFTERGLOW_PROGRAM),
      keys: [
        { pubkey: voteAccount, isSigner: true, isWritable: false },
        { pubkey: pda, isSigner: false, isWritable: true },
      ],
      data: Buffer.concat([Buffer.from([0x01]), Buffer.from(falconPk)]), // register = ix 0x01
    };
  }
}
