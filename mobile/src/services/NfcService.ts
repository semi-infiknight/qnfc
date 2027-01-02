/**
 * NfcService — NFC transport layer using react-native-nfc-manager IsoDep.
 *
 * Handles NFC tag discovery, IsoDep connection, and raw APDU transceive.
 * Android-primary (full IsoDep support). iOS has limited NFC tag support.
 */

import NfcManager, { NfcTech, TagEvent } from 'react-native-nfc-manager';

export class NfcService {
  private initialized = false;

  async init(): Promise<void> {
    if (this.initialized) return;
    await NfcManager.start();
    this.initialized = true;
  }

  async isSupported(): Promise<boolean> {
    try {
      await NfcManager.start();
      return await NfcManager.isSupported();
    } catch {
      return false;
    }
  }

  /**
   * Run an NFC session: discover tag, connect via IsoDep, execute callback, cleanup.
   */
  async withCard<T>(callback: (transceive: (cmd: Uint8Array) => Promise<Uint8Array>) => Promise<T>): Promise<T> {
    await this.init();

    return NfcManager.requestTechnology(NfcTech.IsoDep, {
      alertMessage: 'Tap your Horqrux card against the phone',
    }).then(async () => {
      try {
        const tag = await NfcManager.getTag();
        if (!tag) throw new Error('No NFC tag detected');

        const transceive = async (command: Uint8Array): Promise<Uint8Array> => {
          const response = await (
            NfcManager as unknown as {
              isoDepHandlerTransceive: (bytes: number[]) => Promise<number[]>;
            }
          ).isoDepHandlerTransceive(Array.from(command));
          return new Uint8Array(response);
        };

        return await callback(transceive);
      } finally {
        NfcManager.cancelTechnologyRequest().catch(() => {});
      }
    }).catch((err) => {
      NfcManager.cancelTechnologyRequest().catch(() => {});
      throw new Error(`NFC session failed: ${err instanceof Error ? err.message : String(err)}`);
    });
  }

  async cancel(): Promise<void> {
    try {
      await NfcManager.cancelTechnologyRequest();
    } catch {
      // ignore
    }
  }
}

export const nfcService = new NfcService();
