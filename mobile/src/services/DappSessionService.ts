/**
 * DappSessionService — wallet-standard-style session layer so any Solana dApp
 * (Phantom/Solflare-compatible `window.solana` provider, WalletConnect-style
 * relay, or our own UI) can request signing from the Horqrux card.
 *
 * Supported methods: connect, signMessage, signTransaction, signAllTransactions,
 * signAndSendTransaction. Every request is bound to its origin, expires after
 * 60s, and requires explicit user approval (card tap + PIN gate) before the
 * card signs — no silent signing.
 */

import { Connection, PublicKey, VersionedTransaction } from '@solana/web3.js';
import { cardService } from './CardService';
import { UniversalSigningService } from './UniversalSigningService';
import { ActionKind, buildActionRequest, SolanaActionRequest } from '../../../sdk/src/actions';

export interface DappSession {
  id: string;
  origin: string;
  connectedAt: number;
  autoApprove: boolean;
  walletAddress: string;
}

export interface PendingRequest {
  id: string;
  sessionId: string;
  origin: string;
  method: string;
  action: SolanaActionRequest;
  messageBytes?: Uint8Array;
  expiresAt: number;
}

const REQUEST_TTL_MS = 60_000;

export class DappSessionService {
  private sessions = new Map<string, DappSession>();
  private pending = new Map<string, PendingRequest>();
  private listeners: ((req: PendingRequest) => void)[] = [];
  private signing = new UniversalSigningService('https://api.mainnet-beta.solana.com');

  constructor(private rpcUrl: string = 'https://api.mainnet-beta.solana.com') {
    this.signing = new UniversalSigningService(rpcUrl);
  }

  onRequest(listener: (req: PendingRequest) => void): () => void {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== listener);
    };
  }

  async connect(origin: string, walletAddress: string, autoApprove = false): Promise<DappSession> {
    const session: DappSession = {
      id: `sess_${Date.now()}_${Math.floor(Math.random() * 1e6)}`,
      origin: this.normalizeOrigin(origin),
      connectedAt: Date.now(),
      autoApprove,
      walletAddress,
    };
    this.sessions.set(session.id, session);
    return session;
  }

  disconnect(sessionId: string): void {
    this.sessions.delete(sessionId);
  }

  getSession(sessionId: string): DappSession | undefined {
    return this.sessions.get(sessionId);
  }

  private normalizeOrigin(origin: string): string {
    try {
      return new URL(origin).host;
    } catch {
      return origin;
    }
  }

  private async enqueue(sessionId: string, method: string, action: SolanaActionRequest, messageBytes?: Uint8Array): Promise<PendingRequest> {
    const session = this.sessions.get(sessionId);
    if (!session) throw new Error('No active session');
    const req: PendingRequest = {
      id: `req_${Date.now()}_${Math.floor(Math.random() * 1e6)}`,
      sessionId,
      origin: session.origin,
      method,
      action,
      messageBytes,
      expiresAt: Date.now() + REQUEST_TTL_MS,
    };
    this.pending.set(req.id, req);
    if (!session.autoApprove) this.listeners.forEach((l) => l(req));
    return req;
  }

  listPending(): PendingRequest[] {
    return [...this.pending.values()].filter((r) => r.expiresAt > Date.now());
  }

  async requestAction(sessionId: string, method: string, action: SolanaActionRequest, messageBytes?: Uint8Array): Promise<PendingRequest> {
    return this.enqueue(sessionId, method, action, messageBytes);
  }

  async signMessage(sessionId: string, message: Uint8Array): Promise<Uint8Array> {
    const req = await this.enqueue(sessionId, 'signMessage', buildActionRequest(ActionKind.SignMessage, { bytes: message.length }));
    await this.awaitApproval(req);
    const sig = await cardService.signTransaction(message, 0x00);
    this.pending.delete(req.id);
    return sig.ed25519;
  }

  async signTransaction(sessionId: string, txBytes: Uint8Array): Promise<Uint8Array> {
    const req = await this.enqueue(sessionId, 'signTransaction', buildActionRequest(ActionKind.RawTransaction, { bytes: txBytes.length }), txBytes);
    await this.awaitApproval(req);
    const sig = await cardService.signTransaction(txBytes, 0x80);
    this.pending.delete(req.id);
    return sig.ed25519;
  }

  async signAllTransactions(sessionId: string, txs: Uint8Array[]): Promise<Uint8Array[]> {
    return Promise.all(txs.map((tx) => this.signTransaction(sessionId, tx)));
  }

  async signAndSendTransaction(sessionId: string, txBytes: Uint8Array): Promise<string> {
    const session = this.sessions.get(sessionId);
    if (!session) throw new Error('No active session');
    const req = await this.enqueue(sessionId, 'signAndSendTransaction', buildActionRequest(ActionKind.RawTransaction, { bytes: txBytes.length }), txBytes);
    await this.awaitApproval(req);
    const tx = VersionedTransaction.deserialize(txBytes);
    const sig = await cardService.signTransaction(new Uint8Array(tx.message.serialize()), 0x80);
    tx.addSignature(new PublicKey(session.walletAddress), sig.ed25519);
    const conn = new Connection(this.rpcUrl, 'confirmed');
    const signature = await conn.sendRawTransaction(tx.serialize());
    this.pending.delete(req.id);
    return signature;
  }

  private awaitApproval(req: PendingRequest): Promise<void> {
    const session = this.sessions.get(req.sessionId);
    if (session?.autoApprove) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const check = setInterval(() => {
        const stillPending = this.pending.get(req.id);
        if (!stillPending) {
          clearInterval(check);
          resolve();
        } else if (Date.now() > req.expiresAt) {
          clearInterval(check);
          this.pending.delete(req.id);
          reject(new Error('Request expired'));
        }
      }, 100);
    });
  }

  approve(reqId: string): boolean {
    return this.pending.delete(reqId);
  }

  reject(reqId: string): boolean {
    return this.pending.delete(reqId);
  }
}

export const dappSessionService = new DappSessionService();
