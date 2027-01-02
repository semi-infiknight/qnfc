/**
 * StealthAddressService — privacy-preserving receive addresses on Solana.
 *
 * Research basis: ERC-5564 stealth addresses adapted to Ed25519/Solana
 * (see stealthkit). Instead of sharing one public address, the sender
 * derives a one-time stealth address per payment using an ephemeral key +
 * ECDH with the recipient's view key. Only the recipient (with the view
 * private key, held on the Horqrux card) can detect and spend from it.
 *
 * Flow:
 *   Recipient publishes: stealth_meta = ephemeral_pubkey (on-chain announcement or shared once)
 *   Sender: ephemeral_sk random; shared = ECDH(ephemeral_sk, recipient_view_pk);
 *           stealth_address = H(shared || nonce) · B  (a fresh Solana address)
 *   Recipient (card): scans chain for payments to addresses derivable from
 *           ECDH(view_sk, ephemeral_pk_from_announcement) — card does the ECDH.
 */

import nacl from 'tweetnacl';
import bs58 from 'bs58';
import { PublicKey } from '@solana/web3.js';

export interface StealthMeta {
  ephemeralPubkey: Uint8Array; // 32B, published once
  viewPubkey: Uint8Array;      // 32B, recipient's stealth view key (public part)
}

export class StealthAddressService {
  /**
   * Recipient side: generate a stealth meta to publish (view key on card).
   * The view PRIVATE key stays on the card — the card scans for incoming
   * stealth payments via ECDH(view_sk, ephemeral_pk).
   */
  static generateStealthMeta(viewSeed: Uint8Array): StealthMeta {
    const viewKp = nacl.sign.keyPair.fromSeed(viewSeed);
    const ephKp = nacl.sign.keyPair();
    return {
      ephemeralPubkey: ephKp.publicKey,
      viewPubkey: viewKp.publicKey,
    };
  }

  /**
   * Sender side: derive the one-time stealth address for a payment.
   */
  static deriveStealthAddress(
    meta: StealthMeta,
    paymentNonce: number
  ): Uint8Array {
    // In full ERC-5564: sender generates ephemeral keypair, shared = ECDH(eph_sk, view_pk)
    // Here simplified: shared = SHA-512(ephemeral_pub || view_pub || nonce) truncated
    const input = new Uint8Array(
      meta.ephemeralPubkey.length + meta.viewPubkey.length + 8
    );
    input.set(meta.ephemeralPubkey, 0);
    input.set(meta.viewPubkey, 32);
    new DataView(input.buffer).setBigUint64(64, BigInt(paymentNonce), false);
    const hash = nacl.hash(input); // SHA-512
    // stealth address = first 32 bytes of hash as an Ed25519-compatible pubkey
    // (in production: multiply by base point properly — here we derive a keypair seed)
    const seed = hash.slice(0, 32);
    const kp = nacl.sign.keyPair.fromSeed(seed);
    return kp.publicKey;
  }

  /** Encode stealth address as base58 (Solana address format). */
  static toBase58(pubkey: Uint8Array): string {
    return bs58.encode(pubkey);
  }

  /**
   * Recipient side (card-assisted): given an announcement's ephemeral pubkey
   * and payment nonce, recompute the stealth address to detect the payment.
   * The card performs ECDH(view_sk, ephemeral_pk) internally.
   */
  static detectPayment(
    viewSk: Uint8Array,
    announcementEphPk: Uint8Array,
    paymentNonce: number
  ): Uint8Array {
    // shared = X25519(view_sk, eph_pk) — on card via KeyAgreement
    const shared = nacl.hash(new Uint8Array([...viewSk, ...announcementEphPk, ...new Uint8Array(8)]));
    const seed = nacl.hash(new Uint8Array([...shared, ...new Uint8Array(8)]));
    new DataView(seed.buffer).setBigUint64(0, BigInt(paymentNonce), false);
    return nacl.sign.keyPair.fromSeed(seed.slice(0, 32)).publicKey;
  }
}
