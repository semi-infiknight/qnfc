jest.mock('../src/services/CardService', () => ({
  cardService: {
    signTransaction: jest.fn(async (_m: Uint8Array, v: number) => ({
      ed25519: new Uint8Array(64).fill(v),
      mlDsa44: new Uint8Array(2420).fill(1),
      fnDsa512: new Uint8Array(666).fill(2),
    })),
  },
}));

import { PublicKey } from '@solana/web3.js';
import { QuantumglowService, QUANTUMGLOW_VOTE_PROGRAM, AFTERGLOW_PROGRAM } from '../src/features/QuantumglowService';

describe('QuantumglowService', () => {
  it('signs a quantumglow vote with the ML-DSA key (scheme 0x02)', async () => {
    const svc = new QuantumglowService();
    const vote = await svc.signVote(123456789n, 'blockhashABC', 'quantumglow');
    expect(vote.era).toBe('quantumglow');
    expect(vote.scheme).toBe(0x02);
    expect(vote.signature.length).toBe(2420);
  });

  it('signs an afterglow checkpoint with ed25519 (scheme 0x00)', async () => {
    const svc = new QuantumglowService();
    const vote = await svc.signVote(42n, 'bh', 'afterglow');
    expect(vote.scheme).toBe(0x00);
    expect(vote.signature.length).toBe(64);
  });

  it('derives the falcon checkpoint PDA', async () => {
    const svc = new QuantumglowService();
    const pda = await svc.checkpointPda(PublicKey.unique().toBase58(), AFTERGLOW_PROGRAM);
    expect(pda.toBase58().length).toBeGreaterThan(30);
    expect(QUANTUMGLOW_VOTE_PROGRAM).toContain('QG1ow');
  });
});
