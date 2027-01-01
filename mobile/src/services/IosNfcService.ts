/**
 * IosNfcService — iOS Core NFC stub for Horqrux.
 *
 * iOS Core NFC supports reading NFC tags (NDEF) but does NOT expose raw
 * IsoDep/APDU transceive to third-party apps without an entitlement
 * (com.apple.developer.nfc.readersession.iso7816.select-identifiers).
 *
 * What works on iOS today:
 *   - Reading the card's NDEF record (Solana Pay URL) via Core NFC tag reader
 *   - Writing NDEF if the tag is writable
 *
 * What requires entitlement (future):
 *   - Full APDU signing flow (needs Apple-approved ISO 7816 access)
 *
 * This service detects platform and routes accordingly.
 */

import { Platform } from 'react-native';

export interface NdefRecord {
  type: string;
  payload: string;
}

export class IosNfcService {
  /** Read NDEF from a tapped card (iOS: Core NFC tag reading works). */
  async readNdef(): Promise<NdefRecord | null> {
    if (Platform.OS !== 'ios') return null;
    // On iOS, NfcManager with NfcTech.Ndef reads the tag's NDEF message
    // Returns the Solana Pay URL stored on the card
    try {
      const NfcManager = require('react-native-nfc-manager').default;
      await NfcManager.start();
      const tag = await NfcManager.getTag();
      if (!tag || !tag.ndefMessage) return null;
      const record = tag.ndefMessage[0];
      if (!record) return null;
      return {
        type: Buffer.from(record.type).toString(),
        payload: Buffer.from(record.payload).toString(),
      };
    } catch {
      return null;
    }
  }

  /** Full APDU signing is Android-only until Apple grants ISO 7816 entitlement. */
  isApduSupported(): boolean {
    return Platform.OS === 'android';
  }
}

export const iosNfcService = new IosNfcService();
