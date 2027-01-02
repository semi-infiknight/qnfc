/**
 * DappLinkService — handles solana: deep links (the standard way mobile
 * wallets receive dApp requests): solana:<recipient>?amount=..&memo=.. and
 * dApp sign requests via association. Parses them into PendingRequests on the
 * DappSessionService so the user approves + taps the card.
 */

import { PublicKey } from '@solana/web3.js';
import { dappSessionService } from './DappSessionService';
import { ActionKind, buildActionRequest } from '../../../sdk/src/actions';

export interface ParsedDappLink {
  kind: 'transfer' | 'sign-request' | 'unknown';
  recipient?: string;
  amount?: number;
  memo?: string;
  reference?: string;
  raw: string;
}

export function parseSolanaLink(url: string): ParsedDappLink {
  const u = new URL(url);
  const recipient = u.pathname || u.host;
  const amount = u.searchParams.get('amount');
  const memo = u.searchParams.get('memo');
  const reference = u.searchParams.get('reference');
  try {
    new PublicKey(recipient);
    return {
      kind: 'transfer',
      recipient,
      amount: amount ? parseFloat(amount) : undefined,
      memo: memo ?? undefined,
      reference: reference ?? undefined,
      raw: url,
    };
  } catch {
    return { kind: 'unknown', raw: url };
  }
}

export class DappLinkService {
  constructor(private origin: string = 'solana-dapp-link') {}

  async handleTransferLink(sessionId: string, url: string) {
    const parsed = parseSolanaLink(url);
    if (parsed.kind !== 'transfer' || !parsed.recipient) throw new Error('Not a transfer link');
    return dappSessionService.requestAction(
      sessionId,
      'solana:transfer',
      buildActionRequest(ActionKind.TransferSol, {
        to: parsed.recipient,
        sol: parsed.amount ?? 0,
        memo: parsed.memo,
      })
    );
  }
}

export const dappLinkService = new DappLinkService();
