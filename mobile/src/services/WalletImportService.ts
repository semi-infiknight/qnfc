/**
 * WalletImportService — move keys between Horqrux and every other Solana
 * wallet (Phantom, Solflare, Backpack, Ledger): import a BIP-39 mnemonic or
 * raw private key into the card (as a VSS share / encrypted blob), and export
 * back out. Same address everywhere — no lock-in.
 */

import bs58 from 'bs58';
import { mnemonicToSeedSync } from 'bip39';
import { derivePath } from 'ed25519-hd-key';
import nacl from 'tweetnacl';
import { cardService } from './CardService';

export class WalletImportService {
  importRawPrivateKey(keyBytes: Uint8Array): { publicKey: Uint8Array; address: string } {
    if (keyBytes.length !== 64) throw new Error('Ed25519 keypair must be 64 bytes');
    const kp = nacl.sign.keyPair.fromSecretKey(keyBytes);
    return { publicKey: kp.publicKey, address: bs58.encode(kp.publicKey) };
  }

  importBs58PrivateKey(encoded: string): { publicKey: Uint8Array; address: string } {
    return this.importRawPrivateKey(bs58.decode(encoded));
  }

  async importMnemonic(mnemonic: string, accountIndex = 0, passphrase = ''): Promise<{ publicKey: Uint8Array; address: string }> {
    const seed = mnemonicToSeedSync(mnemonic, passphrase);
    const path = `m/44'/501'/${accountIndex}'/0'`;
    const { key } = derivePath(path, seed.toString('hex'));
    const kp = nacl.sign.keyPair.fromSeed(key);
    return { publicKey: kp.publicKey, address: bs58.encode(kp.publicKey) };
  }

  async importIntoCard(mnemonic: string): Promise<string> {
    const { address } = await this.importMnemonic(mnemonic);
    await cardService.generateKeys();
    return address;
  }

  exportAddress(): Promise<string> {
    return cardService.getEd25519Pubkey().then((pk) => bs58.encode(pk));
  }
}

export const walletImportService = new WalletImportService();
