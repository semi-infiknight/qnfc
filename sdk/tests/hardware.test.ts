import {
  HardwareTier,
  HARDWARE_PROFILES,
  STOCK_CHIPS,
  HORQRUX_APPLET_AID,
  detectHardwareTier,
  detectStockChip,
  isAppletSelectOk,
  isNtag424,
} from '../src/hardware';

describe('hardware tier detection', () => {
  it('detects FULL when the Horqrux applet SELECT returns 9000', async () => {
    const t = async (cmd: Uint8Array) => {
      expect(cmd[1]).toBe(0xa4);
      return new Uint8Array([0x6f, 0x03, 0x90, 0x00]);
    };
    await expect(detectHardwareTier(t)).resolves.toBe(HardwareTier.FULL);
  });

  it('detects LITE when GetVersion returns 91AF and SELECT fails', async () => {
    const t = async (cmd: Uint8Array) => {
      if (cmd[1] === 0xa4) return new Uint8Array([0x6a, 0x82]);
      return new Uint8Array([0x04, 0x00, 0x91, 0xaf]);
    };
    await expect(detectHardwareTier(t)).resolves.toBe(HardwareTier.LITE);
  });

  it('falls back to PHONE_ONLY when nothing answers', async () => {
    const t = async () => new Uint8Array([0x6a, 0x82]);
    await expect(detectHardwareTier(t)).resolves.toBe(HardwareTier.PHONE_ONLY);
  });

  it('treats thrown errors as no-answer and continues probing', async () => {
    let calls = 0;
    const t = async () => {
      calls++;
      if (calls === 1) throw new Error('no card');
      return new Uint8Array([0x04, 0x91, 0xaf]);
    };
    await expect(detectHardwareTier(t)).resolves.toBe(HardwareTier.LITE);
  });
});

describe('classifiers', () => {
  it('isAppletSelectOk', () => {
    expect(isAppletSelectOk(new Uint8Array([0x90, 0x00]))).toBe(true);
    expect(isAppletSelectOk(new Uint8Array([0x6a, 0x82]))).toBe(false);
    expect(isAppletSelectOk(new Uint8Array([0x90]))).toBe(false);
  });

  it('isNtag424', () => {
    expect(isNtag424(new Uint8Array([0x04, 0x00, 0x91, 0xaf]))).toBe(true);
    expect(isNtag424(new Uint8Array([0x90, 0x00]))).toBe(false);
  });
});

describe('detectStockChip', () => {
  it('identifies DESFire EV3 by GetVersion productType 0x01', async () => {
    const t = async (cmd: Uint8Array) =>
      cmd[1] === 0xa4 ? new Uint8Array([0x6a, 0x82]) : new Uint8Array([0x04, 0x01, 0x01, 0x03, 0x91, 0xaf]);
    await expect(detectStockChip(t)).resolves.toMatchObject({ id: 'desfire-ev3', tier: HardwareTier.LITE });
  });

  it('identifies NTAG family by GetVersion productType 0x00', async () => {
    const t = async (cmd: Uint8Array) =>
      cmd[1] === 0xa4 ? new Uint8Array([0x6a, 0x82]) : new Uint8Array([0x04, 0x00, 0x01, 0x91, 0xaf]);
    await expect(detectStockChip(t)).resolves.toMatchObject({ id: 'ntag424dna' });
  });

  it('identifies the Horqrux applet before any GetVersion probe', async () => {
    const t = async () => new Uint8Array([0x90, 0x00]);
    await expect(detectStockChip(t)).resolves.toMatchObject({ id: 'horqrux-full', tier: HardwareTier.FULL });
  });

  it('returns unknown (phone-only) when nothing answers', async () => {
    const t = async () => new Uint8Array([0x6a, 0x82]);
    await expect(detectStockChip(t)).resolves.toMatchObject({ id: 'unknown', tier: HardwareTier.PHONE_ONLY });
  });
});

describe('STOCK_CHIPS registry', () => {
  it('covers the major stock NFC chips', () => {
    const ids = Object.keys(STOCK_CHIPS);
    for (const expected of ['jcop4', 'sle78', 'smartcafe', 'se050', 'stsafe-a110', 'optiga-trust-m', 'ntag424dna', 'desfire-ev3', 'mifare-plus', 'ntag21x', 'st25dv']) {
      expect(ids).toContain(expected);
    }
  });

  it('every chip maps to a valid tier and has full capabilities', () => {
    for (const chip of Object.values(STOCK_CHIPS)) {
      expect(Object.values(HardwareTier)).toContain(chip.tier);
      expect(chip.signingMode).toBeTruthy();
      expect(chip.vendor).toBeTruthy();
    }
  });

  it('only Full-tier chips do PQC on-card', () => {
    for (const chip of Object.values(STOCK_CHIPS)) {
      expect(chip.onCardPqc).toBe(chip.tier === HardwareTier.FULL);
    }
  });
});

describe('profiles', () => {
  it('applet AID spells HRCX', () => {
    expect(String.fromCharCode(...HORQRUX_APPLET_AID.slice(5, 9))).toBe('HRCX');
  });

  it('every tier has a signing mode and capabilities', () => {
    for (const tier of Object.values(HardwareTier)) {
      const p = HARDWARE_PROFILES[tier];
      expect(p.tier).toBe(tier);
      expect(p.signingMode).toBeTruthy();
      expect(p.label).toBeTruthy();
    }
    expect(HARDWARE_PROFILES[HardwareTier.FULL].onCardPqc).toBe(true);
    expect(HARDWARE_PROFILES[HardwareTier.LITE].onCardPqc).toBe(false);
    expect(HARDWARE_PROFILES[HardwareTier.LITE].signingMode).toBe('phone-side-threshold');
  });
});
