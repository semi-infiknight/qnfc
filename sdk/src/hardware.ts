/**
 * Hardware tiers + stock-chip registry — one wallet, any NFC chip on the market.
 *
 * Horqrux detects what you tap and adapts:
 *   FULL           JavaCard secure element (Horqrux PCB / JCOP 4, SLE 78, SmartCafe):
 *                  all PQC on-card (ML-DSA-44/87, FN-DSA-512, Ed25519)
 *   SECURE_MODULE  certified secure module with fixed applets (SE050/051/052,
 *                  STSAFE-A110/120, OPTIGA Trust M/X): keys in SE, signing SE-assisted
 *   LITE           normal NFC chips (NTAG 424 DNA, DESFire EV3, MIFARE Plus, ST25DV):
 *                  AES/EV2 channel, encrypted key share, PQC signing phone-side (2-of-2)
 *   PHONE_ONLY     no usable card: Secure Enclave / Keystore only, Ed25519
 *
 * detectStockChip() auto-identifies the chip when it answers standard probes
 * (HRCX applet SELECT, ISO GetVersion 0x60). Every other stock chip is in
 * STOCK_CHIPS with full capabilities and can be picked manually in the app.
 */

export const HORQRUX_APPLET_AID = [0xa0, 0x00, 0x00, 0x03, 0x08, 0x48, 0x52, 0x43, 0x58, 0x01];
export const NTAG424_AID = [0xd2, 0x76, 0x00, 0x00, 0x85, 0x01, 0x01];

export enum HardwareTier {
  FULL = 'full',
  SECURE_MODULE = 'secure-module',
  LITE = 'lite',
  PHONE_ONLY = 'phone-only',
}

export type SigningMode = 'on-card' | 'se-assisted' | 'phone-side-threshold' | 'phone-only';

export interface HardwareCapabilities {
  tier: HardwareTier;
  label: string;
  chip: string;
  unitCostUsd: string;
  onCardPqc: boolean;
  onCardEd25519: boolean;
  thresholdOnCard: boolean;
  secureChannel: string;
  sdmTapToPay: boolean;
  firmwareUpdates: boolean;
  certification: string;
  signingMode: SigningMode;
  description: string;
}

export type StockChipId =
  | 'horqrux-full'
  | 'jcop4'
  | 'sle78'
  | 'smartcafe'
  | 'se050'
  | 'stsafe-a110'
  | 'optiga-trust-m'
  | 'ntag424dna'
  | 'desfire-ev3'
  | 'mifare-plus'
  | 'ntag21x'
  | 'st25dv'
  | 'unknown';

export interface StockChip extends HardwareCapabilities {
  id: StockChipId;
  vendor: string;
  autoDetect: 'applet-select' | 'get-version' | 'manual';
}

export const STOCK_CHIPS: Record<StockChipId, StockChip> = {
  'horqrux-full': {
    id: 'horqrux-full',
    vendor: 'Horqrux (custom PCB)',
    tier: HardwareTier.FULL,
    label: 'Horqrux Full',
    chip: 'JCOP 4 / SLC38 on custom PCB (HeyPCB)',
    unitCostUsd: '~3.50',
    onCardPqc: true,
    onCardEd25519: true,
    thresholdOnCard: true,
    secureChannel: 'SCP02 + hybrid ML-KEM-768 (PqSecureChannel)',
    sdmTapToPay: true,
    firmwareUpdates: true,
    certification: 'EAL6+ target (EMVCo path)',
    signingMode: 'on-card',
    autoDetect: 'applet-select',
    description:
      'Full post-quantum wallet on-card. ML-DSA-44 + FN-DSA-512 + Ed25519 hybrid signing, threshold keys, DKG backup, signed firmware updates.',
  },
  jcop4: {
    id: 'jcop4',
    vendor: 'NXP',
    tier: HardwareTier.FULL,
    label: 'JCOP 4 (bare SE)',
    chip: 'NXP JCOP 4 / SmartMX',
    unitCostUsd: '~3.50',
    onCardPqc: true,
    onCardEd25519: true,
    thresholdOnCard: true,
    secureChannel: 'SCP02/SCP03 + custom PQC channel',
    sdmTapToPay: true,
    firmwareUpdates: true,
    certification: 'CC EAL6+',
    signingMode: 'on-card',
    autoDetect: 'manual',
    description: 'Same tier as Horqrux Full on a stock NXP JavaCard — flash the Horqrux applet.',
  },
  sle78: {
    id: 'sle78',
    vendor: 'Infineon',
    tier: HardwareTier.FULL,
    label: 'SLE 78 (JavaCard)',
    chip: 'Infineon SLE 78',
    unitCostUsd: '~3.00',
    onCardPqc: true,
    onCardEd25519: true,
    thresholdOnCard: true,
    secureChannel: 'SCP + custom PQC channel',
    sdmTapToPay: true,
    firmwareUpdates: true,
    certification: 'CC EAL6+',
    signingMode: 'on-card',
    autoDetect: 'manual',
    description: 'Infineon JavaCard alternative — flash the Horqrux applet.',
  },
  smartcafe: {
    id: 'smartcafe',
    vendor: 'G&D / Samsung',
    tier: HardwareTier.FULL,
    label: 'SmartCafe / S3 (JavaCard)',
    chip: 'G&D SmartCafe, Samsung S3CCxx',
    unitCostUsd: '~3.00',
    onCardPqc: true,
    onCardEd25519: true,
    thresholdOnCard: true,
    secureChannel: 'SCP + custom PQC channel',
    sdmTapToPay: true,
    firmwareUpdates: true,
    certification: 'CC EAL5+/EAL6+',
    signingMode: 'on-card',
    autoDetect: 'manual',
    description: 'Other stock JavaCard secure elements — flash the Horqrux applet.',
  },
  se050: {
    id: 'se050',
    vendor: 'NXP',
    tier: HardwareTier.SECURE_MODULE,
    label: 'SE050/051/052',
    chip: 'NXP EdgeLock SE050 / SE051 / SE052',
    unitCostUsd: '~2.50',
    onCardPqc: false,
    onCardEd25519: true,
    thresholdOnCard: false,
    secureChannel: 'AES-128 SCP03 + session keys',
    sdmTapToPay: false,
    firmwareUpdates: false,
    certification: 'CC EAL6+',
    signingMode: 'se-assisted',
    autoDetect: 'manual',
    description:
      'Certified secure module with fixed applets. Ed25519 can run in the SE; ML-DSA runs phone-side, gated by SE-held key share (2-of-2).',
  },
  'stsafe-a110': {
    id: 'stsafe-a110',
    vendor: 'STMicroelectronics',
    tier: HardwareTier.SECURE_MODULE,
    label: 'STSAFE-A110/A120',
    chip: 'ST STSAFE-A110 / A120',
    unitCostUsd: '~1.80',
    onCardPqc: false,
    onCardEd25519: true,
    thresholdOnCard: false,
    secureChannel: 'AES-128 secure channel + ECC sigs',
    sdmTapToPay: false,
    firmwareUpdates: false,
    certification: 'CC EAL5+',
    signingMode: 'se-assisted',
    autoDetect: 'manual',
    description: 'ST secure element, host-driven commands. Same SE-assisted model as SE050.',
  },
  'optiga-trust-m': {
    id: 'optiga-trust-m',
    vendor: 'Infineon',
    tier: HardwareTier.SECURE_MODULE,
    label: 'OPTIGA Trust M/X',
    chip: 'Infineon OPTIGA Trust M / Trust X',
    unitCostUsd: '~1.50',
    onCardPqc: false,
    onCardEd25519: true,
    thresholdOnCard: false,
    secureChannel: 'ECC/AES protected commands',
    sdmTapToPay: false,
    firmwareUpdates: true,
    certification: 'CC EAL4+',
    signingMode: 'se-assisted',
    autoDetect: 'manual',
    description: 'Infineon OPTIGA — I2C/SPI secure element, firmware upgradable, SE-assisted signing.',
  },
  ntag424dna: {
    id: 'ntag424dna',
    vendor: 'NXP',
    tier: HardwareTier.LITE,
    label: 'Horqrux Lite (NTAG 424 DNA)',
    chip: 'NXP NTAG 424 DNA / TagTamper',
    unitCostUsd: '~0.50',
    onCardPqc: false,
    onCardEd25519: false,
    thresholdOnCard: false,
    secureChannel: 'AES-128 EV2 mutual auth + CMAC',
    sdmTapToPay: true,
    firmwareUpdates: false,
    certification: 'NXP certified',
    signingMode: 'phone-side-threshold',
    autoDetect: 'get-version',
    description:
      '2-of-2 threshold: card holds AES-encrypted share A (released only after EV2 auth), phone holds share B and runs ML-DSA-44. SDM tap-to-pay URL.',
  },
  'desfire-ev3': {
    id: 'desfire-ev3',
    vendor: 'NXP',
    tier: HardwareTier.LITE,
    label: 'Horqrux Lite (DESFire EV3)',
    chip: 'NXP MIFARE DESFire EV3',
    unitCostUsd: '~1.20',
    onCardPqc: false,
    onCardEd25519: false,
    thresholdOnCard: false,
    secureChannel: 'AES-128 EV2 + CMAC, app files',
    sdmTapToPay: true,
    firmwareUpdates: false,
    certification: 'CC EAL4+/EAL5+',
    signingMode: 'phone-side-threshold',
    autoDetect: 'get-version',
    description: 'Stronger than NTAG: more memory, multiple app files, transaction MACs. Same Lite model.',
  },
  'mifare-plus': {
    id: 'mifare-plus',
    vendor: 'NXP',
    tier: HardwareTier.LITE,
    label: 'Horqrux Lite (MIFARE Plus)',
    chip: 'NXP MIFARE Plus EV1',
    unitCostUsd: '~0.80',
    onCardPqc: false,
    onCardEd25519: false,
    thresholdOnCard: false,
    secureChannel: 'AES-128 EV1/EV2',
    sdmTapToPay: true,
    firmwareUpdates: false,
    certification: 'CC EAL4+',
    signingMode: 'phone-side-threshold',
    autoDetect: 'manual',
    description: 'Cheaper AES tag, same Lite 2-of-2 model as NTAG 424 DNA.',
  },
  ntag21x: {
    id: 'ntag21x',
    vendor: 'NXP',
    tier: HardwareTier.LITE,
    label: 'NTAG 213/215/216 (plain)',
    chip: 'NXP NTAG 213 / 215 / 216',
    unitCostUsd: '~0.20',
    onCardPqc: false,
    onCardEd25519: false,
    thresholdOnCard: false,
    secureChannel: 'none (plain NDEF, optional 32-bit password)',
    sdmTapToPay: true,
    firmwareUpdates: false,
    certification: 'none',
    signingMode: 'phone-side-threshold',
    autoDetect: 'get-version',
    description: 'Cheapest option: no AES, but SDM tap URL + password-protected file still gives a physical tap factor.',
  },
  st25dv: {
    id: 'st25dv',
    vendor: 'STMicroelectronics',
    tier: HardwareTier.LITE,
    label: 'Horqrux Lite (ST25DV)',
    chip: 'ST ST25DV dynamic NFC tag',
    unitCostUsd: '~0.40',
    onCardPqc: false,
    onCardEd25519: false,
    thresholdOnCard: false,
    secureChannel: 'password + optional RF/I2C lock',
    sdmTapToPay: true,
    firmwareUpdates: false,
    certification: 'none',
    signingMode: 'phone-side-threshold',
    autoDetect: 'manual',
    description: 'ST dynamic tag with GPO interrupt and I2C — tap factor + URL, phone does the crypto.',
  },
  unknown: {
    id: 'unknown',
    vendor: '—',
    tier: HardwareTier.PHONE_ONLY,
    label: 'Phone only (no card)',
    chip: 'Secure Enclave / StrongBox Keystore',
    unitCostUsd: '0',
    onCardPqc: false,
    onCardEd25519: false,
    thresholdOnCard: false,
    secureChannel: 'none (OS keystore isolation)',
    sdmTapToPay: false,
    firmwareUpdates: false,
    certification: 'TEE/SE backed by OS',
    signingMode: 'phone-only',
    autoDetect: 'manual',
    description: 'Fallback when no recognizable card is tapped. Ed25519 only, keys in phone secure hardware.',
  },
};

export const HARDWARE_PROFILES: Record<HardwareTier, HardwareCapabilities> = {
  [HardwareTier.FULL]: STOCK_CHIPS['horqrux-full'],
  [HardwareTier.SECURE_MODULE]: STOCK_CHIPS['se050'],
  [HardwareTier.LITE]: STOCK_CHIPS['ntag424dna'],
  [HardwareTier.PHONE_ONLY]: STOCK_CHIPS['unknown'],
};

export type TransceiveFn = (apdu: Uint8Array) => Promise<Uint8Array>;

function statusWord(resp: Uint8Array): number {
  if (resp.length < 2) return 0;
  return (resp[resp.length - 2] << 8) | resp[resp.length - 1];
}

export function isAppletSelectOk(resp: Uint8Array): boolean {
  return statusWord(resp) === 0x9000;
}

export function isNtag424(resp: Uint8Array): boolean {
  return statusWord(resp) === 0x91af;
}

/**
 * Auto-detect a stock chip via standard probes:
 *   1. SELECT the Horqrux applet AID -> horqrux-full
 *   2. raw GetVersion (0x60): NXP vendor 0x04, productType 0x01 -> DESFire EV3,
 *      productType 0x00 -> NTAG family (424 DNA / 21x)
 *   3. otherwise -> unknown (phone-only)
 */
export async function detectStockChip(t: TransceiveFn): Promise<StockChip> {
  try {
    const sel = await t(
      new Uint8Array([0x00, 0xa4, 0x04, 0x00, HORQRUX_APPLET_AID.length, ...HORQRUX_APPLET_AID, 0x00])
    );
    if (isAppletSelectOk(sel)) return STOCK_CHIPS['horqrux-full'];
  } catch {
    // keep probing
  }
  try {
    const v = await t(new Uint8Array([0x60]));
    if (isNtag424(v)) {
      const body = v.slice(0, v.length - 2);
      if (body.length >= 2 && body[0] === 0x04 && body[1] === 0x01) return STOCK_CHIPS['desfire-ev3'];
      return STOCK_CHIPS['ntag424dna'];
    }
  } catch {
    // keep probing
  }
  return STOCK_CHIPS['unknown'];
}

export async function detectHardwareTier(t: TransceiveFn): Promise<HardwareTier> {
  return (await detectStockChip(t)).tier;
}
