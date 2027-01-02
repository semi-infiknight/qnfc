/**
 * ExplorerService — cluster-aware links and history via Solscan/SolanaFM/
 * explorer.solana.com, so anything the card signs can be verified publicly.
 */

import { Cluster, EXPLORERS, explorerTxUrl, explorerAddressUrl } from '../../../sdk/src/stacks';

export class ExplorerService {
  constructor(private cluster: Cluster = 'mainnet') {}

  explorers() {
    return EXPLORERS[this.cluster];
  }

  txUrl(signature: string): string {
    return explorerTxUrl(signature, this.cluster);
  }

  addressUrl(address: string): string {
    return explorerAddressUrl(address, this.cluster);
  }

  async getHistory(address: string, limit = 20): Promise<{ signature: string; slot: number; err: unknown }[]> {
    const base = EXPLORERS[this.cluster][0].base;
    const res = await fetch(`${base}/api/v2/account/transactions?address=${address}&limit=${limit}`);
    if (!res.ok) throw new Error(`Explorer error ${res.status}`);
    const json = await res.json();
    return (json.data ?? []).map((tx: { signature: string; slot: number; err: unknown }) => ({
      signature: tx.signature,
      slot: tx.slot,
      err: tx.err,
    }));
  }
}

export const explorerService = new ExplorerService();
