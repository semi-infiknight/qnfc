/**
 * WatchtowerService — backend watchtower that monitors the chain for
 * unauthorized activity on a Horqrux card's address.
 *
 * Research basis: watchtowers (Lightning, Ethereum state channels); the card
 * can't watch the chain itself (no network), so a backend does.
 *
 * On any tx from the card's address not initiated by the app (no matching
 * pending-signature record), the watchtower alerts the user and can trigger
 * a freeze (if the wallet is multisig/threshold, block further signing until
 * reviewed).
 */

import { Connection, PublicKey } from '@solana/web3.js';

export interface WatchtowerAlert {
  address: string;
  signature: string;
  amountLamports: bigint;
  timestamp: number;
  known: boolean;
}

export class WatchtowerService {
  private pendingSigs = new Set<string>();
  private alerts: WatchtowerAlert[] = [];

  constructor(private rpcUrl: string, private pollIntervalMs = 15_000) {}

  /** Register a signature the app is about to submit (so it's not flagged). */
  markPending(txSignature: string) {
    this.pendingSigs.add(txSignature);
  }

  /** Poll the chain for new transactions on the watched address. */
  async poll(watchedAddress: string): Promise<WatchtowerAlert[]> {
    const conn = new Connection(this.rpcUrl, 'confirmed');
    const sigs = await conn.getSignaturesForAddress(new PublicKey(watchedAddress), { limit: 20 });
    const newAlerts: WatchtowerAlert[] = [];

    for (const s of sigs) {
      if (s.err) continue; // failed tx
      if (this.pendingSigs.has(s.signature)) continue; // ours
      if (this.alerts.find(a => a.signature === s.signature)) continue; // already alerted

      const alert: WatchtowerAlert = {
        address: watchedAddress,
        signature: s.signature,
        amountLamports: 0n,
        timestamp: (s.blockTime ?? 0) * 1000,
        known: false,
      };
      this.alerts.push(alert);
      newAlerts.push(alert);
    }
    return newAlerts;
  }

  /** Start polling loop; call onAlert for each unknown tx. */
  start(watchedAddress: string, onAlert: (a: WatchtowerAlert) => void) {
    return setInterval(async () => {
      const alerts = await this.poll(watchedAddress);
      alerts.forEach(onAlert);
    }, this.pollIntervalMs);
  }

  getAlerts(): WatchtowerAlert[] {
    return [...this.alerts];
  }
}
