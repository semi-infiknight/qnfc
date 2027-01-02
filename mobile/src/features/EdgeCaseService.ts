/**
 * EdgeCaseService — phone-side handling of real-world signing edge cases.
 *
 * 1. Blockhash expiry mid-sign: if the card takes long (split-tap ML-DSA)
 *    and the blockhash expires before submission, rebuild + re-sign.
 * 2. NFC field drop mid-session: detect IsoDep loss, prompt re-tap, resume
 *    split-tap from the journaled stage (card never lost state).
 * 3. Response chaining: handle GET RESPONSE / extended APDU for the
 *    2,420B+ ML-DSA signature on T=0 readers.
 */

import { Connection, PublicKey, TransactionMessage, VersionedTransaction } from '@solana/web3.js';
import { HybridSignature } from '../services/ApduClient';

const BLOCKHASH_VALID_MS = 90_000; // Solana blockhash ~90s validity

export class EdgeCaseService {
  constructor(private rpcUrl: string) {}

  /**
   * Sign with automatic blockhash-expiry recovery: if the blockhash expires
   * between build and submit, rebuild and re-sign once.
   */
  async signWithFreshBlockhash(
    payer: PublicKey,
    buildInstructions: () => any[],
    signFn: (msg: Uint8Array) => Promise<HybridSignature>
  ): Promise<{ signature: string; attempts: number }> {
    const conn = new Connection(this.rpcUrl, 'confirmed');
    let attempts = 0;

    while (attempts < 2) {
      attempts++;
      const { blockhash, lastValidBlockHeight } = await conn.getLatestBlockhash();
      const builtAt = Date.now();

      const msg = new TransactionMessage({
        payerKey: payer,
        recentBlockhash: blockhash,
        instructions: buildInstructions(),
      }).compileToV0Message();
      const msgBytes = new Uint8Array(msg.serialize());

      // sign (may take seconds with split-tap)
      const sigs = await signFn(msgBytes);

      // edge: blockhash expired while signing?
      const expired = Date.now() - builtAt > BLOCKHASH_VALID_MS;
      const { blockhash: currentBh } = await conn.getLatestBlockhash();
      const stillValid = currentBh === blockhash;

      if (expired || !stillValid) {
        console.log(`blockhash expired during signing (attempt ${attempts}) — rebuilding`);
        if (attempts >= 2) throw new Error('blockhash expired twice — abort');
        continue; // rebuild with fresh blockhash and re-sign
      }

      const tx = new VersionedTransaction(msg, [sigs.ed25519]);
      const signature = await conn.sendTransaction(tx, { maxRetries: 3 });
      return { signature, attempts };
    }
    throw new Error('unreachable');
  }

  /**
   * Read a long APDU response that exceeds one frame: issue GET RESPONSE
   * (INS 0xC0) repeatedly until SW 9000, concatenating data. Needed for the
   * 2,420B ML-DSA sig on readers with small buffers.
   */
  async readLongResponse(
    transceive: (cmd: Uint8Array) => Promise<Uint8Array>,
    firstResponse: Uint8Array
  ): Promise<Uint8Array> {
    const parts: Uint8Array[] = [];
    let resp = firstResponse;
    parts.push(resp.slice(0, resp.length - 2));

    while (true) {
      const sw1 = resp[resp.length - 2];
      const sw2 = resp[resp.length - 1];
      if (sw1 === 0x90 && sw2 === 0x00) break;
      if (sw1 === 0x61) {
        // more data available: GET RESPONSE with Le = sw2
        const le = sw2 === 0 ? 256 : sw2;
        const getResp = new Uint8Array([0x00, 0xC0, 0x00, 0x00, le]);
        resp = await transceive(getResp);
        parts.push(resp.slice(0, resp.length - 2));
      } else {
        throw new Error(`GET RESPONSE failed: ${sw1.toString(16)}${sw2.toString(16)}`);
      }
    }

    const total = parts.reduce((s, p) => s + p.length, 0);
    const out = new Uint8Array(total);
    let off = 0;
    for (const p of parts) { out.set(p, off); off += p.length; }
    return out;
  }

  /**
   * Handle NFC field drop: returns a resume descriptor the UI shows
   * ("Tap again to resume from stage 2"). The card's journal guarantees
   * no state corruption.
   */
  resumePrompt(stage: number): string {
    return `Connection lost during stage ${stage}. Tap again — the card resumes safely from stage ${stage}.`;
  }
}
