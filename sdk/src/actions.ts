/**
 * Solana action catalog — everything a user normally does in Phantom/Solflare,
 * expressed as one typed request that the card can sign in any network state.
 *
 * Every action declares:
 *   - kind: what the wallet UI should show
 *   - signMode: 'message' (off-chain sig), 'sign' (return sig), 'send' (sign+submit)
 *   - programs: the on-chain programs it touches (for review screens)
 *   - pqc: whether the hybrid scheme applies in PQC network states
 */

export enum ActionKind {
  TransferSol = 'transfer-sol',
  TransferSpl = 'transfer-spl',
  TransferNft = 'transfer-nft',
  Swap = 'swap',
  StakeCreate = 'stake-create',
  StakeDelegate = 'stake-delegate',
  StakeUnstake = 'stake-unstake',
  StakeWithdraw = 'stake-withdraw',
  StakeMerge = 'stake-merge',
  AddMemo = 'add-memo',
  SetPriorityFee = 'set-priority-fee',
  DurableNonce = 'durable-nonce',
  Vote = 'vote',
  Governance = 'governance',
  SignMessage = 'sign-message',
  RawTransaction = 'raw-transaction',
}

export type SignMode = 'message' | 'sign' | 'send';

export interface SolanaActionRequest {
  kind: ActionKind;
  title: string;
  signMode: SignMode;
  programs: string[];
  params: Record<string, unknown>;
  pqc: boolean;
}

export const ACTION_CATALOG: Record<ActionKind, { title: string; signMode: SignMode; programs: string[]; pqc: boolean }> = {
  [ActionKind.TransferSol]: { title: 'Send SOL', signMode: 'send', programs: ['SystemProgram'], pqc: true },
  [ActionKind.TransferSpl]: { title: 'Send token', signMode: 'send', programs: ['TokenProgram', 'AssociatedTokenProgram'], pqc: true },
  [ActionKind.TransferNft]: { title: 'Send NFT', signMode: 'send', programs: ['TokenProgram', 'AssociatedTokenProgram', 'TokenMetadata'], pqc: true },
  [ActionKind.Swap]: { title: 'Swap (Jupiter)', signMode: 'send', programs: ['JupiterAggregator'], pqc: true },
  [ActionKind.StakeCreate]: { title: 'Create stake account', signMode: 'send', programs: ['SystemProgram', 'StakeProgram'], pqc: true },
  [ActionKind.StakeDelegate]: { title: 'Delegate stake', signMode: 'send', programs: ['StakeProgram'], pqc: true },
  [ActionKind.StakeUnstake]: { title: 'Unstake', signMode: 'send', programs: ['StakeProgram'], pqc: true },
  [ActionKind.StakeWithdraw]: { title: 'Withdraw stake', signMode: 'send', programs: ['StakeProgram'], pqc: true },
  [ActionKind.StakeMerge]: { title: 'Merge stake accounts', signMode: 'send', programs: ['StakeProgram'], pqc: true },
  [ActionKind.AddMemo]: { title: 'Add memo', signMode: 'send', programs: ['MemoProgram'], pqc: false },
  [ActionKind.SetPriorityFee]: { title: 'Set priority fee', signMode: 'send', programs: ['ComputeBudgetProgram'], pqc: false },
  [ActionKind.DurableNonce]: { title: 'Durable nonce transaction', signMode: 'send', programs: ['SystemProgram'], pqc: true },
  [ActionKind.Vote]: { title: 'Vote', signMode: 'send', programs: ['VoteProgram'], pqc: true },
  [ActionKind.Governance]: { title: 'Governance vote', signMode: 'send', programs: ['GovernanceProgram'], pqc: true },
  [ActionKind.SignMessage]: { title: 'Sign message', signMode: 'message', programs: [], pqc: true },
  [ActionKind.RawTransaction]: { title: 'Sign transaction', signMode: 'sign', programs: ['unknown (dApp-supplied)'], pqc: true },
};

export function buildActionRequest(kind: ActionKind, params: Record<string, unknown> = {}): SolanaActionRequest {
  const meta = ACTION_CATALOG[kind];
  if (!meta) throw new Error(`Unknown action: ${kind}`);
  return { kind, title: meta.title, signMode: meta.signMode, programs: meta.programs, params, pqc: meta.pqc };
}

export const ALL_ACTION_KINDS = Object.values(ActionKind);
