/**
 * CardService — High-level Horqrux card operations.
 *
 * Combines NfcService (transport) + ApduClient (protocol) into
 * a clean API for the UI layer: connect, getInfo, generateKeys,
 * getPubkeys, verifyPin, signTransaction.
 */

import { nfcService } from './NfcService';
import { ApduClient, CardInfo, HybridSignature, TransceiveFn } from './ApduClient';
import { hardwareService } from './HardwareService';
import { HardwareTier } from '../../../sdk/src/hardware';

export interface CardState {
  connected: boolean;
  info: CardInfo | null;
  ed25519Pubkey: Uint8Array | null;
  mlDsaPubkey: Uint8Array | null;
  pinVerified: boolean;
  hardwareTier: HardwareTier;
}

export class CardService {
  private client: ApduClient | null = null;

  get hardwareTier(): HardwareTier {
    return hardwareService.currentTier;
  }

  async detectProfile(): Promise<HardwareTier> {
    return hardwareService.detect();
  }

  async connect(): Promise<CardInfo> {
    return nfcService.withCard(async (transceive: TransceiveFn) => {
      this.client = new ApduClient(transceive);
      await this.client.selectApplet();
      const info = await this.client.getInfo();
      return info;
    });
  }

  private async withClient<T>(fn: (client: ApduClient) => Promise<T>): Promise<T> {
    return nfcService.withCard(async (transceive: TransceiveFn) => {
      const client = new ApduClient(transceive);
      await client.selectApplet();
      return fn(client);
    });
  }

  async getInfo(): Promise<CardInfo> {
    return this.withClient((c) => c.getInfo());
  }

  async generateKeys(): Promise<{ ed25519PkHash: Uint8Array; mlDsaPkHash: Uint8Array }> {
    return this.withClient((c) => c.generateKeys());
  }

  async getEd25519Pubkey(): Promise<Uint8Array> {
    return this.withClient((c) => c.getEd25519Pubkey());
  }

  async getMlDsaPubkey(): Promise<Uint8Array> {
    return this.withClient((c) => c.getMlDsaPubkey());
  }

  async verifyPin(pin: string): Promise<{ success: boolean; remainingTries: number }> {
    return this.withClient((c) => c.verifyPin(pin));
  }

  async signTransaction(
    messageBytes: Uint8Array,
    txVersion: number = 0x80
  ): Promise<HybridSignature> {
    return this.withClient((c) => c.signTransaction(messageBytes, txVersion));
  }

  async resetCard(pin: string): Promise<void> {
    return this.withClient((c) => c.resetCard(pin));
  }
}

export const cardService = new CardService();
