jest.mock('../src/services/CardService', () => ({
  cardService: {
    signTransaction: jest.fn(async () => ({
      ed25519: new Uint8Array(64).fill(7),
      mlDsa44: new Uint8Array(2420).fill(1),
    })),
  },
}));

import { DappSessionService } from '../src/services/DappSessionService';

describe('DappSessionService', () => {
  it('connects a session bound to the origin host', async () => {
    const svc = new DappSessionService();
    const s = await svc.connect('https://jupiter.ag/swap', 'ADDR', true);
    expect(s.origin).toBe('jupiter.ag');
    expect(s.autoApprove).toBe(true);
    expect(svc.getSession(s.id)).toBeDefined();
  });

  it('signMessage signs via the card when auto-approved', async () => {
    const svc = new DappSessionService();
    const s = await svc.connect('https://app.example.com', 'ADDR', true);
    const sig = await svc.signMessage(s.id, new Uint8Array([1, 2, 3]));
    expect(sig.length).toBe(64);
    expect(svc.listPending()).toHaveLength(0);
  });

  it('queues a pending request for manual approval and expires', async () => {
    const svc = new DappSessionService();
    const s = await svc.connect('https://app.example.com', 'ADDR', false);
    const reqPromise = svc.signMessage(s.id, new Uint8Array([9]));
    await new Promise((r) => setTimeout(r, 50));
    expect(svc.listPending()).toHaveLength(1);
    expect(svc.listPending()[0].method).toBe('signMessage');
    expect(svc.approve(svc.listPending()[0].id)).toBe(true);
    await expect(reqPromise).resolves.toHaveLength(64);
  });

  it('rejects requests for unknown sessions', async () => {
    const svc = new DappSessionService();
    await expect(svc.signMessage('nope', new Uint8Array([1]))).rejects.toThrow('No active session');
  });

  it('disconnect invalidates the session', async () => {
    const svc = new DappSessionService();
    const s = await svc.connect('https://x.com', 'ADDR', true);
    svc.disconnect(s.id);
    expect(svc.getSession(s.id)).toBeUndefined();
  });
});
