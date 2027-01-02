/**
 * ThresholdService — Phone half of the 2-of-2 threshold Ed25519 signing.
 *
 * Research: additive scalar key-split (FROST-style, RFC 9591 adapted for
 * constrained NFC secure elements). The Ed25519 private scalar is split:
 *
 *     s = s_card + s_phone  (mod l)
 *
 * Neither the card nor the phone alone can produce a valid signature.
 * Both must participate in a 3-round signing ceremony over NFC.
 *
 * This means: if an attacker steals the phone OR the card, funds are safe.
 * Both must be compromised simultaneously.
 */

import nacl from 'tweetnacl';
import { ED25519_L, bytesToScalar, scalarToBytes, addMod, mulMod, mod } from '../../../sdk/src/scalar';
import { cardService } from './CardService';
import { nfcService } from './NfcService';
import { ApduClient, CLA, TransceiveFn } from './ApduClient';

const INS_THRESHOLD_SETUP = 0x80;
const INS_THRESHOLD_BEGIN = 0x81;
const INS_THRESHOLD_FINAL = 0x82;

// Ed25519 group order l (from @horqrux/sdk scalar module)
const L = ED25519_L;

export class ThresholdService {
  private sPhone: Uint8Array | null = null;
  private rPhone: Uint8Array | null = null;

  /** Generate phone's scalar share and run threshold setup with the card. */
  async setupThreshold(): Promise<{ combinedPubkey: Uint8Array; phonePubShare: Uint8Array }> {
    // Generate phone's random scalar share
    const seed = nacl.randomBytes(32);
    this.sPhone = reduceScalar(seed);

    // Phone's public share: P_phone = s_phone * B
    const phonePubShare = nacl.sign.keyPair.fromSeed(this.sPhone).publicKey;

    // Send phone's public share to card; card returns its pub share + combined P
    const result = await nfcService.withCard(async (transceive: TransceiveFn) => {
      const client = new ApduClient(transceive);
      await client.selectApplet();

      const data = new Uint8Array(phonePubShare);
      const apdu = buildRawApdu(CLA.PROPRIETARY, INS_THRESHOLD_SETUP, 0x00, 0x00, data);
      const raw = await transceive(apdu);
      const resp = parseRaw(raw);
      if (resp.sw !== 0x9000) throw new Error(`Threshold setup failed: ${resp.sw.toString(16)}`);

      return {
        cardPubShare: resp.data.slice(0, 32),
        combinedPubkey: resp.data.slice(32, 64),
      };
    });

    return { combinedPubkey: result.combinedPubkey, phonePubShare };
  }

  /**
   * Participate in threshold signing of a Solana message.
   * Returns the final 64-byte Ed25519 signature (R || S).
   */
  async thresholdSign(messageBytes: Uint8Array): Promise<Uint8Array> {
    if (!this.sPhone) throw new Error('Threshold not set up. Call setupThreshold first.');

    return nfcService.withCard(async (transceive: TransceiveFn) => {
      const client = new ApduClient(transceive);
      await client.selectApplet();

      // Round 1: phone generates nonce, sends message to card
      // Card computes R_card and returns it
      const beginApdu = buildRawApdu(CLA.PROPRIETARY, INS_THRESHOLD_BEGIN, 0x00, 0x00, messageBytes);
      const beginRaw = await transceive(beginApdu);
      const beginResp = parseRaw(beginRaw);
      if (beginResp.sw !== 0x9000) throw new Error(`Threshold begin failed: ${beginResp.sw.toString(16)}`);
      const rCardPoint = beginResp.data.slice(0, 32);

      // Phone generates its own nonce r_phone
      const rPhoneSeed = nacl.randomBytes(32);
      this.rPhone = reduceScalar(rPhoneSeed);
      const rPhoneKeyPair = nacl.sign.keyPair.fromSeed(this.rPhone);
      const rPhonePoint = rPhoneKeyPair.publicKey;

      // Aggregate R = R_card + R_phone (Ed25519 point addition)
      const aggR = addPoints(rCardPoint, rPhonePoint);

      // Get combined pubkey from card (stored during setup; we cached it)
      // k = H(R || P || m) mod l
      const combinedPubkey = this.combinedPubkeyCache;
      if (!combinedPubkey) throw new Error('Combined pubkey not cached');

      const k = computeChallenge(aggR, combinedPubkey, messageBytes);

      // S_phone = r_phone + k * s_phone (mod l)
      if (!this.sPhone) throw new Error('Threshold not set up. Call setupThreshold first.');
      const sPhoneScalar = bytesToBigInt(this.sPhone);
      const kScalar = bytesToBigInt(k);
      const sPhoneResult = (bytesToBigInt(this.rPhone) + kScalar * sPhoneScalar) % L;
      const sPhoneBytes = bigIntToBytes(sPhoneResult, 32);

      // Round 2: send R_phone || S_phone to card
      const finalData = new Uint8Array(64);
      finalData.set(rPhonePoint, 0);
      finalData.set(sPhoneBytes, 32);

      const finalApdu = buildRawApdu(CLA.PROPRIETARY, INS_THRESHOLD_FINAL, 0x00, 0x00, finalData);
      const finalRaw = await transceive(finalApdu);
      const finalResp = parseRaw(finalRaw);
      if (finalResp.sw !== 0x9000) throw new Error(`Threshold final failed: ${finalResp.sw.toString(16)}`);

      // Card returns R(32B) || S(32B) = 64-byte Ed25519 signature
      return finalResp.data.slice(0, 64);
    });
  }

  private combinedPubkeyCache: Uint8Array | null = null;

  setCombinedPubkey(pk: Uint8Array) {
    this.combinedPubkeyCache = pk;
  }

  getPhonePubShare(): Uint8Array | null {
    if (!this.sPhone) return null;
    return nacl.sign.keyPair.fromSeed(this.sPhone).publicKey;
  }
}

// ---- Ed25519 helpers ----

function reduceScalar(seed: Uint8Array): Uint8Array {
  // Ed25519 clamping: clear bits 0-2, set bit 254, clear bit 255
  const s = new Uint8Array(seed);
  s[0] &= 248;
  s[31] &= 127;
  s[31] |= 64;
  return s;
}

function bytesToBigInt(bytes: Uint8Array): bigint {
  let result = 0n;
  for (let i = 0; i < bytes.length; i++) {
    result = (result << 8n) | BigInt(bytes[i]);
  }
  return result;
}

function bigIntToBytes(value: bigint, length: number): Uint8Array {
  const result = new Uint8Array(length);
  for (let i = length - 1; i >= 0; i--) {
    result[i] = Number(value & 0xffn);
    value >>= 8n;
  }
  return result;
}

function computeChallenge(R: Uint8Array, P: Uint8Array, message: Uint8Array): Uint8Array {
  // k = SHA-512(R || P || M) mod l, take first 32 bytes
  const combined = new Uint8Array(R.length + P.length + message.length);
  combined.set(R, 0);
  combined.set(P, R.length);
  combined.set(message, R.length + P.length);
  const hash = nacl.hash(combined); // SHA-512
  const k = hash.slice(0, 32);
  // Reduce mod l
  const kInt = bytesToBigInt(k) % L;
  return bigIntToBytes(kInt, 32);
}

const ED_P: bigint = 2n ** 255n - 19n;
const ED_D: bigint = mod(-121665n * inv121666(), ED_P);
function inv121666(): bigint {
  let [a, m] = [121666n, ED_P];
  let [x0, x1] = [0n, 1n];
  while (a > 1n) {
    const q = a / m;
    [a, m] = [m, a - q * m];
    [x0, x1] = [x1 - q * x0, x0];
  }
  return mod(x1, ED_P);
}
function powMod(b: bigint, e: bigint, m: bigint): bigint {
  let r = 1n;
  b = mod(b, m);
  while (e > 0n) {
    if (e & 1n) r = mulMod(r, b, m);
    b = mulMod(b, b, m);
    e >>= 1n;
  }
  return r;
}
function decompress(p: Uint8Array): [bigint, bigint] {
  const y = bytesToScalar(p) & ((1n << 255n) - 1n);
  const sign = (p[31] >> 7) & 1;
  const y2 = mulMod(y, y, ED_P);
  const u = mod(y2 - 1n, ED_P);
  const v = mod(ED_D * y2 + 1n, ED_P);
  let x = powMod(mulMod(u, invModLocal(v), ED_P), (ED_P + 3n) / 8n, ED_P);
  if (mulMod(mulMod(x, x, ED_P), v, ED_P) !== mod(u, ED_P)) {
    x = mulMod(x, powMod(2n, (ED_P - 1n) / 4n, ED_P), ED_P);
  }
  if (mulMod(mulMod(x, x, ED_P), v, ED_P) !== mod(u, ED_P)) throw new Error('not on curve');
  if ((x & 1n) !== BigInt(sign)) x = ED_P - x;
  return [x, y];
}
function invModLocal(a: bigint): bigint {
  return powMod(a, ED_P - 2n, ED_P);
}
function compress(x: bigint, y: bigint): Uint8Array {
  const out = scalarToBytes(y, 32);
  out[31] |= (Number(x & 1n) << 7);
  return out;
}
/** Real Ed25519 point addition: R = P1 + P2 on the Edwards curve. */
export function addPoints(p1: Uint8Array, p2: Uint8Array): Uint8Array {
  const [x1, y1] = decompress(p1);
  const [x2, y2] = decompress(p2);
  const x1x2 = mulMod(x1, x2, ED_P);
  const y1y2 = mulMod(y1, y2, ED_P);
  const dxxyy = mulMod(ED_D, mulMod(x1x2, y1y2, ED_P), ED_P);
  const x3 = mulMod(mod(y1y2 - x1x2, ED_P), invModLocal(mod(1n - dxxyy, ED_P)), ED_P);
  const y3 = mulMod(mod(y1y2 + x1x2, ED_P), invModLocal(mod(1n + dxxyy, ED_P)), ED_P);
  return compress(x3, y3);
}

// ---- APDU helpers (local copies to avoid circular imports) ----

function buildRawApdu(cla: number, ins: number, p1: number, p2: number, data: Uint8Array): Uint8Array {
  const apdu = new Uint8Array(5 + data.length);
  apdu[0] = cla;
  apdu[1] = ins;
  apdu[2] = p1;
  apdu[3] = p2;
  apdu[4] = data.length & 0xff;
  apdu.set(data, 5);
  return apdu;
}

function parseRaw(raw: Uint8Array): { data: Uint8Array; sw: number } {
  const sw = (raw[raw.length - 2] << 8) | raw[raw.length - 1];
  return { data: raw.slice(0, raw.length - 2), sw };
}

export const thresholdService = new ThresholdService();
