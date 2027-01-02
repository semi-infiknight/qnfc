/**
 * SnsService — Solana Name Service (.sol) resolution, the Unruggable-native
 * naming integration: hashed-name derivation per SNS spec, so any .sol domain
 * resolves to its owner address without a centralized API.
 */

import { Connection, PublicKey } from '@solana/web3.js';

const SNS_PROGRAM_ID = new PublicKey('namesLPneVptA9Z5rqUDD9tMTWEJwofgaYwp8cawRkX');
const SNS_PREFIX = 'SPL Name Service';

export async function hashName(name: string): Promise<Uint8Array> {
  const clean = name.toLowerCase().replace(/\.sol$/, '');
  const input = new TextEncoder().encode(SNS_PREFIX + clean);
  const hash = await crypto.subtle.digest('SHA-256', input);
  return new Uint8Array(hash);
}

export async function deriveRecordAddress(name: string): Promise<PublicKey> {
  const hashed = await hashName(name.toLowerCase().replace(/\.sol$/, ''));
  const [addr] = await PublicKey.findProgramAddress(
    [hashed, new Uint8Array(32), SNS_PROGRAM_ID.toBuffer()],
    SNS_PROGRAM_ID
  );
  return addr;
}

export class SnsService {
  constructor(private rpcUrl: string = 'https://api.mainnet-beta.solana.com') {}

  async resolve(domain: string): Promise<string | null> {
    const clean = domain.toLowerCase().replace(/\.sol$/, '');
    if (!/^[a-z0-9-]+$/.test(clean)) return null;
    const record = await deriveRecordAddress(domain);
    const conn = new Connection(this.rpcUrl, 'confirmed');
    const info = await conn.getAccountInfo(record);
    if (!info || !info.data) return null;
    return new PublicKey(info.data.slice(32, 64)).toBase58();
  }

  async reverseLookup(address: string): Promise<string | null> {
    const conn = new Connection(this.rpcUrl, 'confirmed');
    const pk = new PublicKey(address);
    const accounts = await conn.getProgramAccounts(SNS_PROGRAM_ID, {
      filters: [{ memcmp: { offset: 32, bytes: pk.toBase58() } }, { dataSize: 96 }],
    });
    if (accounts.length === 0) return null;
    const nameData = accounts[0].account.data.slice(96);
    return new TextDecoder().decode(nameData).replace(/\0.*$/s, '') + '.sol';
  }
}

export const snsService = new SnsService();
