/**
 * New-stack compatibility — x402 micropayments, explorers, arbitrary smart
 * contracts, and the emerging Solana stacks (ZK compression, Token-2022,
 * Jito bundles/MEV, address lookup tables).
 *
 * Signing is universal (any program, any tx), so these helpers are about
 * *talking* to the stacks: explorer links, x402 challenge/payment encoding,
 * program metadata for review screens.
 */

export type Cluster = 'mainnet' | 'devnet' | 'testnet';

export const EXPLORERS: Record<Cluster, { name: string; base: string }[]> = {
  mainnet: [
    { name: 'Solscan', base: 'https://solscan.io' },
    { name: 'SolanaFM', base: 'https://solana.fm' },
    { name: 'Explorer', base: 'https://explorer.solana.com' },
  ],
  devnet: [
    { name: 'Solscan', base: 'https://solscan.io?cluster=devnet' },
    { name: 'Explorer', base: 'https://explorer.solana.com?cluster=devnet' },
  ],
  testnet: [{ name: 'Explorer', base: 'https://explorer.solana.com?cluster=testnet' }],
};

export function explorerTxUrl(signature: string, cluster: Cluster = 'mainnet'): string {
  return `${EXPLORERS[cluster][0].base}/tx/${signature}`;
}

export function explorerAddressUrl(address: string, cluster: Cluster = 'mainnet'): string {
  return `${EXPLORERS[cluster][0].base}/account/${address}`;
}

export interface X402Challenge {
  scheme: 'exact' | string;
  network: string;
  maxAmountRequired: string;
  payTo: string;
  asset: string;
  resource: string;
  description?: string;
}

export function isX402Response(status: number): boolean {
  return status === 402;
}

export function parseX402Challenge(headers: Record<string, string>, body: unknown): X402Challenge | null {
  const header = headers['x-payment-required'] ?? headers['X-PAYMENT-REQUIRED'];
  if (header) {
    try {
      const decoded = JSON.parse(Buffer.from(header, 'base64').toString('utf8'));
      return decoded.accepts?.[0] ?? decoded;
    } catch {
      return null;
    }
  }
  if (body && typeof body === 'object' && 'accepts' in (body as object)) {
    return (body as { accepts: X402Challenge[] }).accepts[0];
  }
  return null;
}

export function encodeX402Payment(payment: {
  scheme: string;
  network: string;
  txSignature: string;
  payer: string;
}): string {
  return Buffer.from(JSON.stringify(payment)).toString('base64');
}

export interface KnownProgram {
  programId: string;
  name: string;
  verified: boolean;
  category: 'system' | 'token' | 'dex' | 'lending' | 'perps' | 'multisig' | 'nft' | 'governance' | 'bridge' | 'staking' | 'payments' | 'infra' | 'unknown';
}

export const KNOWN_PROGRAMS: KnownProgram[] = [
  { programId: '11111111111111111111111111111111', name: 'System', verified: true, category: 'system' },
  { programId: 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', name: 'SPL Token', verified: true, category: 'token' },
  { programId: 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb', name: 'Token-2022', verified: true, category: 'token' },
  { programId: 'ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL', name: 'Associated Token', verified: true, category: 'token' },
  { programId: 'JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4', name: 'Jupiter v6', verified: true, category: 'dex' },
  { programId: 'KLend2g3cP87fffoy8q1mQqGKjrxjC8boSyAYavgmjD', name: 'Kamino Lend', verified: true, category: 'lending' },
  { programId: 'dRiftyHA39MWEi3m9aunc5MzRF1JYuBsbn6VPcn33UH', name: 'Drift', verified: true, category: 'perps' },
  { programId: 'SQDS4ep65T869zMMBKyuUq6aD6EgTu8psMjkvj52pCf', name: 'Squads v4', verified: true, category: 'multisig' },
  { programId: 'metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s', name: 'Metaplex', verified: true, category: 'nft' },
  { programId: 'T1pyyaTNZsKv2WcRAB8oVnk93mLJw2XzjtVYqCsaHqt', name: 'Jito tip (MEV)', verified: true, category: 'infra' },
  { programId: 'BGUMAp9Gq7iTEuizy4pqaxsTyUCBK68MDfK752saRPUY', name: 'Bubblegum (ZK compressed NFTs)', verified: true, category: 'infra' },
  { programId: 'Vote111111111111111111111111111111111111111', name: 'Vote', verified: true, category: 'governance' },
  { programId: 'Stake11111111111111111111111111111111111111', name: 'Stake', verified: true, category: 'staking' },
  { programId: 'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr', name: 'Memo', verified: true, category: 'infra' },
  { programId: 'ComputeBudget111111111111111111111111111111', name: 'Compute Budget', verified: true, category: 'infra' },
  { programId: 'AddressLookupTab1e1111111111111111111111111', name: 'Address Lookup Table', verified: true, category: 'infra' },
  { programId: 'BPFLoaderUpgradeab1e11111111111111111111111', name: 'BPF Loader (upgrades)', verified: true, category: 'infra' },
];

export function lookupProgram(programId: string): KnownProgram {
  return KNOWN_PROGRAMS.find((p) => p.programId === programId) ?? {
    programId,
    name: 'Unknown program',
    verified: false,
    category: 'unknown',
  };
}

export const SUPPORTED_STACKS = [
  'arbitrary smart contracts (universal tx signing)',
  'x402 HTTP micropayments (USDC pay-per-request)',
  'Solscan / SolanaFM / explorer.solana.com links + history',
  'ZK compression (Light Protocol, ALTs)',
  'SPL Token-2022 (transfer hooks, confidential transfers)',
  'Jito bundles / MEV protection',
  'versioned v0 transactions, 8KB/12KB tx states',
  'Q-Day pq-key-registry recovery (SIMD-0782)',
] as const;
