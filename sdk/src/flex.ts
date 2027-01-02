/**
 * Flex layer — one wallet, every axis configurable.
 *
 * resolveFlex() merges user choices with auto-detected reality across four axes:
 *   transport  how bytes move: NFC, BLE, animated QR (air-gap), USB/CCID
 *   chip       which silicon (see hardware.ts STOCK_CHIPS)
 *   chain      which network (Solana today, registry open for more)
 *   scheme     which signature scheme for the current network state
 *               (SIMD-0759 typed signers: 0x00 Ed25519, 0x01 ML-DSA-44,
 *                0x02 FN-DSA-512 precompile, 0xFE Q-Day recovery, hybrid)
 */

import { HardwareTier, StockChip, STOCK_CHIPS, StockChipId } from './hardware';

export enum Transport {
  Auto = 'auto',
  Nfc = 'nfc',
  Ble = 'ble',
  Qr = 'qr',
  Usb = 'usb',
}

export enum SchemeId {
  Ed25519 = 0x00,
  MlDsa44 = 0x01,
  FnDsa512 = 0x02,
  Hybrid = 'hybrid',
  QDayRecovery = 0xfe,
}

export type ChainId = 'solana' | string;

export interface ChainAdapter {
  id: ChainId;
  name: string;
  defaultScheme: SchemeId | string;
  states: string[];
  schemeForState(state: string): SchemeId | string;
}

export const CHAIN_ADAPTERS: Record<string, ChainAdapter> = {
  solana: {
    id: 'solana',
    name: 'Solana',
    defaultScheme: SchemeId.Ed25519,
    states: ['legacy', 'v1', 'pqc-v2', 'size-8kb', 'size-12kb', 'qday'],
    schemeForState(state: string): SchemeId {
      const s = state.toLowerCase();
      if (s.includes('qday')) return SchemeId.QDayRecovery;
      if (s.includes('pqc') || s.includes('size')) return SchemeId.Hybrid;
      return SchemeId.Ed25519;
    },
  },
};

export function registerChainAdapter(adapter: ChainAdapter): void {
  CHAIN_ADAPTERS[adapter.id] = adapter;
}

export interface FlexOptions {
  transport?: Transport;
  chip?: StockChipId;
  chain?: ChainId;
  scheme?: SchemeId | string | 'auto';
  state?: string;
}

export interface ResolvedFlex {
  transport: Transport;
  chip: StockChip;
  tier: HardwareTier;
  chain: ChainAdapter;
  scheme: SchemeId | string;
}

export function resolveFlex(opts: FlexOptions = {}): ResolvedFlex {
  const chip = STOCK_CHIPS[opts.chip ?? 'unknown'];
  const chain = CHAIN_ADAPTERS[opts.chain ?? 'solana'];
  const scheme =
    opts.scheme && opts.scheme !== 'auto'
      ? opts.scheme
      : chain.schemeForState(opts.state ?? 'legacy');
  return {
    transport: opts.transport ?? Transport.Auto,
    chip,
    tier: chip.tier,
    chain,
    scheme,
  };
}

export function availableTransports(hasNfc: boolean, hasBle: boolean, hasUsb: boolean): Transport[] {
  const t: Transport[] = [];
  if (hasNfc) t.push(Transport.Nfc);
  if (hasBle) t.push(Transport.Ble);
  if (hasUsb) t.push(Transport.Usb);
  t.push(Transport.Qr);
  return t;
}
