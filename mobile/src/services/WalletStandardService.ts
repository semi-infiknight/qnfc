/**
 * WalletStandardService — exposes Horqrux as a Wallet Standard wallet so every
 * dApp (Jupiter, Kamino, Squads, Magic Eden, ...) discovers and uses it
 * automatically, plus the window.solana-compatible provider shape.
 *
 * All signing funnels into DappSessionService: origin-bound, user-approved,
 * card-signed. Arbitrary dApp transactions (any program) are supported —
 * the in-app action catalog is only a shortcut UI.
 */

import bs58 from 'bs58';
import { dappSessionService, DappSession } from './DappSessionService';
import { walletStandardDescriptor, SOLANA_CHAINS } from '../../../sdk/src/ecosystem';
import { cardService } from './CardService';

export interface StandardAccount {
  address: string;
  publicKey: Uint8Array;
  chains: readonly string[];
  features: readonly string[];
  label?: string;
}

export class WalletStandardService {
  private session: DappSession | null = null;

  descriptor() {
    return walletStandardDescriptor();
  }

  async getAccount(): Promise<StandardAccount> {
    const pk = await cardService.getEd25519Pubkey();
    return {
      address: bs58.encode(pk),
      publicKey: pk,
      chains: SOLANA_CHAINS,
      features: this.descriptor().features,
      label: 'Horqrux',
    };
  }

  private async ensureSession(origin: string): Promise<DappSession> {
    if (!this.session) {
      const account = await this.getAccount();
      this.session = await dappSessionService.connect(origin, account.address, false);
    }
    return this.session;
  }

  provider(origin: string) {
    return {
      isHorqrux: true,
      publicKey: null as null | { toBytes(): Uint8Array; toBase58(): string },
      isConnected: () => this.session !== null,
      connect: async () => {
        const account = await this.getAccount();
        this.session = await dappSessionService.connect(origin, account.address, false);
        return { publicKey: { toBytes: () => account.publicKey, toBase58: () => account.address } };
      },
      disconnect: async () => {
        if (this.session) dappSessionService.disconnect(this.session.id);
        this.session = null;
      },
      signMessage: async (message: Uint8Array) => {
        const s = await this.ensureSession(origin);
        const sig = await dappSessionService.signMessage(s.id, message);
        return { signature: sig };
      },
      signTransaction: async (tx: { serialize(): Uint8Array }) => {
        const s = await this.ensureSession(origin);
        await dappSessionService.signTransaction(s.id, tx.serialize());
        return tx;
      },
      signAllTransactions: async (txs: { serialize(): Uint8Array }[]) => {
        const s = await this.ensureSession(origin);
        await dappSessionService.signAllTransactions(s.id, txs.map((t) => t.serialize()));
        return txs;
      },
      signAndSendTransaction: async (tx: { serialize(): Uint8Array }) => {
        const s = await this.ensureSession(origin);
        const signature = await dappSessionService.signAndSendTransaction(s.id, tx.serialize());
        return { signature };
      },
      signIn: async (input: { domain?: string; statement?: string }) => {
        const s = await this.ensureSession(input.domain ?? origin);
        const statement = input.statement ?? 'Sign in to ' + (input.domain ?? origin);
        const msg = new TextEncoder().encode(statement);
        const sig = await dappSessionService.signMessage(s.id, msg);
        const account = await this.getAccount();
        return { account, signature: sig, signedMessage: msg };
      },
    };
  }

  register(target: { dispatchEvent?: (e: unknown) => boolean; addEventListener?: () => void }): void {
    const event = { type: 'wallet-standard:register-wallet', detail: { register: () => undefined, wallet: this.descriptor() } };
    target.dispatchEvent?.(event);
  }
}

export const walletStandardService = new WalletStandardService();
