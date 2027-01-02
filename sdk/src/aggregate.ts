/**
 * FRONTIER WAVE 13 — PQ aggregation, phone/SDK side.
 *
 * Mirrors the on-chain verifier (program/src/lib.rs instruction 2/3):
 * batch-aggregated ML-DSA-44 verification via random linear combination, and
 * the Dovetail-style SNARK proof envelope (Groth16/BN254) whose on-chain
 * verification runs through the alt_bn128 pairing precompile.
 */

import { sha256 } from '@noble/hashes/sha256';
import { batchCoefficients, type BatchItem } from './pqbatch';

export interface AggregatedProof {
  scheme: 'groth16-bn254';
  vkHash: Uint8Array;
  piA: Uint8Array;
  piB: Uint8Array;
  piC: Uint8Array;
  publicInputs: Uint8Array[];
}

/** Encode an aggregated batch for the verifier program (instruction 2). */
export function encodeBatchInstruction(items: BatchItem[]): Uint8Array {
  const parts: number[] = [2, items.length];
  for (const it of items) {
    parts.push(...it.pubkey);
    const ml = it.message.length;
    parts.push(ml & 0xff, (ml >> 8) & 0xff, ...it.message, ...it.signature);
  }
  return new Uint8Array(parts);
}

/** Encode a SNARK aggregation proof for instruction 3. */
export function encodeSnarkInstruction(vk: Uint8Array, proof: AggregatedProof): Uint8Array {
  const vkLen = vk.length;
  const inputsLen = proof.publicInputs.length;
  const total = 1 + 2 + vkLen + 64 + 128 + 64 + 2 + inputsLen * 32;
  const out = new Uint8Array(total);
  let o = 0;
  out[o++] = 3;
  out[o++] = vkLen & 0xff;
  out[o++] = (vkLen >> 8) & 0xff;
  out.set(vk, o);
  o += vkLen;
  out.set(proof.piA, o);
  o += 64;
  out.set(proof.piB, o);
  o += 128;
  out.set(proof.piC, o);
  o += 64;
  out[o++] = inputsLen & 0xff;
  out[o++] = (inputsLen >> 8) & 0xff;
  for (const inp of proof.publicInputs) out.set(inp, o), (o += 32);
  return out;
}

/** Aggregate N items into batched coefficients (same math as card BatchMlDsaVerify). */
export function aggregateBatch(items: BatchItem[], nonce: Uint8Array): Uint8Array[] {
  return batchCoefficients(items, nonce);
}

export function aggregateInputHash(items: BatchItem[], nonce: Uint8Array): Uint8Array {
  const coeffs = aggregateBatch(items, nonce);
  const body = new Uint8Array(coeffs.reduce((n, c) => n + c.length, 0));
  let o = 0;
  for (const c of coeffs) {
    body.set(c, o);
    o += c.length;
  }
  return new Uint8Array(sha256(body));
}
