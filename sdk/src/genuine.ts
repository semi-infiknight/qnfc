/**
 * Genuine-check / secure-boot attestation — verifies a card is a real Horqrux
 * (factory-signed attestation over UID || boot measurement || fw hash)
 * before trusting its keys. Real ECDSA P-256 verification.
 */

import * as secp256k1 from '@noble/secp256k1';
import { sha256 } from '@noble/hashes/sha256';



export interface Attestation {
  uid: Uint8Array;
  bootHash: Uint8Array;
  fwHash: Uint8Array;
  timestamp: number;
  signature: Uint8Array;
}

export function attestationMessage(a: Omit<Attestation, 'signature'>): Uint8Array {
  const len = new Uint8Array(4);
  new DataView(len.buffer).setUint32(0, a.timestamp, false);
  const buf = new Uint8Array(a.uid.length + a.bootHash.length + a.fwHash.length + 4);
  buf.set(a.uid, 0);
  buf.set(a.bootHash, a.uid.length);
  buf.set(a.fwHash, a.uid.length + a.bootHash.length);
  buf.set(len, a.uid.length + a.bootHash.length + a.fwHash.length);
  return sha256(buf);
}

export function verifyAttestation(att: Attestation, factoryPubkey: Uint8Array): boolean {
  const msg = attestationMessage(att);
  const sig = secp256k1.Signature.fromCompact(att.signature);
  return secp256k1.verify(sig, msg, factoryPubkey);
}

export async function signAttestation(priv: Uint8Array, a: Omit<Attestation, 'signature'>): Promise<Uint8Array> {
  const msg = attestationMessage(a);
  return secp256k1.signAsync(msg, priv).then((s) => s.toCompactRawBytes());
}

export interface GenuineReport {
  genuine: boolean;
  knownCard: boolean;
  attestationOk: boolean;
  fwOk: boolean;
  tampered: boolean;
}

/** Full genuine check against a backend /genuine response. */
export function checkGenuine(report: GenuineReport): boolean {
  return report.genuine === true && report.knownCard && report.attestationOk && report.fwOk && !report.tampered;
}

/** Tamper-evident packaging seal: sealHash = SHA-256(pouch label || card uid). */
export function packagingSealHash(pouchLabel: Uint8Array, uid: Uint8Array): Uint8Array {
  const buf = new Uint8Array(pouchLabel.length + uid.length);
  buf.set(pouchLabel, 0);
  buf.set(uid, pouchLabel.length);
  return sha256(buf);
}

export function verifyPackagingSeal(expectedSeal: Uint8Array, pouchLabel: Uint8Array, uid: Uint8Array): boolean {
  const actual = packagingSealHash(pouchLabel, uid);
  if (actual.length !== expectedSeal.length) return false;
  let diff = 0;
  for (let i = 0; i < actual.length; i++) diff |= actual[i] ^ expectedSeal[i];
  return diff === 0;
}
