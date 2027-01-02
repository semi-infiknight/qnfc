/**
 * Ecosystem compatibility — Horqrux works with every Solana dApp, DeFi
 * protocol, multisig and wallet, because signing is universal: any versioned
 * transaction, any program, any message. The catalog in actions.ts is only a
 * UI shortcut; dApp-supplied transactions are signed as-is.
 *
 * This module defines the Wallet Standard descriptor (so dApps discover the
 * wallet automatically) and the compatibility matrix data.
 */

export const SOLANA_CHAINS = ['solana:mainnet', 'solana:devnet', 'solana:testnet'] as const;

export const WALLET_STANDARD_FEATURES = [
  'standard:connect',
  'standard:disconnect',
  'standard:signMessage',
  'standard:signTransaction',
  'standard:signAndSendTransaction',
  'standard:signIn',
  'solana:signAllTransactions',
] as const;

export interface WalletStandardDescriptor {
  wallet: string;
  version: string;
  chains: readonly string[];
  features: readonly string[];
  icon: string;
}

export function walletStandardDescriptor(): WalletStandardDescriptor {
  return {
    wallet: 'Horqrux',
    version: '2.0.0',
    chains: SOLANA_CHAINS,
    features: WALLET_STANDARD_FEATURES,
    icon: 'data:image/svg+xml;base64,horqrux',
  };
}

export interface CompatEntry {
  name: string;
  kind: 'dex' | 'lending' | 'perps' | 'multisig' | 'nft' | 'payments' | 'staking' | 'governance' | 'wallet' | 'infra';
  how: string;
}

export const COMPAT_MATRIX: CompatEntry[] = [
  { name: 'Jupiter (DEX aggregator)', kind: 'dex', how: 'Wallet Standard + window.solana; swap action built-in' },
  { name: 'Kamino (lending/lending vaults)', kind: 'lending', how: 'Wallet Standard; arbitrary Kamino instructions signed as raw tx' },
  { name: 'Marginfi', kind: 'lending', how: 'Wallet Standard; raw tx signing' },
  { name: 'Drift (perps)', kind: 'perps', how: 'Wallet Standard; raw tx signing' },
  { name: 'Phoenix / OpenBook', kind: 'dex', how: 'Wallet Standard; raw tx signing' },
  { name: 'Squads v4 (multisig)', kind: 'multisig', how: 'Wallet Standard; multisig proposal txs signed as member key' },
  { name: 'Magic Eden / Tensor (NFT)', kind: 'nft', how: 'Wallet Standard; buy/list/sign raw txs' },
  { name: 'Marinade / Jito (staking)', kind: 'staking', how: 'built-in stake actions + raw tx' },
  { name: 'Realms / governance', kind: 'governance', how: 'raw tx signing' },
  { name: 'Solana Pay', kind: 'payments', how: 'SDM tap-to-pay URL on card + in-app' },
  { name: 'Light / Helius (ZK compression)', kind: 'infra', how: 'raw versioned tx signing incl. address lookup tables' },
  { name: 'Token-2022', kind: 'infra', how: 'raw tx signing' },
  { name: 'Phantom', kind: 'wallet', how: 'import/export keys + same Wallet Standard surface' },
  { name: 'Solflare', kind: 'wallet', how: 'import/export keys + same Wallet Standard surface' },
  { name: 'Backpack / Ledger Live', kind: 'wallet', how: 'import/export keys; Ledger via USB transport' },
  { name: 'Titan (swap)', kind: 'dex', how: 'Wallet Standard; raw tx signing' },
  { name: 'Jup Lend (earn)', kind: 'lending', how: 'built-in lend action via Jup Lend API + raw tx' },
  { name: 'DeFiCarrot', kind: 'infra', how: 'Wallet Standard; raw tx signing' },
  { name: 'Solana Name Service (.sol)', kind: 'infra', how: 'SnsService: hashed-name resolution, no central API' },
  { name: 'Anza Internet Capital Markets (ACE/BAM)', kind: 'infra', how: 'fast signing path + Jito bundles; DoubleZero low-latency RPC supported via flex transport config' },
  { name: 'DoubleZero (dedicated network)', kind: 'infra', how: 'RPC endpoint selectable in flex layer for low-latency txs' },
];

export function isUniversalProgram(programId: string): boolean {
  return typeof programId === 'string' && programId.length >= 32;
}
