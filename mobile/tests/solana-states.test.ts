/**
 * Tests for universal Solana-state signing: every state maps to the right tx format.
 */

import { SolanaStateService, SolanaState } from '../src/services/SolanaStateService';
import { V2TransactionService } from '../src/services/V2TransactionService';

describe('Solana state rules', () => {
  it('legacy state: 1232B limit, ed25519 only', () => {
    const r = SolanaStateService.rulesFor(SolanaState.LEGACY);
    expect(r.maxTxBytes).toBe(1232);
    expect(r.ed25519Enabled).toBe(true);
    expect(r.typedSignersEnabled).toBe(false);
    expect(r.recommendedScheme).toBe('ed25519');
  });

  it('PQC v2 state: 4096B, typed signers, hybrid recommended', () => {
    const r = SolanaStateService.rulesFor(SolanaState.PQC_V2);
    expect(r.typedSignersEnabled).toBe(true);
    expect(r.recommendedScheme).toBe('hybrid');
  });

  it('8KB state: 8192B limit', () => {
    expect(SolanaStateService.rulesFor(SolanaState.SIZE_8KB).maxTxBytes).toBe(8192);
  });

  it('12KB state: 12288B limit', () => {
    expect(SolanaStateService.rulesFor(SolanaState.SIZE_12KB).maxTxBytes).toBe(12288);
  });

  it('Q-Day state: ed25519 disabled, recovery enabled', () => {
    const r = SolanaStateService.rulesFor(SolanaState.QDAY);
    expect(r.ed25519Enabled).toBe(false);
    expect(r.recoverySchemeEnabled).toBe(true);
    expect(r.recommendedScheme).toBe('recovery');
  });
});

describe('v2 typed transaction encoding', () => {
  const msg = new Uint8Array(100).fill(0xab);

  it('ML-DSA-44 typed sig starts with scheme 0x01', () => {
    const sig = new Uint8Array(2420).fill(0xcd);
    const tx = V2TransactionService.buildV2Transaction(msg, sig);
    expect(tx[0]).toBe(0x02); // v2 version
    expect(tx[1]).toBe(1);  // 1 signature
    expect(tx[2]).toBe(0x01); // ML-DSA-44 scheme
    expect(tx.length).toBe(2 + 1 + 2420 + 100);
  });

  it('hybrid tx carries both schemes 0x00 and 0x01', () => {
    const ed = new Uint8Array(64).fill(0x11);
    const ml = new Uint8Array(2420).fill(0x22);
    const tx = V2TransactionService.buildHybridV2Transaction(msg, ed, ml);
    expect(tx[1]).toBe(2); // 2 signatures
    expect(tx[2]).toBe(0x00); // Ed25519 first
    // ML-DSA scheme byte follows the 64B ed25519 sig
    expect(tx[2 + 1 + 64]).toBe(0x01);
  });
});
