/**
 * Hardware tiers — one wallet, multiple NFC chips.
 *
 * Horqrux detects which hardware is tapped and adapts:
 *   FULL       custom Horqrux PCB / JCOP 4 secure element, JavaCard applet,
 *              all PQC on-card (ML-DSA-44/87, FN-DSA-512, Ed25519)
 *   LITE       normal NFC chip (NTAG 424 DNA): EV2 AES channel, SDM tap URL,
 *              encrypted key share on card, PQC signing phone-side (2-of-2)
 *   PHONE_ONLY no card tapped: Secure Enclave / Keystore only, legacy
 *              Ed25519 signing, no hardware root of trust
 */

export const HORQRUX_APPLET_AID = [0xa0, 0x00, 0x00, 0x03, 0x08, 0x48, 0x52, 0x43, 0x58, 0x01];
export const NTAG424_AID = [0xd2, 0x76, 0x00, 0x00, 0x85, 0x01, 0x01];

export enum HardwareTier {
  FULL = 'full',
  LITE = 'lite',
  PHONE_ONLY = 'phone-only',
}

export type SigningMode = 'on-card' | 'phone-side-threshold' | 'phone-only';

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

export const HARDWARE_PROFILES: Record<HardwareTier, HardwareCapabilities> = {
  [HardwareTier.FULL]: {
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
    description:
      'Full post-quantum wallet on-card. ML-DSA-44 + FN-DSA-512 + Ed25519 hybrid signing, threshold keys, DKG backup, signed firmware updates.',
  },
  [HardwareTier.LITE]: {
    tier: HardwareTier.LITE,
    label: 'Horqrux Lite',
    chip: 'NXP NTAG 424 DNA (normal NFC chip)',
    unitCostUsd: '~0.50',
    onCardPqc: false,
    onCardEd25519: false,
    thresholdOnCard: false,
    secureChannel: 'AES-128 EV2 mutual auth + CMAC',
    sdmTapToPay: true,
    firmwareUpdates: false,
    certification: 'NXP certified',
    signingMode: 'phone-side-threshold',
    description:
      '2-of-2 threshold: card holds AES-encrypted share A (released only after EV2 auth), phone holds share B in Secure Enclave and runs ML-DSA-44. SDM tap-to-pay URL.',
  },
  [HardwareTier.PHONE_ONLY]: {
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
    description:
      'Fallback when no card is tapped. Ed25519 only, keys in the phone secure hardware. Not post-quantum rooted in hardware.',
  },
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

export async function detectHardwareTier(t: TransceiveFn): Promise<HardwareTier> {
  try {
    const sel = await t(
      new Uint8Array([0x00, 0xa4, 0x04, 0x00, HORQRUX_APPLET_AID.length, ...HORQRUX_APPLET_AID, 0x00])
    );
    if (isAppletSelectOk(sel)) return HardwareTier.FULL;
  } catch {
    // fall through to NTAG probe
  }
  try {
    const v = await t(new Uint8Array([0x60]));
    if (isNtag424(v)) return HardwareTier.LITE;
  } catch {
    // fall through to phone-only
  }
  return HardwareTier.PHONE_ONLY;
}
