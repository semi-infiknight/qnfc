import { batchCoefficients, batchVerify, StreamingVerify } from '../src/pqbatch';
import { sha256 } from '@noble/hashes/sha256';

describe('PQ batch verify scheduler', () => {
  const items = Array.from({ length: 5 }, (_, i) => ({
    pubkey: new Uint8Array(32).fill(i),
    message: new TextEncoder().encode('msg' + i),
    signature: new Uint8Array(64).fill(i + 1),
  }));

  it('coefficients are deterministic per content and differ per item', () => {
    const nonce = new Uint8Array(32).fill(7);
    const c = batchCoefficients(items, nonce);
    expect(c.length).toBe(5);
    expect(new Set(c.map((x) => Array.from(x).join(','))).size).toBe(5);
    expect(batchCoefficients(items, nonce)[0]).toEqual(c[0]);
  });

  it('batch passes when all items verify, fails fast when one fails', async () => {
    const allGood = async () => true;
    expect(await batchVerify(items, allGood)).toBe(true);
    let calls = 0;
    const oneBad = async (it: { pubkey: Uint8Array }) => {
      calls++;
      return it.pubkey[0] !== 3;
    };
    expect(await batchVerify(items, oneBad)).toBe(false);
    expect(calls).toBeLessThanOrEqual(items.length);
  });
});

describe('streaming verify', () => {
  it('accepts in-order chunks and verifies final digest', () => {
    const blob = new TextEncoder().encode('ml-dsa-87 signature blob');
    const digest = sha256(blob);
    const sv = new StreamingVerify(digest);
    const a = blob.slice(0, 10);
    const b = blob.slice(10);
    expect(sv.feed({ seq: 0, total: 2, chunk: a })).toBe('need-more');
    expect(sv.feed({ seq: 1, total: 2, chunk: b })).toBe('ok');
  });
  it('aborts on out-of-order or corrupted chunk', () => {
    const blob = new TextEncoder().encode('payload');
    const digest = sha256(blob);
    const sv = new StreamingVerify(digest);
    expect(sv.feed({ seq: 1, total: 2, chunk: blob.slice(0, 3) })).toBe('bad');
    const sv2 = new StreamingVerify(sha256(new TextEncoder().encode('other')));
    sv2.feed({ seq: 0, total: 1, chunk: blob });
    expect(sv2.feed({ seq: 0, total: 1, chunk: blob })).toBe('bad');
  });
});
