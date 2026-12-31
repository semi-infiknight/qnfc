/**
 * RelayGuardClient — Phone-side anti-relay defense.
 *
 * Research basis:
 *   - Hancke & Kuhn 2011: practical relay attack on ISO 14443
 *   - Chothia et al. FC 2015: relay cost bounding via FWT
 *   - Radu et al. IEEE S&P 2022: practical EMV relay protection
 *
 * Defense: measure round-trip time (RTT) for each APDU during a signing
 * session. A relay adds network latency (≥1ms per hop). If any RTT exceeds
 * the threshold (5ms), abort the session and alert the user.
 *
 * Additionally, fetch a challenge nonce from the card and require it to be
 * echoed in the signing request — prevents replay of captured sessions.
 */

import { nfcService } from './NfcService';
import { ApduClient, CLA, TransceiveFn } from './ApduClient';

const INS_CHALLENGE = 0x90;
const MAX_RTT_MS = 5;
const MAX_RTT_MICROS = MAX_RTT_MS * 1000;

export interface RttMeasurement {
  command: string;
  rttMicros: number;
  relaySuspected: boolean;
}

export class RelayGuardClient {
  private measurements: RttMeasurement[] = [];
  private challenge: Uint8Array | null = null;

  /**
   * Transceive wrapper that measures RTT and checks for relay.
   * Throws if relay is suspected.
   */
  async guardedTransceive(
    transceive: TransceiveFn,
    command: Uint8Array,
    label: string
  ): Promise<Uint8Array> {
    const start = performance.now();
    const response = await transceive(command);
    const rttMicros = (performance.now() - start) * 1000;

    const relaySuspected = rttMicros > MAX_RTT_MICROS;
    this.measurements.push({ command: label, rttMicros, relaySuspected });

    if (relaySuspected) {
      throw new Error(
        `RELAY ATTACK SUSPECTED: ${label} took ${rttMicros.toFixed(0)}µs ` +
        `(threshold ${MAX_RTT_MICROS}µs). Session aborted.`
      );
    }

    return response;
  }

  /** Fetch a challenge nonce from the card. */
  async fetchChallenge(): Promise<Uint8Array> {
    const result = await nfcService.withCard(async (transceive: TransceiveFn) => {
      const client = new ApduClient(transceive);
      await client.selectApplet();
      const apdu = new Uint8Array([CLA.PROPRIETARY, INS_CHALLENGE, 0x00, 0x00, 0x00]);
      const raw = await transceive(apdu);
      const sw = (raw[raw.length - 2] << 8) | raw[raw.length - 1];
      if (sw !== 0x9000) throw new Error(`CHALLENGE failed: ${sw.toString(16)}`);
      return raw.slice(0, raw.length - 2);
    });
    this.challenge = result;
    return result;
  }

  getChallenge(): Uint8Array | null {
    return this.challenge;
  }

  getMeasurements(): RttMeasurement[] {
    return [...this.measurements];
  }

  /** Check if any measurement exceeded the relay threshold. */
  anyRelaySuspected(): boolean {
    return this.measurements.some((m) => m.relaySuspected);
  }

  /** Average RTT across all measurements (for diagnostics). */
  averageRttMicros(): number {
    if (this.measurements.length === 0) return 0;
    return this.measurements.reduce((s, m) => s + m.rttMicros, 0) / this.measurements.length;
  }

  reset() {
    this.measurements = [];
    this.challenge = null;
  }
}

export const relayGuardClient = new RelayGuardClient();
