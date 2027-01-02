import { encodeBatchInstruction, encodeSnarkInstruction, aggregateBatch, aggregateInputHash } from '../src/aggregate';
import { batchCoefficients } from '../src/pqbatch';

const items = Array.from({ length: 3 }, (_, i) => ({
  pubkey: new Uint8Array(1312).fill(i),
  message: new TextEncoder().encode('vote-' + i),
  signature: new Uint8Array(2420).fill(i + 1),
}));

describe('aggregation encoders', () => {
  it('encodes a batch instruction with instruction tag 2 and item framing', () => {
    const enc = encodeBatchInstruction(items);
    expect(enc[0]).toBe(2);
    expect(enc[1]).toBe(3);
    expect(enc.length).toBe(2 + 3 * (1312 + 2 + items[0].message.length + 2420));
  });

  it('encodes a SNARK proof with instruction tag 3 and correct layout', () => {
    const vk = new Uint8Array(64 + 128 * 3 + 2 + 64 * 2);
    const proof = {
      scheme: 'groth16-bn254' as const,
      vkHash: new Uint8Array(32),
      piA: new Uint8Array(64),
      piB: new Uint8Array(128),
      piC: new Uint8Array(64),
      publicInputs: [new Uint8Array(32), new Uint8Array(32)],
    };
    const enc = encodeSnarkInstruction(vk, proof);
    expect(enc[0]).toBe(3);
    expect(enc.length).toBe(1 + 2 + vk.length + 64 + 128 + 64 + 2 + 2 * 32);
  });

  it('aggregate math matches pqbatch coefficients and input hash is stable', () => {
    const nonce = new Uint8Array(32).fill(3);
    expect(aggregateBatch(items, nonce)).toEqual(batchCoefficients(items, nonce));
    expect(aggregateInputHash(items, nonce)).toEqual(aggregateInputHash(items, nonce));
    expect(aggregateInputHash(items, nonce).length).toBe(32);
  });
});
