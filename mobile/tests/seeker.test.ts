jest.mock('../src/services/CardService', () => ({
  cardService: {
    getEd25519Pubkey: jest.fn(async () => new Uint8Array(32).fill(3)),
    signTransaction: jest.fn(async () => ({ ed25519: new Uint8Array(64).fill(7), mlDsa44: new Uint8Array(2420) })),
  },
}));
jest.mock('../src/services/DappSessionService', () => ({
  dappSessionService: { signAndSendTransaction: jest.fn(async () => 'sig123') },
}));

import { SeekerService, MWA_METADATA } from '../src/features/SeekerService';

function fakeAttestation(challenge: Uint8Array): Uint8Array {
  const text = 'CN=Android Key Attestation Root, O=Google, OID 1.3.6.1.4.1.11129.2.1.17';
  const body = [...new TextEncoder().encode(text), ...challenge];
  return new Uint8Array(body);
}

describe('SeekerService', () => {
  it('exposes MWA metadata for dApp signer lists', () => {
    const svc = new SeekerService();
    expect(MWA_METADATA.name).toBe('Horqrux');
    expect(MWA_METADATA.chains).toContain('solana:mainnet');
    expect(MWA_METADATA.features).toContain('signAndSendTransaction');
    expect(svc.mwaWalletMetadata().name).toBe('Horqrux');
  });

  it('verifies a Seed Vault attestation with matching challenge', () => {
    const svc = new SeekerService();
    const challenge = new Uint8Array([1, 2, 3, 4]);
    const att = svc.verifySeedVaultAttestation(fakeAttestation(challenge), challenge);
    expect(att.isSeekerSeedVault).toBe(true);
    expect(att.challengeMatches).toBe(true);
    expect(att.rootOfTrustVerified).toBe(true);
  });

  it('rejects attestation with wrong challenge', () => {
    const svc = new SeekerService();
    const att = svc.verifySeedVaultAttestation(fakeAttestation(new Uint8Array([9, 9])), new Uint8Array([1, 2, 3, 4]));
    expect(att.challengeMatches).toBe(false);
  });

  it('pairs card + seeker when both proofs pass', async () => {
    const svc = new SeekerService();
    const challenge = new Uint8Array([5, 6, 7]);
    const p = await svc.pairWithSeeker('seeker-1', fakeAttestation(challenge), challenge);
    expect(p.seedVaultAttested).toBe(true);
    expect(p.seekerDeviceId).toBe('seeker-1');
  });

  it('routes high-value signing to the card via MWA flow', async () => {
    const svc = new SeekerService();
    const sig = await svc.mwaSignAndSendTransaction('sess1', new Uint8Array([1]), 5, 1);
    expect(sig).toBe('sig123');
  });

  it('signHighValue signs on card above threshold, throws below', async () => {
    const svc = new SeekerService();
    const sig = await svc.signHighValue(new Uint8Array([1]), 1, 10);
    expect(sig.length).toBe(64);
    await expect(svc.signHighValue(new Uint8Array([1]), 100, 10)).rejects.toThrow('Below threshold');
  });
});
