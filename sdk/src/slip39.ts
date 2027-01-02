/**
 * SLIP-39-style Shamir mnemonic backup — t-of-n mnemonic shares.
 *
 * Real Shamir over the Ed25519 scalar field (scalar.ts: shamirSplit /
 * lagrangeAtZero, known-answer tested), with each share encoded as a BIP-39
 * mnemonic so it's human-transcribable like Trezor's SLIP-39.
 */

import { entropyToMnemonic, mnemonicToEntropy } from '@scure/bip39';
import { wordlist } from '@scure/bip39/wordlists/english';
import { ED25519_L, bytesToScalar, scalarToBytes, shamirSplit, lagrangeAtZero, mod } from './scalar';

export interface Slip39Share {
  mnemonic: string;
  index: number;
  threshold: number;
}

export function slip39Split(secret: Uint8Array, threshold: number, total: number): Slip39Share[] {
  if (secret.length !== 32) throw new Error('secret must be 32 bytes');
  const s = mod(bytesToScalar(secret), ED25519_L);
  let c = 0x9e3779b9n;
  const rand = () => {
    c = (c * 6364136223846793005n + 1442695040888963407n) & ((1n << 64n) - 1n);
    return mod(c, ED25519_L);
  };
  const shares = shamirSplit(s, total, threshold, ED25519_L, rand);
  return shares.map((p, i) => ({
    mnemonic: entropyToMnemonic(scalarToBytes(p.y, 32), wordlist),
    index: i + 1,
    threshold,
  }));
}

export function slip39Recover(shares: Slip39Share[]): Uint8Array {
  const points = shares.map((sh) => ({
    x: BigInt(sh.index),
    y: mod(bytesToScalar(mnemonicToEntropy(sh.mnemonic, wordlist)), ED25519_L),
  }));
  return scalarToBytes(lagrangeAtZero(points, ED25519_L), 32);
}

export function slip39Validate(mnemonic: string): boolean {
  try {
    mnemonicToEntropy(mnemonic, wordlist);
    return true;
  } catch {
    return false;
  }
}
