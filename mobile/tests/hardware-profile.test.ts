import { HardwareTier, HARDWARE_PROFILES } from '../../sdk/src/hardware';

jest.mock('../src/services/NfcService', () => ({
  nfcService: {
    withCard: jest.fn(),
  },
}));

import { nfcService } from '../src/services/NfcService';
import { hardwareService } from '../src/services/HardwareService';

const withCard = nfcService.withCard as jest.Mock;

function mockTag(selectResp: Uint8Array, getVersionResp: Uint8Array) {
  withCard.mockImplementation(async (fn: (t: (cmd: Uint8Array) => Promise<Uint8Array>) => Promise<unknown>) =>
    fn(async (cmd: Uint8Array) => (cmd[1] === 0xa4 ? selectResp : getVersionResp))
  );
}

describe('HardwareService tier detection', () => {
  it('detects FULL for a Horqrux applet card', async () => {
    mockTag(new Uint8Array([0x6f, 0x03, 0x90, 0x00]), new Uint8Array([0x6a, 0x82]));
    await expect(hardwareService.detect()).resolves.toBe(HardwareTier.FULL);
    expect(hardwareService.capabilities.onCardPqc).toBe(true);
  });

  it('detects LITE for an NTAG 424 DNA', async () => {
    mockTag(new Uint8Array([0x6a, 0x82]), new Uint8Array([0x04, 0x91, 0xaf]));
    await expect(hardwareService.detect()).resolves.toBe(HardwareTier.LITE);
    expect(hardwareService.capabilities.signingMode).toBe('phone-side-threshold');
  });

  it('falls back to PHONE_ONLY', async () => {
    mockTag(new Uint8Array([0x6a, 0x82]), new Uint8Array([0x6a, 0x82]));
    await expect(hardwareService.detect()).resolves.toBe(HardwareTier.PHONE_ONLY);
  });

  it('exposes a profile for every tier', () => {
    expect(HARDWARE_PROFILES[HardwareTier.FULL].label).toBe('Horqrux Full');
    expect(HARDWARE_PROFILES[HardwareTier.LITE].chip).toContain('NTAG 424');
    expect(HARDWARE_PROFILES[HardwareTier.SECURE_MODULE].signingMode).toBe('se-assisted');
  });

  it('detects DESFire EV3 as a Lite chip', async () => {
    withCard.mockImplementation(async (fn: (t: (cmd: Uint8Array) => Promise<Uint8Array>) => Promise<unknown>) =>
      fn(async (cmd: Uint8Array) =>
        cmd[1] === 0xa4 ? new Uint8Array([0x6a, 0x82]) : new Uint8Array([0x04, 0x01, 0x91, 0xaf])
      )
    );
    await hardwareService.detect();
    expect(hardwareService.currentChip.id).toBe('desfire-ev3');
    expect(hardwareService.currentTier).toBe(HardwareTier.LITE);
  });

  it('supports manual chip selection for non-probing chips (SE050)', () => {
    const chip = hardwareService.selectChip('se050');
    expect(chip.id).toBe('se050');
    expect(hardwareService.currentTier).toBe(HardwareTier.SECURE_MODULE);
    expect(hardwareService.capabilities.signingMode).toBe('se-assisted');
  });
});
