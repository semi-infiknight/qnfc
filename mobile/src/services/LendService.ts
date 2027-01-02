/**
 * LendService — Jup Lend (earn) integration: quotes and deposit/withdraw
 * transactions signed by the card, same state-aware flow as swaps.
 */

import { Connection, PublicKey, TransactionMessage, VersionedTransaction } from '@solana/web3.js';
import { cardService } from './CardService';
import { SolanaStateService } from './SolanaStateService';

const JUP_LEND_API = 'https://quote-api.jup.ag/v6';

export class LendService {
  constructor(private rpcUrl: string = 'https://api.mainnet-beta.solana.com') {}

  async getEarnQuote(mint: string, amount: number) {
    const res = await fetch(`${JUP_LEND_API}/lend/quote?mint=${mint}&amount=${amount}`);
    if (!res.ok) throw new Error(`Lend quote failed: ${res.status}`);
    return res.json();
  }

  async buildLendTx(userAddress: string, quote: any): Promise<Uint8Array> {
    const res = await fetch(`${JUP_LEND_API}/lend/build`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ user: userAddress, quote }),
    });
    if (!res.ok) throw new Error(`Lend build failed: ${res.status}`);
    const { tx } = await res.json();
    return Buffer.from(tx, 'base64');
  }

  async deposit(userAddress: string, mint: string, amount: number): Promise<string> {
    const quote = await this.getEarnQuote(mint, amount);
    const txBytes = await this.buildLendTx(userAddress, quote);
    const rules = await new SolanaStateService(this.rpcUrl).detectState();
    if (txBytes.length > rules.maxTxBytes) throw new Error('Lend tx exceeds network size limit');
    const sigs = await cardService.signTransaction(txBytes, 0x80);
    const tx = VersionedTransaction.deserialize(txBytes);
    tx.addSignature(new PublicKey(userAddress), sigs.ed25519);
    const conn = new Connection(this.rpcUrl, 'confirmed');
    return conn.sendRawTransaction(tx.serialize());
  }
}

export const lendService = new LendService();
