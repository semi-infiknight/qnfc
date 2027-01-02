/**
 * Scalar-field arithmetic — the real math behind VSS shares, DKG, threshold
 * signing and the VDF, shared between the phone and (mirrored in JavaCard)
 * the card.
 *
 *   ED25519_L = 2^252 + 27742317777372353535851937790883648493 (group order l)
 *   MLDSA_Q   = 8380417 (ML-DSA prime q)
 */

export const ED25519_L: bigint = 2n ** 252n + 27742317777372353535851937790883648493n;
export const MLDSA_Q: bigint = 8380417n;

export function mod(a: bigint, m: bigint): bigint {
  const r = a % m;
  return r >= 0n ? r : r + m;
}

export function addMod(a: bigint, b: bigint, m: bigint): bigint {
  return mod(a + b, m);
}

export function subMod(a: bigint, b: bigint, m: bigint): bigint {
  return mod(a - b, m);
}

export function mulMod(a: bigint, b: bigint, m: bigint): bigint {
  return mod(a * b, m);
}

export function invMod(a: bigint, m: bigint): bigint {
  let [old_r, r] = [mod(a, m), m];
  let [old_s, s] = [1n, 0n];
  while (r !== 0n) {
    const q = old_r / r;
    [old_r, r] = [r, old_r - q * r];
    [old_s, s] = [s, old_s - q * s];
  }
  return mod(old_s, m);
}

export function bytesToScalar(b: Uint8Array): bigint {
  let x = 0n;
  for (let i = b.length - 1; i >= 0; i--) x = (x << 8n) | BigInt(b[i]);
  return x;
}

export function scalarToBytes(x: bigint, len = 32): Uint8Array {
  const out = new Uint8Array(len);
  let v = x;
  for (let i = 0; i < len; i++) {
    out[i] = Number(v & 0xffn);
    v >>= 8n;
  }
  return out;
}

/** Horner evaluation of f(x) = Σ coeffs[j]·x^j mod m. */
export function evalPolyMod(coeffs: bigint[], x: bigint, m: bigint): bigint {
  let acc = 0n;
  for (let j = coeffs.length - 1; j >= 0; j--) {
    acc = addMod(mulMod(acc, x, m), coeffs[j], m);
  }
  return acc;
}

export interface SharePoint {
  x: bigint;
  y: bigint;
}

/** Lagrange interpolation at x=0: secret = Σ y_j · λ_j(0) mod m. */
export function lagrangeAtZero(points: SharePoint[], m: bigint): bigint {
  let secret = 0n;
  for (let j = 0; j < points.length; j++) {
    let num = 1n;
    let den = 1n;
    for (let k = 0; k < points.length; k++) {
      if (k === j) continue;
      num = mulMod(num, mod(-points[k].x, m), m);
      den = mulMod(den, subMod(points[j].x, points[k].x, m), m);
    }
    const lambda = mulMod(num, invMod(den, m), m);
    secret = addMod(secret, mulMod(points[j].y, lambda, m), m);
  }
  return secret;
}

/** Split secret into n Shamir shares with threshold t. Returns [{x, y}]. */
export function shamirSplit(secret: bigint, n: number, t: number, m: bigint, rand: () => bigint): SharePoint[] {
  const coeffs = [mod(secret, m)];
  for (let j = 1; j < t; j++) coeffs.push(mod(rand(), m));
  const shares: SharePoint[] = [];
  for (let i = 1; i <= n; i++) {
    const x = BigInt(i);
    shares.push({ x, y: evalPolyMod(coeffs, x, m) });
  }
  return shares;
}
