import { ActionKind, ACTION_CATALOG, buildActionRequest, ALL_ACTION_KINDS } from '../src/actions';

describe('action catalog', () => {
  it('covers all common Solana actions', () => {
    for (const kind of ['transfer-sol', 'transfer-spl', 'transfer-nft', 'swap', 'stake-delegate', 'stake-unstake', 'add-memo', 'set-priority-fee', 'sign-message', 'raw-transaction']) {
      expect(ALL_ACTION_KINDS).toContain(kind);
    }
  });

  it('builds a typed request with catalog metadata', () => {
    const req = buildActionRequest(ActionKind.Swap, { inputMint: 'A', outputMint: 'B', amount: 1 });
    expect(req.kind).toBe(ActionKind.Swap);
    expect(req.signMode).toBe('send');
    expect(req.programs).toContain('JupiterAggregator');
    expect(req.pqc).toBe(true);
    expect(req.params.amount).toBe(1);
  });

  it('sign-message is a message-mode, program-free action', () => {
    const req = buildActionRequest(ActionKind.SignMessage);
    expect(req.signMode).toBe('message');
    expect(req.programs).toEqual([]);
  });

  it('rejects unknown actions', () => {
    expect(() => buildActionRequest('teleport' as ActionKind)).toThrow();
  });

  it('every catalog entry has complete metadata', () => {
    for (const kind of ALL_ACTION_KINDS) {
      const meta = ACTION_CATALOG[kind];
      expect(meta.title.length).toBeGreaterThan(0);
      expect(['message', 'sign', 'send']).toContain(meta.signMode);
    }
  });
});
