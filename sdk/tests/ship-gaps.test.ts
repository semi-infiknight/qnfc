import { slip39Split, slip39Recover, slip39Validate } from '../src/slip39';
import { signAttestation, verifyAttestation } from '../src/genuine';
import * as secp256k1 from '@noble/secp256k1';
import { CHAIN_ADAPTERS } from '../src/flex';
import { ED25519_L, bytesToScalar, scalarToBytes, mod } from '../src/scalar';

describe('SLIP-39', () => {
  const secret = new Uint8Array(32).map((_, i) => (i * 7 + 1) % 256);
  it('splits and recovers with any t shares', () => {
    const shares = slip39Split(secret, 2, 3);
    expect(shares.length).toBe(3);
    expect(slip39Recover([shares[0], shares[2]])).toEqual(scalarToBytes(mod(bytesToScalar(secret), ED25519_L), 32));
  });
  it('fails with fewer than t shares', () => {
    const shares = slip39Split(secret, 3, 5);
    expect(slip39Recover([shares[0], shares[1]])).not.toEqual(scalarToBytes(mod(bytesToScalar(secret), ED25519_L), 32));
  });
  it('validates mnemonics', () => {
    const shares = slip39Split(secret, 2, 2);
    expect(slip39Validate(shares[0].mnemonic)).toBe(true);
    expect(slip39Validate('abandon abandon abandon')).toBe(false);
  });
});

describe('genuine check (attestation)', () => {
  it('signs and verifies factory attestation, rejects forgeries', async () => {
    const priv = secp256k1.utils.randomPrivateKey();
    const pub = secp256k1.getPublicKey(priv, false);
    const att = {
      uid: new Uint8Array([1, 2, 3, 4]),
      bootHash: new Uint8Array(32).fill(9),
      fwHash: new Uint8Array(32).fill(8),
      timestamp: 1735689600,
    };
    const sig = await signAttestation(priv, att);
    expect(verifyAttestation({ ...att, signature: sig }, pub)).toBe(true);
    const evil = secp256k1.utils.randomPrivateKey();
    const evilPub = secp256k1.getPublicKey(evil, false);
    expect(verifyAttestation({ ...att, signature: sig }, evilPub)).toBe(false);
    const tampered = { ...att, timestamp: 1735689601, signature: sig };
    expect(verifyAttestation(tampered, pub)).toBe(false);
  });
});

describe('chain registry stays Solana-first', () => {
  it('solana is the default chain', () => {
    expect(CHAIN_ADAPTERS['solana']).toBeDefined();
  });
});

describe('genuine check + packaging seal', () => {
  it('accepts a fully genuine report, rejects each failure mode', async () => {
    const { checkGenuine, packagingSealHash, verifyPackagingSeal } = await import('../src/genuine');
    const good = { genuine: true, knownCard: true, attestationOk: true, fwOk: true, tampered: false };
    expect(checkGenuine(good)).toBe(true);
    expect(checkGenuine({ ...good, tampered: true })).toBe(false);
    expect(checkGenuine({ ...good, knownCard: false })).toBe(false);
    expect(checkGenuine({ ...good, fwOk: false })).toBe(false);
  });
  it('packaging seal verifies and detects tampering', async () => {
    const { packagingSealHash, verifyPackagingSeal } = await import('../src/genuine');
    const label = new TextEncoder().encode('HORQRUX-SEAL');
    const uid = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]);
    const seal = packagingSealHash(label, uid);
    expect(verifyPackagingSeal(seal, label, uid)).toBe(true);
    expect(verifyPackagingSeal(seal, label, new Uint8Array([9, 9, 9, 9, 9, 9, 9, 9]))).toBe(false);
  });
});
