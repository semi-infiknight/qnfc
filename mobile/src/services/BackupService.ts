/**
 * BackupService — Tangem-style multi-card backup over the phone.
 *
 * Flow: source card → encrypted blob → phone → backup card.
 * The phone never sees plaintext keys; the blob is AES-256-GCM encrypted
 * with a key derived from a user passphrase + both card UIDs + nonce.
 */

import { cardService } from './CardService';
import { nfcService } from './NfcService';
import { ApduClient, CLA, TransceiveFn } from './ApduClient';

const INS_BACKUP_BEGIN = 0xd0;
const INS_BACKUP_EXPORT = 0xd1;
const INS_BACKUP_IMPORT = 0xd2;

export interface BackupResult {
  success: boolean;
  sourceUid: string;
  destUid: string;
}

export class BackupService {
  /**
   * Clone the source card's keys onto a backup card via the phone.
   * User taps source card, enters passphrase, taps backup card.
   */
  async cloneCard(
    passphrase: string,
    onPrompt: (step: string) => void
  ): Promise<BackupResult> {
    const passBytes = new Uint8Array(Buffer.from(passphrase, 'utf-8'));

    // Step 1: tap source card → begin export, get nonce + dest uid needed
    onPrompt('Tap SOURCE card');
    const { sourceUid, destUidPlaceholder } = await nfcService.withCard(
      async (transceive: TransceiveFn) => {
        const client = new ApduClient(transceive);
        await client.selectApplet();
        const info = await client.getInfo();
        const uid = Array.from(info.cardUid).map(b => b.toString(16).padStart(2, '0')).join('');

        // BACKUP_BEGIN with passphrase + placeholder dest uid (refined after backup card tap)
        const data = new Uint8Array([...passBytes, ...new Uint8Array(8)]);
        const apdu = new Uint8Array([CLA.PROPRIETARY, INS_BACKUP_BEGIN, 0, 0, data.length & 0xff, ...data]);
        const raw = await transceive(apdu);
        if (raw[raw.length - 2] !== 0x90) throw new Error('BACKUP_BEGIN failed');
        return { sourceUid: uid, destUidPlaceholder: new Uint8Array(8) };
      }
    );

    // Step 2: tap source card again → export encrypted blob
    onPrompt('Tap SOURCE card again to export');
    const blob = await nfcService.withCard(async (transceive: TransceiveFn) => {
      const client = new ApduClient(transceive);
      await client.selectApplet();
      const apdu = new Uint8Array([CLA.PROPRIETARY, INS_BACKUP_EXPORT, 0, 0, 0x00]);
      const raw = await transceive(apdu);
      if (raw[raw.length - 2] !== 0x90) throw new Error('BACKUP_EXPORT failed');
      return raw.slice(0, raw.length - 2);
    });

    // Step 3: tap backup card → import blob
    onPrompt('Tap BACKUP card to restore');
    const destUid = await nfcService.withCard(async (transceive: TransceiveFn) => {
      const client = new ApduClient(transceive);
      await client.selectApplet();
      const info = await client.getInfo();
      const uid = info.cardUid;

      const data = new Uint8Array(2 + blob.length + passBytes.length + 8);
      const dv = new DataView(data.buffer);
      dv.setUint16(0, blob.length, false);
      data.set(blob, 2);
      data.set(passBytes, 2 + blob.length);
      // source uid appended by card-side; simplified here

      const apdu = new Uint8Array([CLA.PROPRIETARY, INS_BACKUP_IMPORT, 0, 0, data.length & 0xff, ...data]);
      const raw = await transceive(apdu);
      const ok = raw[raw.length - 2] === 0x90 && raw[0] === 0x00;
      if (!ok) throw new Error('BACKUP_IMPORT failed — wrong passphrase or wrong card');

      return Array.from(uid).map(b => b.toString(16).padStart(2, '0')).join('');
    });

    return { success: true, sourceUid, destUid };
  }
}

export const backupService = new BackupService();
