import {
  Transport,
  SchemeId,
  CHAIN_ADAPTERS,
  registerChainAdapter,
  resolveFlex,
  availableTransports,
} from '../src/flex';
import { HardwareTier } from '../src/hardware';

describe('resolveFlex', () => {
  it('defaults to solana/legacy/ed25519 with NFC transport', () => {
    const r = resolveFlex();
    expect(r.chain.id).toBe('solana');
    expect(r.scheme).toBe(SchemeId.Ed25519);
    expect(r.transport).toBe(Transport.Auto);
    expect(r.tier).toBe(HardwareTier.PHONE_ONLY);
  });

  it('maps Solana network states to schemes', () => {
    const sol = CHAIN_ADAPTERS['solana'];
    expect(sol.schemeForState('legacy')).toBe(SchemeId.Ed25519);
    expect(sol.schemeForState('v1_4096')).toBe(SchemeId.Ed25519);
    expect(sol.schemeForState('pqc_v2')).toBe(SchemeId.Hybrid);
    expect(sol.schemeForState('size_8192')).toBe(SchemeId.Hybrid);
    expect(sol.schemeForState('qday_recovery')).toBe(SchemeId.QDayRecovery);
  });

  it('honors explicit overrides on every axis', () => {
    const r = resolveFlex({
      transport: Transport.Qr,
      chip: 'se050',
      chain: 'solana',
      scheme: SchemeId.MlDsa44,
      state: 'legacy',
    });
    expect(r.transport).toBe(Transport.Qr);
    expect(r.chip.id).toBe('se050');
    expect(r.tier).toBe(HardwareTier.SECURE_MODULE);
    expect(r.scheme).toBe(SchemeId.MlDsa44);
  });

  it('scheme auto follows state when scheme is auto', () => {
    expect(resolveFlex({ scheme: 'auto', state: 'qday_recovery' }).scheme).toBe(SchemeId.QDayRecovery);
    expect(resolveFlex({ scheme: 'auto', state: 'pqc_v2' }).scheme).toBe(SchemeId.Hybrid);
  });
});

describe('chain registry', () => {
  it('lets third parties register new chains', () => {
    registerChainAdapter({
      id: 'test-chain',
      name: 'Test Chain',
      defaultScheme: SchemeId.Ed25519,
      states: ['genesis'],
      schemeForState: () => SchemeId.MlDsa44,
    });
    expect(CHAIN_ADAPTERS['test-chain'].schemeForState('genesis')).toBe(SchemeId.MlDsa44);
    expect(resolveFlex({ chain: 'test-chain' }).scheme).toBe(SchemeId.MlDsa44);
  });
});

describe('availableTransports', () => {
  it('always includes QR as the air-gap fallback', () => {
    expect(availableTransports(false, false, false)).toEqual([Transport.Qr]);
    expect(availableTransports(true, true, true)).toEqual([Transport.Nfc, Transport.Ble, Transport.Usb, Transport.Qr]);
  });
});
