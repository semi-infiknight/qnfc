jest.mock('../src/services/CardService', () => ({
  cardService: {
    signTransaction: jest.fn(async (_msg: Uint8Array) => ({
      ed25519: new Uint8Array(64).fill(7),
      mlDsa44: new Uint8Array(2420),
    })),
  },
}));

import { ClearSigningService } from '../src/services/ClearSigningService';
import { hashName, deriveRecordAddress } from '../src/services/SnsService';
import { COMPAT_MATRIX } from '../../sdk/src/ecosystem';
import { PublicKey, TransactionMessage, VersionedTransaction, SystemProgram } from '@solana/web3.js';

function sampleTx(): Uint8Array {
  const from = PublicKey.unique();
  const msg = new TransactionMessage({
    payerKey: from,
    recentBlockhash: '11111111111111111111111111111111',
    instructions: [
      SystemProgram.transfer({ fromPubkey: from, toPubkey: PublicKey.unique(), lamports: 1000 }),
    ],
  }).compileToV0Message();
  return new VersionedTransaction(msg, [new Uint8Array(64)]).serialize();
}

describe('ClearSigningService', () => {
  it('reviews a tx into human-readable lines with a digest', async () => {
    const svc = new ClearSigningService();
    const txBytes = sampleTx();
    const review = await svc.review(txBytes);
    expect(review.lines[0].program).toBe('System');
    expect(review.lines[0].verified).toBe(true);
    expect(review.digest).toMatch(/^[0-9a-f]{64}$/);
    expect(review.warnings).toHaveLength(0);
  });

  it('warns on unknown programs', async () => {
    const svc = new ClearSigningService();
    const from = PublicKey.unique();
    const msg = new TransactionMessage({
      payerKey: from,
      recentBlockhash: '11111111111111111111111111111111',
      instructions: [{ programId: PublicKey.unique(), keys: [], data: new Uint8Array([1]) }],
    }).compileToV0Message();
    const review = await svc.review(new VersionedTransaction(msg, [new Uint8Array(64)]).serialize());
    expect(review.warnings.length).toBe(1);
    expect(review.lines[0].verified).toBe(false);
  });

  it('signs only if the tx still matches the reviewed digest', async () => {
    const svc = new ClearSigningService();
    const txBytes = sampleTx();
    const review = await svc.review(txBytes);
    const sig = await svc.signReviewed(txBytes, review);
    expect(sig.length).toBe(64);
    const other = sampleTx();
    await expect(svc.signReviewed(other, review)).rejects.toThrow('changed after review');
  });
});

describe('SnsService', () => {
  it('hashes names per the SNS spec prefix', async () => {
    const h = await hashName('horqrux.sol');
    expect(h.length).toBe(32);
    const h2 = await hashName('HORQRUX');
    expect(Array.from(h)).toEqual(Array.from(h2));
  });

  it('derives a deterministic record address', async () => {
    const a1 = await deriveRecordAddress('horqrux.sol');
    const a2 = await deriveRecordAddress('horqrux.sol');
    expect(a1.toBase58()).toBe(a2.toBase58());
    expect(() => a1.toBase58()).not.toThrow();
  });
});

describe('COMPAT_MATRIX unruggable integrations', () => {
  it('includes Titan, Jup Lend, SNS, ACE/BAM, DoubleZero', () => {
    const names = COMPAT_MATRIX.map((c) => c.name).join(' ');
    for (const n of ['Titan', 'Jup Lend', 'Solana Name Service', 'ACE/BAM', 'DoubleZero']) expect(names).toContain(n);
  });
});
