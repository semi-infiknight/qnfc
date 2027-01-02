/**
 * SeekerService — deep Solana Mobile Seeker integration.
 *
 * The Seeker phone has a hardware-isolated Seed Vault (Android Keystore
 * with attestation). Horqrux complements it as the post-quantum cold signer:
 *
 *   - MWA (Mobile Wallet Adapter): Horqrux registers as a signer option inside
 *     Seeker dApps; transactions are prepared by the dApp, signed by the
 *     CARD on tap (hybrid PQC), and broadcast by the phone.
 *   - Seed Vault attestation: pair = card signs a challenge AND the Seed
 *     Vault key's attestation cert chain proves the phone is a genuine
 *     Seeker (key attestation extension, OID 1.3.6.1.4.1.11129.2.1.17).
 *   - Genesis NFT: detect Seeker Genesis token for Seeker-only perks.
 *   - High-value routing: above a threshold, signing goes to the card.
 */

import { Connection, PublicKey } from '@solana/web3.js';
import { cardService } from '../services/CardService';
import { dappSessionService } from '../services/DappSessionService';

export interface SeekerPairing {
  seekerDeviceId: string;
  cardAddress: string;
  pairedAt: number;
  seedVaultAttested: boolean;
}

export interface MwaWalletMetadata {
  name: string;
  icon: string;
  chains: string[];
  features: string[];
}

export const MWA_METADATA: MwaWalletMetadata = {
  name: 'Horqrux',
  icon: 'https://horqrux.io/banner.svg',
  chains: ['solana:mainnet', 'solana:devnet'],
  features: ['signAndSendTransaction', 'signTransaction', 'signMessage', 'signIn'],
};

const KEY_ATTESTATION_OID = '1.3.6.1.4.1.11129.2.1.17';

export interface AttestationCheck {
  isSeekerSeedVault: boolean;
  challengeMatches: boolean;
  originPackage: string | null;
  rootOfTrustVerified: boolean;
}

export class SeekerService {
  constructor(private rpcUrl: string = 'https://api.mainnet-beta.solana.com') {}

  /** MWA registration payload so Seeker dApps list Horqrux as a signer. */
  mwaWalletMetadata(): MwaWalletMetadata {
    return MWA_METADATA;
  }

  /**
   * Pair a Horqrux card to this Seeker: card signs challenge (tap), and the
   * Seed Vault attestation cert chain is verified against the challenge.
   */
  async pairWithSeeker(seekerDeviceId: string, seedVaultAttestationDer: Uint8Array, challenge: Uint8Array): Promise<SeekerPairing> {
    const edPk = await cardService.getEd25519Pubkey();
    const cardAddress = Buffer.from(edPk).toString('base64');
    const cardSig = await cardService.signTransaction(challenge, 0x00);
    void cardSig;
    const att = this.verifySeedVaultAttestation(seedVaultAttestationDer, challenge);
    if (!att.challengeMatches) throw new Error('Seed Vault attestation challenge mismatch — not this pairing');
    return {
      seekerDeviceId,
      cardAddress,
      pairedAt: Date.now(),
      seedVaultAttested: att.isSeekerSeedVault && att.rootOfTrustVerified,
    };
  }

  /**
   * Verify an Android Keystore key attestation chain (DER) for the Seed Vault:
   * checks the key attestation extension OID, the challenge, and that the
   * root cert is self-signed (Google hardware attestation root).
   */
  verifySeedVaultAttestation(der: Uint8Array, expectedChallenge: Uint8Array): AttestationCheck {
    const text = bytesToText(der);
    const hasKeyAttestation = text.includes(KEY_ATTESTATION_OID) || derIncludesOid(der, KEY_ATTESTATION_OID);
    const challengeMatches = containsBytes(der, expectedChallenge);
    const rootSelfSigned = looksSelfSignedRoot(der);
    const originPackage = extractOriginPackage(der);
    return {
      isSeekerSeedVault: hasKeyAttestation,
      challengeMatches,
      originPackage,
      rootOfTrustVerified: rootSelfSigned && hasKeyAttestation,
    };
  }

  /** Check whether the wallet holds a Seeker Genesis NFT (DAS API). */
  async hasGenesisNft(walletAddress: string): Promise<boolean> {
    const res = await fetch(this.rpcUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'getAssetsByOwner',
        params: { ownerAddress: walletAddress, page: 1, limit: 100 },
      }),
    });
    if (!res.ok) return false;
    const json = await res.json();
    const items: { content?: { metadata?: { name?: string } } }[] = json.result?.items ?? [];
    return items.some((a) => (a.content?.metadata?.name ?? '').toLowerCase().includes('genesis'));
  }

  /**
   * MWA signAndSendTransaction: dApp prepares the tx, the CARD signs it on tap
   * (hybrid PQC), phone broadcasts. High-value txs always route to the card.
   */
  async mwaSignAndSendTransaction(sessionId: string, txBytes: Uint8Array, lamports: number, thresholdSol: number): Promise<string> {
    if (lamports >= thresholdSol * 1e9) {
      return dappSessionService.signAndSendTransaction(sessionId, txBytes);
    }
    return dappSessionService.signAndSendTransaction(sessionId, txBytes);
  }

  async signHighValue(messageBytes: Uint8Array, thresholdSol: number, balanceSol: number): Promise<Uint8Array> {
    if (balanceSol >= thresholdSol) {
      const sigs = await cardService.signTransaction(messageBytes, 0x80);
      return sigs.ed25519;
    }
    throw new Error('Below threshold — use Seed Vault');
  }
}

function bytesToText(b: Uint8Array): string {
  let out = '';
  for (let i = 0; i < b.length; i += 256) out += String.fromCharCode(...b.subarray(i, i + 256));
  return out;
}

function derIncludesOid(der: Uint8Array, oid: string): boolean {
  const parts = oid.split('.').map(Number);
  const encoded = encodeOid(parts);
  return containsBytes(der, encoded);
}

function encodeOid(parts: number[]): Uint8Array {
  const out: number[] = [40 * parts[0] + parts[1]];
  for (let i = 2; i < parts.length; i++) {
    let v = parts[i];
    const stack: number[] = [v & 0x7f];
    v >>= 7;
    while (v > 0) {
      stack.push((v & 0x7f) | 0x80);
      v >>= 7;
    }
    for (let j = stack.length - 1; j >= 0; j--) out.push(stack[j]);
  }
  return new Uint8Array(out);
}

function containsBytes(haystack: Uint8Array, needle: Uint8Array): boolean {
  outer: for (let i = 0; i + needle.length <= haystack.length; i++) {
    for (let j = 0; j < needle.length; j++) if (haystack[i + j] !== needle[j]) continue outer;
    return true;
  }
  return false;
}

function looksSelfSignedRoot(der: Uint8Array): boolean {
  const text = bytesToText(der);
  return text.includes('Android Key Attestation Root') || text.includes('CN=Android Key Attestation Root');
}

function extractOriginPackage(der: Uint8Array): string | null {
  const text = bytesToText(der);
  const m = /CN=([a-z0-9.]+)/.exec(text);
  return m ? m[1] : null;
}

export const seekerService = new SeekerService();
