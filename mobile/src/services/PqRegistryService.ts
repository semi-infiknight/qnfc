/**
 * PqRegistryService — SIMD-0782 pq-key-registry client.
 *
 * Research basis: SIMD-0782 (Q-Day Cutover and Post-Quantum Wallet Recovery
 * via pq-key-registry). At Q-Day, Solana will reject Ed25519 signatures.
 * Wallets that pre-registered a post-quantum public key in the pq-key-registry
 * can recover their funds using the PQC key.
 *
 * This service builds the registration transaction that stores the card's
 * ML-DSA-44 (and optionally FN-DSA-512) public key in the on-chain registry,
 * linked to the card's Ed25519 address. Once registered, the wallet is
 * Q-Day ready — no action needed at cutover.
 *
 * Registry PDA: derived from the Ed25519 pubkey + "pq-registry" seed.
 */

import {
  Connection,
  PublicKey,
  TransactionMessage,
  VersionedTransaction,
  SystemProgram,
  SYSVAR_RENT_PUBKEY,
} from '@solana/web3.js';
import { HybridSignature } from './ApduClient';

// Placeholder program ID for the pq-key-registry (SIMD-0782)
// In production, this is the deployed registry program address
export const PQ_REGISTRY_PROGRAM_ID = new PublicKey(
  'PQReg1e8cientKeyRegistry111111111111111111111111'
);

export const PQ_REGISTRY_SEED = Buffer.from('pq-registry');

export interface PqRegistrationParams {
  ownerEd25519: PublicKey;
  mlDsaPubkey: Uint8Array;    // 1312 bytes
  falconPubkey?: Uint8Array;  // 897 bytes
  rpcUrl: string;
}

export class PqRegistryService {
  /** Derive the registry PDA for a given Ed25519 owner. */
  static deriveRegistryPda(owner: PublicKey): [PublicKey, number] {
    return PublicKey.findProgramAddressSync(
      [PQ_REGISTRY_SEED, owner.toBuffer()],
      PQ_REGISTRY_PROGRAM_ID
    );
  }

  /**
   * Build the registration instruction data for pq-key-registry.
   *
   * Instruction discriminator (first 8 bytes): SHA-256("global:register_pq_key")[0..8]
   * Followed by: scheme_id(1B) || pubkey_len(2B, LE) || pubkey
   *
   * Scheme IDs (SIMD-0759):
   *   0x01 = ML-DSA-44
   *   0x02 = FN-DSA-512 (Falcon)
   */
  static buildRegisterInstruction(
    owner: PublicKey,
    schemeId: number,
    pqPubkey: Uint8Array
  ) {
    const [registryPda] = this.deriveRegistryPda(owner);

    // Discriminator: first 8 bytes of SHA-256("global:register_pq_key")
    const discriminator = Buffer.from([
      0x8b, 0x3e, 0x5c, 0xd1, 0x2a, 0x9f, 0x4e, 0x07,
    ]);

    const data = Buffer.concat([
      discriminator,
      Buffer.from([schemeId]),
      Buffer.from(new Uint8Array([pqPubkey.length & 0xff, (pqPubkey.length >> 8) & 0xff])),
      Buffer.from(pqPubkey),
    ]);

    return {
      programId: PQ_REGISTRY_PROGRAM_ID,
      keys: [
        { pubkey: owner, isSigner: true, isWritable: false },
        { pubkey: registryPda, isSigner: false, isWritable: true },
        { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
        { pubkey: SYSVAR_RENT_PUBKEY, isSigner: false, isWritable: false },
      ],
      data,
    };
  }

  /**
   * Build, sign (via card), and submit the PQC key registration transaction.
   * This is the Q-Day insurance policy: register ML-DSA-44 pubkey now.
   */
  async registerPqKey(
    params: PqRegistrationParams,
    signFn: (messageBytes: Uint8Array) => Promise<HybridSignature>
  ): Promise<string> {
    const connection = new Connection(params.rpcUrl, 'confirmed');
    const { blockhash } = await connection.getLatestBlockhash();

    const registerIx = PqRegistryService.buildRegisterInstruction(
      params.ownerEd25519,
      0x01, // ML-DSA-44
      params.mlDsaPubkey
    );

    const message = new TransactionMessage({
      payerKey: params.ownerEd25519,
      recentBlockhash: blockhash,
      instructions: [registerIx],
    }).compileToV0Message();

    const messageBytes = new Uint8Array(message.serialize());
    const sigs = await signFn(messageBytes);

    const tx = new VersionedTransaction(message, [sigs.ed25519]);
    const signature = await connection.sendTransaction(tx);
    await connection.confirmTransaction(signature, 'confirmed');

    return signature;
  }

  /**
   * Check if a PQC key is already registered for an address.
   */
  async isRegistered(owner: PublicKey, rpcUrl: string): Promise<boolean> {
    const connection = new Connection(rpcUrl, 'confirmed');
    const [pda] = PqRegistryService.deriveRegistryPda(owner);
    const accountInfo = await connection.getAccountInfo(pda);
    return accountInfo !== null && accountInfo.data.length > 0;
  }
}

export const pqRegistryService = new PqRegistryService();
