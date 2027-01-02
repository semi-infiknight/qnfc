/**
 * ApduClient — Low-level APDU command construction and chunking for Horqrux card.
 *
 * Handles the chunked transaction signing protocol:
 *   SIGN_TX_BEGIN → SIGN_TX_CHUNK* → SIGN_TX_FINALIZE
 */

export const HORQRUX_AID = [0xa0, 0x00, 0x00, 0x03, 0x08, 0x48, 0x52, 0x43, 0x58, 0x01];

export const CLA = {
  ISO: 0x00,
  PROPRIETARY: 0x80,
} as const;

export const INS = {
  GET_INFO: 0x10,
  GENERATE_KEYS: 0x20,
  IMPORT_SEED: 0x22,
  GET_PUBKEY: 0x30,
  SIGN_TX_BEGIN: 0x40,
  SIGN_TX_CHUNK: 0x41,
  SIGN_TX_FINALIZE: 0x42,
  VERIFY_PIN: 0x50,
  CHANGE_PIN: 0x51,
  RESET: 0x60,
  GET_ATTESTATION: 0x70,
} as const;

export const MAX_CHUNK_SIZE = 240;
export const ED25519_SIG_LEN = 64;
export const MLDSA44_SIG_LEN = 2420;
export const MLDSA44_PK_LEN = 1312;
export const ED25519_PK_LEN = 32;

export interface CardInfo {
  versionMajor: number;
  versionMinor: number;
  versionPatch: number;
  supportedSchemes: number;
  cardUid: Uint8Array;
  eepromFree: number;
  ramFree: number;
  pinVerified: boolean;
  keysInitialized: boolean;
}

export interface HybridSignature {
  ed25519: Uint8Array;
  mlDsa44: Uint8Array;
}

export type ApduResponse = {
  data: Uint8Array;
  sw: number;
};

export type TransceiveFn = (command: Uint8Array) => Promise<Uint8Array>;

/** Build a C-APDU byte array. */
export function buildApdu(
  cla: number,
  ins: number,
  p1: number,
  p2: number,
  data?: Uint8Array,
  le?: number
): Uint8Array {
  const dataLen = data ? data.length : 0;
  const hasLe = le !== undefined;
  const apdu = new Uint8Array(4 + (dataLen > 0 ? 1 + dataLen : 0) + (hasLe ? 1 : 0));
  let i = 0;
  apdu[i++] = cla;
  apdu[i++] = ins;
  apdu[i++] = p1;
  apdu[i++] = p2;
  if (dataLen > 0) {
    apdu[i++] = dataLen & 0xff;
    apdu.set(data!, i);
    i += dataLen;
  }
  if (hasLe) {
    apdu[i++] = le & 0xff;
  }
  return apdu;
}

/** Parse R-APDU: last 2 bytes are status word. */
export function parseResponse(raw: Uint8Array): ApduResponse {
  if (raw.length < 2) {
    throw new Error('APDU response too short');
  }
  const sw = (raw[raw.length - 2] << 8) | raw[raw.length - 1];
  const data = raw.slice(0, raw.length - 2);
  return { data, sw };
}

export function isSuccess(sw: number): boolean {
  return sw === 0x9000;
}

export class ApduClient {
  constructor(private transceive: TransceiveFn) {}

  async selectApplet(): Promise<void> {
    const apdu = buildApdu(CLA.ISO, 0xa4, 0x04, 0x00, new Uint8Array(HORQRUX_AID), 0x00);
    const raw = await this.transceive(apdu);
    const { sw } = parseResponse(raw);
    if (!isSuccess(sw)) {
      throw new Error(`SELECT failed: SW=${sw.toString(16)}`);
    }
  }

  async getInfo(): Promise<CardInfo> {
    const apdu = buildApdu(CLA.PROPRIETARY, INS.GET_INFO, 0x00, 0x00, undefined, 0x00);
    const raw = await this.transceive(apdu);
    const { data, sw } = parseResponse(raw);
    if (!isSuccess(sw)) throw new Error(`GET_INFO failed: SW=${sw.toString(16)}`);

    let i = 0;
    const versionMajor = data[i++];
    const versionMinor = data[i++];
    const versionPatch = data[i++];
    const supportedSchemes = (data[i] << 8) | data[i + 1];
    i += 2;
    const uidLen = data[i++];
    const cardUid = data.slice(i, i + uidLen);
    i += uidLen;
    const eepromFree = (data[i] << 8) | data[i + 1];
    i += 2;
    const ramFree = (data[i] << 8) | data[i + 1];
    i += 2;
    const pinVerified = data[i++] === 1;
    const keysInitialized = data[i++] === 1;

    return {
      versionMajor, versionMinor, versionPatch,
      supportedSchemes, cardUid, eepromFree, ramFree,
      pinVerified, keysInitialized,
    };
  }

  async generateKeys(): Promise<{ ed25519PkHash: Uint8Array; mlDsaPkHash: Uint8Array }> {
    const apdu = buildApdu(CLA.PROPRIETARY, INS.GENERATE_KEYS, 0x00, 0x00, undefined, 0x00);
    const raw = await this.transceive(apdu);
    const { data, sw } = parseResponse(raw);
    if (!isSuccess(sw)) throw new Error(`GENERATE_KEYS failed: SW=${sw.toString(16)}`);
    return {
      ed25519PkHash: data.slice(1, 33),
      mlDsaPkHash: data.slice(33, 65),
    };
  }

  async getEd25519Pubkey(): Promise<Uint8Array> {
    const apdu = buildApdu(CLA.PROPRIETARY, INS.GET_PUBKEY, 0x01, 0x00, undefined, ED25519_PK_LEN);
    const raw = await this.transceive(apdu);
    const { data, sw } = parseResponse(raw);
    if (!isSuccess(sw)) throw new Error(`GET_PUBKEY(Ed25519) failed: SW=${sw.toString(16)}`);
    return data;
  }

  async getMlDsaPubkey(): Promise<Uint8Array> {
    const chunks: Uint8Array[] = [];
    const numChunks = Math.ceil(MLDSA44_PK_LEN / MAX_CHUNK_SIZE);
    for (let i = 0; i < numChunks; i++) {
      const apdu = buildApdu(CLA.PROPRIETARY, INS.GET_PUBKEY, 0x02, i, undefined, 0x00);
      const raw = await this.transceive(apdu);
      const { data, sw } = parseResponse(raw);
      if (!isSuccess(sw)) throw new Error(`GET_PUBKEY(ML-DSA chunk ${i}) failed: SW=${sw.toString(16)}`);
      chunks.push(data);
    }
    const total = chunks.reduce((sum, c) => sum + c.length, 0);
    const result = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      result.set(chunk, offset);
      offset += chunk.length;
    }
    return result.slice(0, MLDSA44_PK_LEN);
  }

  async verifyPin(pin: string): Promise<{ success: boolean; remainingTries: number }> {
    const pinBytes = new Uint8Array(pin.split('').map((c) => c.charCodeAt(0)));
    const apdu = buildApdu(CLA.PROPRIETARY, INS.VERIFY_PIN, 0x00, 0x00, pinBytes, 0x01);
    const raw = await this.transceive(apdu);
    const { data, sw } = parseResponse(raw);
    if (sw === 0x9000) {
      return { success: true, remainingTries: data.length > 0 ? data[0] : 5 };
    }
    if ((sw & 0xfff0) === 0x63c0) {
      return { success: false, remainingTries: sw & 0x0f };
    }
    throw new Error(`VERIFY_PIN failed: SW=${sw.toString(16)}`);
  }

  /**
   * Sign a Solana transaction message using the chunked protocol.
   * Returns hybrid Ed25519 + ML-DSA-44 signatures.
   */
  async signTransaction(
    messageBytes: Uint8Array,
    txVersion: number = 0x80,
    numSigners: number = 1,
    signerIndex: number = 0
  ): Promise<HybridSignature> {
    // Step 1: SIGN_TX_BEGIN
    const meta = new Uint8Array(8);
    const dv = new DataView(meta.buffer);
    dv.setUint32(0, messageBytes.length, false); // big-endian total length
    meta[4] = numSigners;
    meta[5] = signerIndex;
    meta[6] = txVersion;
    meta[7] = 0;

    const beginApdu = buildApdu(CLA.PROPRIETARY, INS.SIGN_TX_BEGIN, 0x00, 0x00, meta, 0x02);
    const beginRaw = await this.transceive(beginApdu);
    const beginResp = parseResponse(beginRaw);
    if (!isSuccess(beginResp.sw)) {
      throw new Error(`SIGN_TX_BEGIN failed: SW=${beginResp.sw.toString(16)}`);
    }

    // Step 2: SIGN_TX_CHUNK for all full chunks
    const numFullChunks = Math.floor(messageBytes.length / MAX_CHUNK_SIZE);
    for (let i = 0; i < numFullChunks; i++) {
      const chunk = messageBytes.slice(i * MAX_CHUNK_SIZE, (i + 1) * MAX_CHUNK_SIZE);
      const chunkApdu = buildApdu(CLA.PROPRIETARY, INS.SIGN_TX_CHUNK, i & 0xff, 0x00, chunk, 0x00);
      const chunkRaw = await this.transceive(chunkApdu);
      const chunkResp = parseResponse(chunkRaw);
      if (!isSuccess(chunkResp.sw)) {
        throw new Error(`SIGN_TX_CHUNK ${i} failed: SW=${chunkResp.sw.toString(16)}`);
      }
    }

    // Step 3: SIGN_TX_FINALIZE with the last (partial) chunk + total length
    const remainder = messageBytes.length % MAX_CHUNK_SIZE;
    const lastChunk = messageBytes.slice(numFullChunks * MAX_CHUNK_SIZE);
    const finalData = new Uint8Array(remainder + 4);
    finalData.set(lastChunk, 0);
    const fdv = new DataView(finalData.buffer);
    fdv.setUint32(remainder, messageBytes.length, false);

    const finalApdu = buildApdu(
      CLA.PROPRIETARY, INS.SIGN_TX_FINALIZE, 0x00, 0x00, finalData, 0x00
    );
    const finalRaw = await this.transceive(finalApdu);
    const finalResp = parseResponse(finalRaw);
    if (!isSuccess(finalResp.sw)) {
      throw new Error(`SIGN_TX_FINALIZE failed: SW=${finalResp.sw.toString(16)}`);
    }

    // Parse: [ed25519_sig(64) | mldsa_len(2, BE) | mldsa_sig(N)]
    const data = finalResp.data;
    const ed25519 = data.slice(0, ED25519_SIG_LEN);
    const mlLen = (data[ED25519_SIG_LEN] << 8) | data[ED25519_SIG_LEN + 1];
    const mlDsa44 = data.slice(ED25519_SIG_LEN + 2, ED25519_SIG_LEN + 2 + mlLen);

    return { ed25519, mlDsa44 };
  }

  async resetCard(pin: string): Promise<void> {
    const pinBytes = new Uint8Array(pin.split('').map((c) => c.charCodeAt(0)));
    const data = new Uint8Array(pinBytes.length + 1);
    data.set(pinBytes, 0);
    data[pinBytes.length] = 0xff;
    const apdu = buildApdu(CLA.PROPRIETARY, INS.RESET, 0x00, 0x00, data, 0x01);
    const raw = await this.transceive(apdu);
    const { sw } = parseResponse(raw);
    if (!isSuccess(sw)) throw new Error(`RESET failed: SW=${sw.toString(16)}`);
  }
}
