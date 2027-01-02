jest.mock('../src/services/CardService', () => ({
  cardService: {
    getEd25519Pubkey: jest.fn(async () => new Uint8Array(32).fill(3)),
    generateKeys: jest.fn(async () => ({ ed25519PkHash: new Uint8Array(32), mlDsaPkHash: new Uint8Array(32) })),
    signTransaction: jest.fn(async () => ({ ed25519: new Uint8Array(64).fill(7), mlDsa44: new Uint8Array(2420) })),
  },
}));

import { walletStandardDescriptor } from '../../sdk/src/ecosystem';
import { WalletStandardService } from '../src/services/WalletStandardService';
import { WalletImportService } from '../src/services/WalletImportService';
import { parseSolanaLink } from '../src/services/DappLinkService';
import { DappSessionService } from '../src/services/DappSessionService';
import { buildActionRequest, ActionKind } from '../../sdk/src/actions';

describe('WalletStandardService', () => {
  it('exposes the descriptor and a provider with all methods', async () => {
    const svc = new WalletStandardService();
    expect(walletStandardDescriptor().wallet).toBe('Horqrux');
    const p = svc.provider('https://kamino.finance');
    for (const m of ['connect', 'disconnect', 'signMessage', 'signTransaction', 'signAllTransactions', 'signAndSendTransaction', 'signIn']) {
      expect(typeof (p as Record<string, unknown>)[m]).toBe('function');
    }
    expect(p.isHorqrux).toBe(true);
  });

  it('connect returns the card account', async () => {
    const svc = new WalletStandardService();
    const p = svc.provider('https://jupiter.ag');
    const res = await p.connect();
    expect(res.publicKey.toBytes().length).toBe(32);
  });
});

describe('WalletImportService', () => {
  it('imports a raw 64-byte keypair and derives the same address as tweetnacl', () => {
    const svc = new WalletImportService();
    const seed = new Uint8Array(32).fill(9);
    const nacl = require('tweetnacl');
    const kp = nacl.sign.keyPair.fromSeed(seed);
    const res = svc.importRawPrivateKey(kp.secretKey);
    expect(Array.from(res.publicKey)).toEqual(Array.from(kp.publicKey));
  });

  it('imports a known BIP-39 mnemonic to the standard Solana path', async () => {
    const svc = new WalletImportService();
    const mnemonic = 'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about';
    const res = await svc.importMnemonic(mnemonic, 0);
    expect(res.address).toBe('HAgk14JpMQLgt6rVgv7cBQFJWFto5Dqxi472uT3DKpqk');
  });

  it('rejects bad key lengths', () => {
    const svc = new WalletImportService();
    expect(() => svc.importRawPrivateKey(new Uint8Array(10))).toThrow();
  });
});

describe('parseSolanaLink', () => {
  it('parses solana: transfer links', () => {
    const parsed = parseSolanaLink('solana:HAgk14JpMQLgt6rVgv7cBQFJWFto5Dqxi472uT3DKpqk?amount=1.5&memo=hi');
    expect(parsed.kind).toBe('transfer');
    expect(parsed.amount).toBe(1.5);
    expect(parsed.memo).toBe('hi');
  });

  it('marks non-address links unknown', () => {
    expect(parseSolanaLink('solana:notanaddress').kind).toBe('unknown');
  });
});

describe('DappSessionService requestAction', () => {
  it('enqueues an approvable request for deep links', async () => {
    const svc = new DappSessionService();
    const s = await svc.connect('https://squads.so', 'ADDR', false);
    const req = await svc.requestAction(s.id, 'solana:transfer', buildActionRequest(ActionKind.TransferSol, { to: 'x' }));
    expect(svc.listPending().map((r) => r.id)).toContain(req.id);
  });
});
