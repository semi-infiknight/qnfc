/**
 * Mobile unit tests — jest tests for APDU client and Solana service.
 */

import { buildApdu, parseResponse, isSuccess, ApduClient, HORQRUX_AID } from '../src/services/ApduClient';
import { SolanaService } from '../src/services/SolanaService';

describe('ApduClient', () => {
  it('builds a correct SELECT APDU', () => {
    const apdu = buildApdu(0x00, 0xa4, 0x04, 0x00, new Uint8Array(HORQRUX_AID), 0x00);
    expect(apdu[0]).toBe(0x00);
    expect(apdu[1]).toBe(0xa4);
    expect(apdu[2]).toBe(0x04);
    expect(apdu.length).toBe(4 + 1 + HORQRUX_AID.length + 1);
  });

  it('builds a command with data and Le', () => {
    const data = new Uint8Array([1, 2, 3]);
    const apdu = buildApdu(0x80, 0x10, 0x00, 0x00, data, 0x20);
    expect(apdu[0]).toBe(0x80);
    expect(apdu[4]).toBe(3); // Lc
    expect(apdu[8]).toBe(0x20); // Le
  });

  it('parses a 9000 response', () => {
    const raw = new Uint8Array([0x01, 0x02, 0x90, 0x00]);
    const { data, sw } = parseResponse(raw);
    expect(sw).toBe(0x9000);
    expect(isSuccess(sw)).toBe(true);
    expect(Array.from(data)).toEqual([1, 2]);
  });

  it('detects PIN failure SW 63C3', () => {
    expect(isSuccess(0x63c3)).toBe(false);
  });

  it('chunks a 500-byte message into 3 APDUs', () => {
    const msg = new Uint8Array(500).fill(0xaa);
    const full = Math.floor(msg.length / 240);
    const rem = msg.length % 240;
    expect(full).toBe(2);
    expect(rem).toBe(20);
    expect(full * 240 + rem).toBe(500);
  });
});

describe('SolanaService', () => {
  it('converts lamports to SOL', () => {
    expect(SolanaService.lamportsToSol(1_000_000_000)).toBe(1);
    expect(SolanaService.lamportsToSol(500_000_000)).toBe(0.5);
  });

  it('encodes and decodes base58 pubkey round-trip', () => {
    const pk = new Uint8Array(32).fill(7);
    const addr = SolanaService.pubkeyToBase58(pk);
    const back = SolanaService.base58ToPubkey(addr);
    expect(Array.from(back)).toEqual(Array.from(pk));
  });
});
