import {
  HardwareTier,
  HARDWARE_PROFILES,
  HORQRUX_APPLET_AID,
  detectHardwareTier,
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
