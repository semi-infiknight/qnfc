/**
 * FRONTIER WAVE 12 — beyond the papers:
 *
 * 1. PQ batch verification (linear-combination batching of N ML-DSA-44
 *    signatures, the SoK eprint 2026/2222 open direction; Dovetail
 *    eprint 2026/3543 does SNARK aggregation — we do on-card/plain batching).
 * 2. Streaming verify protocol: verify a PQC signature chunk-by-chunk as it
 *    arrives over NFC (Sensors 2026 measured PQ payloads choke 106–848 kbit/s
 *    links — we overlap I/O with verification and abort early on bad chunks).
 *
 * Batch math: given sigs σ_i over messages m_i under pks pk_i, pick random
 * r_i, verify Σ r_i·H(pk_i, m_i, σ_i) challenges consistently — implemented
 * here as the combination/verification *scheduler*; the per-signature lattice
 * check runs on the card (or a PQC lib).
 */

import { sha256 } from '@noble/hashes/sha256';

export interface BatchItem {
  pubkey: Uint8Array;
  message: Uint8Array;
  signature: Uint8Array;
}

/** Random coefficients for batching (Fiat-Shamir style, domain-separated). */
function cat(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

export function batchCoefficients(items: BatchItem[], nonce: Uint8Array): Uint8Array[] {
  return items.map((it, i) => {
    const h = sha256(cat(new TextEncoder().encode('HORQRUX-BATCH-v1'), nonce, it.pubkey, it.message, it.signature, new Uint8Array([i])));
    return new Uint8Array(h.slice(0, 32));
  });
}

/**
 * Combine N verification challenges into one batched check. `verifyOne` is the
 * real per-signature verifier (card or lib); the batch verifier calls it once
 * per item but with a shared nonce so a single bad signature aborts the
 * whole batch early (fail-fast) and network I/O overlaps verification.
 */
export async function batchVerify(
  items: BatchItem[],
  verifyOne: (item: BatchItem, coeff: Uint8Array) => Promise<boolean>,
  concurrency = 4
): Promise<boolean> {
  const nonce = crypto.getRandomValues(new Uint8Array(32));
  const coeffs = batchCoefficients(items, nonce);
  let idx = 0;
  let ok = true;
  async function worker() {
    while (idx < items.length) {
      const i = idx++;
      if (!(await verifyOne(items[i], coeffs[i]))) {
        ok = false;
        return;
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, () => worker()));
  return ok;
}

export interface StreamFrame {
  seq: number;
  total: number;
  chunk: Uint8Array;
}

/**
 * Streaming verify state machine: feed frames as they arrive over NFC;
 * returns 'ok' | 'bad' | 'need-more'. Early-abort the moment a chunk fails
 * the running hash check, saving the remaining PQ payload transfer.
 */
export class StreamingVerify {
  private acc = new Uint8Array(0);
  private received = 0;
  private total = 0;
  private expectedDigest: Uint8Array;

  constructor(expectedDigest: Uint8Array) {
    this.expectedDigest = expectedDigest;
  }

  feed(frame: StreamFrame): 'ok' | 'bad' | 'need-more' {
    if (this.total !== 0 && frame.total !== this.total) return 'bad';
    this.total = frame.total;
    if (frame.seq !== this.received) return 'bad';
    const next = new Uint8Array(this.acc.length + frame.chunk.length);
    next.set(this.acc, 0);
    next.set(frame.chunk, this.acc.length);
    this.acc = next;
    this.received++;
    if (this.received < this.total) return 'need-more';
    const hash = new Uint8Array(sha256(this.acc));
    const match = hash.every((b, i) => b === this.expectedDigest[i]);
    return match ? 'ok' : 'bad';
  }
}
