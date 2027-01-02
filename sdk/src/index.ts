/**
 * @horqrux/sdk — Horqrux Software Development Kit.
 *
 * Lets any third-party app (or wallet like Phantom/Solflare) sign Solana
 * transactions with a Horqrux post-quantum NFC card. Equivalent to Tangem SDK.
 *
 * Usage:
 *   import { HorqruxCard } from '@horqrux/sdk';
 *   const card = new HorqruxCard();
 *   const address = await card.getAddress();          // tap to read pubkey
 *   const sig = await card.signTransaction(msgBytes); // tap to sign
 */

import { NfcTech } from 'react-native-nfc-manager';

import { HORQRUX_APPLET_AID } from './hardware';

export const HORQRUX_AID = HORQRUX_APPLET_AID;
export {
  HardwareTier,
  HARDWARE_PROFILES,
  STOCK_CHIPS,
  HORQRUX_APPLET_AID,
  NTAG424_AID,
  detectHardwareTier,
  detectStockChip,
  isAppletSelectOk,
  isNtag424,
} from './hardware';
export type { HardwareCapabilities, SigningMode, StockChip, StockChipId } from './hardware';
export {
  Transport,
  SchemeId,
  CHAIN_ADAPTERS,
  registerChainAdapter,
  resolveFlex,
  availableTransports,
} from './flex';
export type { ChainAdapter, ChainId, FlexOptions, ResolvedFlex } from './flex';
export { ActionKind, ACTION_CATALOG, buildActionRequest, ALL_ACTION_KINDS } from './actions';
export type { SolanaActionRequest, SignMode } from './actions';
export const MAX_CHUNK = 240;

export interface HorqruxCardInfo {
  version: string;
  cardUid: string;
  schemes: string[];
  keysInitialized: boolean;
  pinVerified: boolean;
}

export interface HorqruxSignResult {
  ed25519: Uint8Array;
  mlDsa44: Uint8Array;
  fnDsa512?: Uint8Array;
}

/** Low-level APDU transport — inject your own for testing. */
export type TransceiveFn = (cmd: Uint8Array) => Promise<Uint8Array>;

/**
 * HorqruxCard — main SDK class. Wraps NFC discovery, APDU protocol,
 * and Solana signing into a simple API.
 */
export class HorqruxCard {
  private transceiveFn: TransceiveFn | null = null;

  /**
   * Open an NFC session and run `fn` with a raw APDU transceive function.
   * Handles NfcManager lifecycle automatically.
   */
  async withCard<T>(fn: (transceive: TransceiveFn) => Promise<T>): Promise<T> {
    const NfcManager = require('react-native-nfc-manager').default;
    await NfcManager.start();
    try {
      await NfcManager.requestTechnology(NfcTech.IsoDep, {
        alertMessage: 'Tap your Horqrux card',
      });
      const transceive: TransceiveFn = async (cmd) => {
        const resp = await NfcManager.isoDepHandlerTransceive(Array.from(cmd));
        return new Uint8Array(resp);
      };
      this.transceiveFn = transceive;
      const result = await fn(transceive);
      return result;
    } finally {
      NfcManager.cancelTechnologyRequest().catch(() => {});
      this.transceiveFn = null;
    }
  }

  /** Select the applet and return card info. */
  async getInfo(): Promise<HorqruxCardInfo> {
    return this.withCard(async (t) => {
      await this.select(t);
      const raw = await t(apdu(0x80, 0x10, 0, 0));
      const { data, sw } = parse(raw);
      checkSw(sw, 'GET_INFO');
      return {
        version: `${data[0]}.${data[1]}.${data[2]}`,
        cardUid: hex(data.slice(5, 5 + data[4])),
        schemes: parseSchemes((data[3] << 8) | data[4]),
        keysInitialized: data[data.length - 1] === 1,
        pinVerified: data[data.length - 2] === 1,
      };
    });
  }

  /** Read the card's Ed25519 public key → Solana address (base58). */
  async getAddress(): Promise<string> {
    const bs58 = require('bs58');
    return this.withCard(async (t) => {
      await this.select(t);
      const raw = await t(apdu(0x80, 0x30, 0x01, 0x00, undefined, 32));
      const { data, sw } = parse(raw);
      checkSw(sw, 'GET_PUBKEY');
      return bs58.encode(data.slice(0, 32));
    });
  }

  /** Verify PIN. */
  async verifyPin(pin: string): Promise<boolean> {
    return this.withCard(async (t) => {
      await this.select(t);
      const pinBytes = new Uint8Array([...pin].map((c) => c.charCodeAt(0)));
      const raw = await t(apdu(0x80, 0x50, 0, 0, pinBytes, 1));
      const { sw } = parse(raw);
      return sw === 0x9000;
    });
  }

  /** Generate keys on card (first-time setup). */
  async generateKeys(): Promise<void> {
    return this.withCard(async (t) => {
      await this.select(t);
      const raw = await t(apdu(0x80, 0x20, 0, 0, undefined, 0));
      checkSw(parse(raw).sw, 'GENERATE_KEYS');
    });
  }

  /**
   * Sign a Solana transaction message (chunked protocol).
   * Returns hybrid Ed25519 + ML-DSA-44 signatures.
   */
  async signTransaction(messageBytes: Uint8Array, txVersion = 0x80): Promise<HorqruxSignResult> {
    return this.withCard(async (t) => {
      await this.select(t);

      // BEGIN
      const meta = new Uint8Array(8);
      new DataView(meta.buffer).setUint32(0, messageBytes.length, false);
      meta[4] = 1; meta[5] = 0; meta[6] = txVersion; meta[7] = 0;
      checkSw(parse(await t(apdu(0x80, 0x40, 0, 0, meta, 2))).sw, 'SIGN_BEGIN');

      // CHUNKS
      const full = Math.floor(messageBytes.length / MAX_CHUNK);
      for (let i = 0; i < full; i++) {
        const chunk = messageBytes.slice(i * MAX_CHUNK, (i + 1) * MAX_CHUNK);
        checkSw(parse(await t(apdu(0x80, 0x41, i & 0xff, 0, chunk, 0))).sw, 'SIGN_CHUNK');
      }

      // FINALIZE
      const rem = messageBytes.length % MAX_CHUNK;
      const last = messageBytes.slice(full * MAX_CHUNK);
      const fin = new Uint8Array(rem + 4);
      fin.set(last, 0);
      new DataView(fin.buffer).setUint32(rem, messageBytes.length, false);
      const { data, sw } = parse(await t(apdu(0x80, 0x42, 0, 0, fin, 0)));
      checkSw(sw, 'SIGN_FINALIZE');

      return {
        ed25519: data.slice(0, 64),
        mlDsa44: data.slice(66, 66 + ((data[64] << 8) | data[65])),
      };
    });
  }

  /** Sign with threshold (2-of-2 card+phone) — requires phone share set up. */
  async signThreshold(messageBytes: Uint8Array, phoneShare: Uint8Array): Promise<Uint8Array> {
    // Delegates to ThresholdService internally in full app;
    // SDK exposes the card half of the protocol.
    return this.withCard(async (t) => {
      await this.select(t);
      const raw = await t(apdu(0x80, 0x81, 0, 0, messageBytes));
      const { data, sw } = parse(raw);
      checkSw(sw, 'THRESHOLD_BEGIN');
      const rCard = data.slice(0, 32);
      // Phone computes R_phone, S_phone, sends back
      // ... full impl in ThresholdService
      return rCard;
    });
  }

  private async select(t: TransceiveFn): Promise<void> {
    const raw = await t(new Uint8Array([0x00, 0xa4, 0x04, 0x00, HORQRUX_AID.length, ...HORQRUX_AID, 0x00]));
    checkSw(parse(raw).sw, 'SELECT');
  }
}

// ---- helpers ----

function apdu(cla: number, ins: number, p1: number, p2: number, data?: Uint8Array, le?: number): Uint8Array {
  const d = data ? data.length : 0;
  const out = new Uint8Array(4 + (d ? 1 + d : 0) + (le !== undefined ? 1 : 0));
  let i = 0;
  out[i++] = cla; out[i++] = ins; out[i++] = p1; out[i++] = p2;
  if (d) { out[i++] = d & 0xff; out.set(data!, i); i += d; }
  if (le !== undefined) out[i++] = le & 0xff;
  return out;
}

function parse(raw: Uint8Array): { data: Uint8Array; sw: number } {
  return { data: raw.slice(0, raw.length - 2), sw: (raw[raw.length - 2] << 8) | raw[raw.length - 1] };
}

function checkSw(sw: number, cmd: string) {
  if (sw !== 0x9000) throw new Error(`${cmd} failed: SW=0x${sw.toString(16)}`);
}

function hex(b: Uint8Array): string {
  return Array.from(b).map((x) => x.toString(16).padStart(2, '0')).join('');
}

function parseSchemes(bitmap: number): string[] {
  const s: string[] = [];
  if (bitmap & 1) s.push('Ed25519');
  if (bitmap & 2) s.push('ML-DSA-44');
  if (bitmap & 4) s.push('ML-DSA-65');
  if (bitmap & 8) s.push('FN-DSA-512');
  return s;
}

export default HorqruxCard;
export {
  SOLANA_CHAINS,
  WALLET_STANDARD_FEATURES,
  COMPAT_MATRIX,
  walletStandardDescriptor,
  isUniversalProgram,
} from './ecosystem';
export type { WalletStandardDescriptor, CompatEntry } from './ecosystem';
export {
  EXPLORERS,
  KNOWN_PROGRAMS,
  SUPPORTED_STACKS,
  explorerTxUrl,
  explorerAddressUrl,
  isX402Response,
  parseX402Challenge,
  encodeX402Payment,
  lookupProgram,
} from './stacks';
export type { Cluster, X402Challenge, KnownProgram } from './stacks';
export {
  ED25519_L,
  MLDSA_Q,
  mod,
  addMod,
  subMod,
  mulMod,
  invMod,
  bytesToScalar,
  scalarToBytes,
  evalPolyMod,
  lagrangeAtZero,
  shamirSplit,
} from './scalar';
export type { SharePoint } from './scalar';
export { slip39Split, slip39Recover, slip39Validate } from './slip39';
export type { Slip39Share } from './slip39';
export { attestationMessage, verifyAttestation, signAttestation } from './genuine';
export type { Attestation } from './genuine';
export { checkGenuine, packagingSealHash, verifyPackagingSeal } from './genuine';
export type { GenuineReport } from './genuine';
export { batchCoefficients, batchVerify, StreamingVerify } from './pqbatch';
export type { BatchItem, StreamFrame } from './pqbatch';
export { encodeBatchInstruction, encodeSnarkInstruction, aggregateBatch, aggregateInputHash } from './aggregate';
export type { AggregatedProof } from './aggregate';
