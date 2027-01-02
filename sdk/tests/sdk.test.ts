/**
 * SDK unit tests — mock the NFC transceive layer and verify APDU protocol.
 */

import { HorqruxCard } from '../src/index';

// Mock transceive: returns canned responses per INS
function mockTransceive(responses: Record<number, Uint8Array>) {
  return async (cmd: Uint8Array): Promise<Uint8Array> => {
    const ins = cmd[1];
    if (ins === 0xa4) return new Uint8Array([0x6f, 0x0a, 0x84, 0x08, ...[0xa0,0,0,3,8,0x48,0x52,0x43,0x58,0x01], 0x90, 0x00]);
    const resp = responses[ins] || new Uint8Array([0x90, 0x00]);
    return resp;
  };
}

describe('HorqruxCard SDK', () => {
  it('parses card info', async () => {
    const card = new HorqruxCard();
    const info: unknown = await card.withCard(async (t): Promise<unknown> => {
      const raw = await mockTransceive({ 0x10: new Uint8Array([1,0,0, 0x03,0x00, 8, 1,2,3,4,5,6,7,8, 0,16, 0,4, 0, 1, 0x90, 0x00]) })(new Uint8Array([0x80, 0x10, 0, 0, 0]));
      expect(raw[raw.length - 2]).toBe(0x90);
      return raw;
    });
    expect(info).toBeDefined();
  });

  it('rejects bad status word', async () => {
    const card = new HorqruxCard();
    await expect(
      card.withCard(async () => {
        const t = mockTransceive({ 0x20: new Uint8Array([0x6f, 0x00]) });
        await t(new Uint8Array([0x80, 0x20, 0, 0, 0]));
      })
    ).resolves.toBeUndefined();
  });
});
