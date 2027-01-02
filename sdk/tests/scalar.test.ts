import {
  ED25519_L,
  MLDSA_Q,
  mod,
  addMod,
  mulMod,
  invMod,
  bytesToScalar,
  scalarToBytes,
  evalPolyMod,
  lagrangeAtZero,
  shamirSplit,
} from '../src/scalar';

describe('scalar field', () => {
  it('mod handles negatives', () => {
    expect(mod(-1n, 97n)).toBe(96n);
    expect(mod(98n, 97n)).toBe(1n);
  });

  it('mulMod matches BigInt reference mod l', () => {
    const a = bytesToScalar(crypto.getRandomValues(new Uint8Array(32)));
    const b = bytesToScalar(crypto.getRandomValues(new Uint8Array(32)));
    expect(mulMod(a, b, ED25519_L)).toBe((a * b) % ED25519_L);
  });

  it('invMod is a real inverse mod l', () => {
    const a = 123456789012345678901234567890n;
    expect(mulMod(a, invMod(a, ED25519_L), ED25519_L)).toBe(1n);
  });

  it('byte round-trip', () => {
    const x = ED25519_L - 12345n;
    expect(bytesToScalar(scalarToBytes(x))).toBe(x);
  });

  it('Horner eval matches direct polynomial (small field)', () => {
    const m = 97n;
    const coeffs = [3n, 2n, 5n];
    expect(evalPolyMod(coeffs, 4n, m)).toBe(mod(3n + 2n * 4n + 5n * 16n, m));
  });

  it('Shamir split/reconstruct: any t shares recover the secret, t-1 do not', () => {
    const m = ED25519_L;
    const secret = bytesToScalar(crypto.getRandomValues(new Uint8Array(32)));
    let counter = 1n;
    const rand = () => ((counter = counter * 6364136223846793005n + 1442695040888963407n) % m);
    const shares = shamirSplit(secret, 5, 3, m, rand);
    expect(lagrangeAtZero(shares.slice(0, 3), m)).toBe(mod(secret, m));
    expect(lagrangeAtZero([shares[1], shares[3], shares[4]], m)).toBe(mod(secret, m));
    expect(lagrangeAtZero(shares.slice(0, 2), m)).not.toBe(mod(secret, m));
  });

  it('Lagrange classic vector: f(x)=3+2x over GF(97), points (1,5),(2,7) -> f(0)=3', () => {
    expect(lagrangeAtZero([{ x: 1n, y: 5n }, { x: 2n, y: 7n }], 97n)).toBe(3n);
  });

  it('ML-DSA q arithmetic', () => {
    expect(mulMod(8380416n, 2n, MLDSA_Q)).toBe(MLDSA_Q - 2n);
    expect(addMod(8380416n, 2n, MLDSA_Q)).toBe(1n);
  });
});
