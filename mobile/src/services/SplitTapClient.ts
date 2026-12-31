/**
 * SplitTapClient — Multi-tap ML-DSA signing orchestration.
 *
 * Research: ML-DSA-44 signing on a passive NFC card exceeds a single tap's
 * energy budget. The card splits the computation into 3 stages, persisting
 * state in EEPROM between taps. The user taps the card up to 3 times.
 *
 * Flow:
 *   Tap 1 → STAGE1 (compute w = A·y, persist)
 *   Tap 2 → STAGE2 (compute challenge + response z, check bounds)
 *           → if REJECTED, loop back to tap 1
 *   Tap 3 → STAGE3 (encode and return 2420-byte signature)
 */

import nacl from 'tweetnacl';
import { nfcService } from './NfcService';
import { ApduClient, CLA, TransceiveFn } from './ApduClient';

const INS_SPLITTAP_STAGE1 = 0xb0;
const INS_SPLITTAP_STAGE2 = 0xb1;
const INS_SPLITTAP_STAGE3 = 0xb2;

const STAGE1_DONE = 0x00;
const STAGE2_RETRY = 0x01;
const STAGE2_TOO_MANY = 0xfe;

export interface SplitTapResult {
  signature: Uint8Array;
  tapsUsed: number;
  retries: number;
}

export class SplitTapClient {
  /**
   * Sign a message using split-tap ML-DSA-44. Requires multiple NFC taps.
   * Each call to this method performs ONE tap; the caller must invoke it
   * repeatedly (prompting the user to tap again) until the signature is ready.
   *
   * For a single-shot flow, use signWithSplitTap() which loops internally
   * (the NFC session stays open between taps on Android with the field held).
   */
  async signWithSplitTap(
    messageBytes: Uint8Array,
    onTapPrompt?: (stage: number, tapCount: number) => void
  ): Promise<SplitTapResult> {
    const rnd = nacl.randomBytes(32);
    let taps = 0;
    let retries = 0;
    const maxTaps = 10;

    while (taps < maxTaps) {
      taps++;
      onTapPrompt?.(1, taps);

      // Tap for stage 1 (or retry)
      const stage1Data = new Uint8Array(32 + messageBytes.length);
      stage1Data.set(rnd, 0);
      stage1Data.set(messageBytes, 32);

      const stage1Status = await this.runTap((t) => this.sendStage1(t, stage1Data));
      if (stage1Status !== STAGE1_DONE) {
        throw new Error(`Split-tap stage 1 failed: 0x${stage1Status.toString(16)}`);
      }

      // Tap for stage 2
      taps++;
      onTapPrompt?.(2, taps);
      const stage2Status = await this.runTap((t) => this.sendStage2(t));

      if (stage2Status === STAGE2_TOO_MANY) {
        throw new Error('Split-tap: too many rejection sampling retries');
      }
      if (stage2Status === STAGE2_RETRY) {
        retries++;
        continue; // loop back to stage 1
      }
      if (stage2Status !== STAGE1_DONE) {
        throw new Error(`Split-tap stage 2 failed: 0x${stage2Status.toString(16)}`);
      }

      // Tap for stage 3
      taps++;
      onTapPrompt?.(3, taps);
      const signature = await this.runTap((t) => this.sendStage3(t));

      return { signature, tapsUsed: taps, retries };
    }

    throw new Error(`Split-tap: exceeded max taps (${maxTaps})`);
  }

  private async runTap<T>(fn: (transceive: TransceiveFn) => Promise<T>): Promise<T> {
    return nfcService.withCard(async (transceive: TransceiveFn) => {
      const client = new ApduClient(transceive);
      await client.selectApplet();
      return fn(transceive);
    });
  }

  private async sendStage1(transceive: TransceiveFn, data: Uint8Array): Promise<number> {
    const apdu = new Uint8Array(5 + data.length);
    apdu[0] = CLA.PROPRIETARY;
    apdu[1] = INS_SPLITTAP_STAGE1;
    apdu[2] = 0x00;
    apdu[3] = 0x00;
    apdu[4] = data.length & 0xff;
    apdu.set(data, 5);
    const raw = await transceive(apdu);
    return raw[raw.length - 2] === 0x90 && raw[raw.length - 1] === 0x00 ? raw[0] : 0xff;
  }

  private async sendStage2(transceive: TransceiveFn): Promise<number> {
    const apdu = new Uint8Array([CLA.PROPRIETARY, INS_SPLITTAP_STAGE2, 0x00, 0x00, 0x00]);
    const raw = await transceive(apdu);
    return raw[raw.length - 2] === 0x90 && raw[raw.length - 1] === 0x00 ? raw[0] : 0xff;
  }

  private async sendStage3(transceive: TransceiveFn): Promise<Uint8Array> {
    const apdu = new Uint8Array([CLA.PROPRIETARY, INS_SPLITTAP_STAGE3, 0x00, 0x00, 0x00]);
    const raw = await transceive(apdu);
    const sw = (raw[raw.length - 2] << 8) | raw[raw.length - 1];
    if (sw !== 0x9000) throw new Error(`Stage 3 failed: ${sw.toString(16)}`);
    return raw.slice(0, raw.length - 2);
  }
}

export const splitTapClient = new SplitTapClient();
