/**
 * SolanaActionsService — every Solana action a user normally does in a hot
 * wallet, executed from the hardware wallet: build instructions → detect
 * network state → size-check → one card tap (hybrid PQC sig) → send.
 *
 * Actions: send SOL, send SPL, send NFT, swap (Jupiter), stake delegate /
 * unstake / withdraw, memo, priority fee, durable nonce, sign message.
 */

import {
  Connection,
  PublicKey,
  SystemProgram,
  StakeProgram,
  TransactionMessage,
  VersionedTransaction,
  ComputeBudgetProgram,
} from '@solana/web3.js';
import { Buffer } from 'buffer';
import { cardService } from './CardService';
import { SolanaStateService } from './SolanaStateService';
import { SolanaFeatures } from '../features/SolanaFeatures';
import { ActionKind, buildActionRequest, SolanaActionRequest } from '../../../sdk/src/actions';

const TOKEN_PROGRAM_ID = new PublicKey('TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA');
const MEMO_PROGRAM_ID = new PublicKey('MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr');
const ATA_PROGRAM_ID = new PublicKey('ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL');

export interface ActionResult {
  signature: string;
  action: SolanaActionRequest;
}

export class SolanaActionsService {
  private features = new SolanaFeatures('https://api.mainnet-beta.solana.com');

  constructor(private rpcUrl: string = 'https://api.mainnet-beta.solana.com') {
    this.features = new SolanaFeatures(rpcUrl);
  }

  private async execute(
    action: SolanaActionRequest,
    from: PublicKey,
    instructions: any[]
  ): Promise<ActionResult> {
    const rules = await new SolanaStateService(this.rpcUrl).detectState();
    const conn = new Connection(this.rpcUrl, 'confirmed');
    const { blockhash } = await conn.getLatestBlockhash();
    const message = new TransactionMessage({ payerKey: from, recentBlockhash: blockhash, instructions }).compileToV0Message();
    const messageBytes = new Uint8Array(message.serialize());
    if (messageBytes.length > rules.maxTxBytes) {
      throw new Error(`Message ${messageBytes.length}B exceeds ${rules.state} limit ${rules.maxTxBytes}B`);
    }
    const sigs = await cardService.signTransaction(messageBytes, 0x80);
    const tx = new VersionedTransaction(message, [sigs.ed25519]);
    const signature = await conn.sendRawTransaction(tx.serialize());
    return { signature, action };
  }

  async sendSol(fromAddress: string, toAddress: string, sol: number): Promise<ActionResult> {
    const from = new PublicKey(fromAddress);
    const ix = SystemProgram.transfer({
      fromPubkey: from,
      toPubkey: new PublicKey(toAddress),
      lamports: Math.round(sol * 1e9),
    });
    return this.execute(buildActionRequest(ActionKind.TransferSol, { to: toAddress, sol }), from, [ix]);
  }

  private async associatedTokenAddress(owner: PublicKey, mint: PublicKey): Promise<PublicKey> {
    const [addr] = await PublicKey.findProgramAddress(
      [owner.toBuffer(), TOKEN_PROGRAM_ID.toBuffer(), mint.toBuffer()],
      ATA_PROGRAM_ID
    );
    return addr;
  }

  async sendToken(fromAddress: string, toAddress: string, mint: string, amount: number): Promise<ActionResult> {
    const from = new PublicKey(fromAddress);
    const mintPk = new PublicKey(mint);
    const toPk = new PublicKey(toAddress);
    const source = await this.associatedTokenAddress(from, mintPk);
    const dest = await this.associatedTokenAddress(toPk, mintPk);
    const amountBuf = Buffer.alloc(8);
    amountBuf.writeBigUInt64LE(BigInt(Math.round(amount * 1e6)));
    const ix = {
      programId: TOKEN_PROGRAM_ID,
      keys: [
        { pubkey: source, isSigner: false, isWritable: true },
        { pubkey: dest, isSigner: false, isWritable: true },
        { pubkey: from, isSigner: true, isWritable: false },
      ],
      data: Buffer.concat([Buffer.from([1]), amountBuf]),
    };
    const action = buildActionRequest(ActionKind.TransferSpl, { mint, amount, to: toAddress });
    if (amount === 1) action.kind = ActionKind.TransferNft;
    return this.execute(action, from, [ix]);
  }

  async swap(fromAddress: string, inputMint: string, outputMint: string, amount: number): Promise<ActionResult> {
    const quote = await this.features.getSwapQuote(inputMint, outputMint, amount);
    const txBytes = await this.features.buildSwapTransaction(quote, fromAddress);
    const from = new PublicKey(fromAddress);
    const rules = await new SolanaStateService(this.rpcUrl).detectState();
    if (txBytes.length > rules.maxTxBytes) throw new Error('Swap tx exceeds network size limit');
    const sigs = await cardService.signTransaction(txBytes, 0x80);
    const tx = VersionedTransaction.deserialize(txBytes);
    tx.addSignature(from, sigs.ed25519);
    const conn = new Connection(this.rpcUrl, 'confirmed');
    const signature = await conn.sendRawTransaction(tx.serialize());
    return { signature, action: buildActionRequest(ActionKind.Swap, { inputMint, outputMint, amount }) };
  }

  async delegateStake(fromAddress: string, stakeAccount: string, voteAccount: string, lamports: number): Promise<ActionResult> {
    const from = new PublicKey(fromAddress);
    const stake = new PublicKey(stakeAccount);
    const ixs = lamports > 0
      ? [SystemProgram.transfer({ fromPubkey: from, toPubkey: stake, lamports }), StakeProgram.delegate({ stakePubkey: stake, authorizedPubkey: from, votePubkey: new PublicKey(voteAccount) })]
      : [StakeProgram.delegate({ stakePubkey: stake, authorizedPubkey: from, votePubkey: new PublicKey(voteAccount) })];
    return this.execute(buildActionRequest(ActionKind.StakeDelegate, { stakeAccount, voteAccount }), from, ixs);
  }

  async unstake(fromAddress: string, stakeAccount: string): Promise<ActionResult> {
    const from = new PublicKey(fromAddress);
    const ix = StakeProgram.deactivate({ stakePubkey: new PublicKey(stakeAccount), authorizedPubkey: from });
    return this.execute(buildActionRequest(ActionKind.StakeUnstake, { stakeAccount }), from, [ix]);
  }

  async addMemo(fromAddress: string, memo: string, inner?: any[]): Promise<ActionResult> {
    const from = new PublicKey(fromAddress);
    const memoIx = { programId: MEMO_PROGRAM_ID, keys: [{ pubkey: from, isSigner: true, isWritable: false }], data: Buffer.from(memo, 'utf8') };
    return this.execute(buildActionRequest(ActionKind.AddMemo, { memo }), from, [...(inner ?? []), memoIx]);
  }

  async withPriorityFee(fromAddress: string, microlamports: number, action: SolanaActionRequest, instructions: any[]): Promise<ActionResult> {
    const from = new PublicKey(fromAddress);
    const feeIx = ComputeBudgetProgram.setComputeUnitPrice({ microLamports: microlamports });
    return this.execute(action, from, [feeIx, ...instructions]);
  }

  async signMessage(message: Uint8Array): Promise<Uint8Array> {
    const sig = await cardService.signTransaction(message, 0x00);
    return sig.ed25519;
  }
}

export const solanaActionsService = new SolanaActionsService();
