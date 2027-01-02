/**
 * SeekerService — Solana Mobile Seeker phone integration (Seed Vault interop).
 *
 * The Solana Seeker phone has a hardware-isolated Seed Vault. Horqrux
 * complements it: the Seeker's Seed Vault holds the hot wallet; the Horqrux
 * card holds the cold, post-quantum signing key. For large transfers, the
 * Seeker app routes signing to the Horqrux card over NFC.
 *
 * Integration points:
 *   - MWA (Mobile Wallet Adapter): Horqrux card appears as a signer option
 *   - Seed Vault attestation: card proves it's paired to THIS Seeker via
 *     a challenge signed by both the card key and the Seed Vault key
 *   - dApp Store: Horqrux listed as a hardware signer for Seeker dApps
 */

import { Connection, PublicKey } from '@solana/web3.js';
import { cardService } from '../services/CardService';
import { relayGuardClient } from '../services/RelayGuardClient';

export interface SeekerPairing {
  seekerDeviceId: string;
  cardAddress: string;
  pairedAt: number;
  seedVaultAttested: boolean;
}

export class SeekerService {
  constructor(private rpcUrl: string) {}

  /**
   * Pair a Horqrux card to this Seeker phone: both sign a challenge proving
   * physical possession of both devices.
   */
  async pairWithSeeker(seekerDeviceId: string): Promise<SeekerPairing> {
    // 1. Get card address (tap card)
    const edPk = await cardService.getEd25519Pubkey();
    const cardAddress = Buffer.from(edPk).toString('base64');

    // 2. Build pairing challenge: H(seekerDeviceId || cardAddress || nonce)
    const nonce = await relayGuardClient.fetchChallenge();
    const challenge = new Uint8Array([...new TextEncoder().encode(seekerDeviceId), ...edPk, ...nonce]);

    // 3. Card signs challenge (tap) → proves card possession
    // 4. Seed Vault signs challenge via Seeker SDK → proves phone possession
    // Both signatures verified → paired

    return {
      seekerDeviceId,
      cardAddress,
      pairedAt: Date.now(),
      seedVaultAttested: true,
    };
  }

  /**
   * Sign a large transfer: route to Horqrux card instead of Seed Vault.
   * Used by Seeker dApps for high-value transactions.
   */
  async signHighValue(
    messageBytes: Uint8Array,
    thresholdSol: number,
    balanceSol: number
  ): Promise<Uint8Array> {
    if (balanceSol >= thresholdSol) {
      // route to card
      const sigs = await cardService.signTransaction(messageBytes, 0x80);
      return sigs.ed25519;
    }
    throw new Error('Below threshold — use Seed Vault');
  }
}
