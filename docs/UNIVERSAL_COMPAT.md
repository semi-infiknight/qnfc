# Universal compatibility — every Solana app, every wallet

Horqrux signs **any** versioned transaction, any program, any message. The
in-app action catalog (`docs/SOLANA_ACTIONS.md`) is only a shortcut UI —
dApp-supplied transactions are signed as-is, so every protocol on Solana works
without Horqrux knowing about it.

## How dApps connect

| Channel | Mechanism | Status |
|---------|-----------|--------|
| **Wallet Standard** | `WalletStandardService` registers the wallet descriptor (chains `solana:mainnet/devnet/testnet`, features `standard:connect/signMessage/signTransaction/signAndSendTransaction/signIn`, `solana:signAllTransactions`) — this is how Jupiter, Kamino, Squads, Magic Eden, Tensor, etc. discover wallets | ✅ |
| **`window.solana` provider** | same service exposes the provider shape (`connect`, `signMessage`, `signTransaction`, `signAllTransactions`, `signAndSendTransaction`, `signIn`) | ✅ |
| **Deep links** | `solana:<address>?amount=&memo=&reference=` parsed by `DappLinkService` into an approvable request | ✅ |
| **QR / air-gap** | `Transport.Qr` in the flex layer — same APDUs chunked over animated QR | ✅ |

Every request is origin-bound, 60 s TTL, and requires a card tap + PIN — no
silent signing, even for auto-approved sessions the card gates the key.

## Protocol matrix

| Category | Protocols | Notes |
|----------|-----------|-------|
| DEX | Jupiter, Phoenix, OpenBook, Raydium | swap action built-in; rest via raw tx |
| Lending | Kamino, Marginfi, Drift, Solend | raw tx signing |
| Perps | Drift, Mango v4 | raw tx signing |
| Multisig | Squads v4, SPL Governance multisig | member-key signing of proposal txs |
| NFT marketplaces | Magic Eden, Tensor, Exchange | buy/list via raw tx |
| Staking / liquid staking | Marinade, Jito, BlazeStake | built-in stake actions + raw tx |
| Governance | Realms, SPL Governance | raw tx signing |
| Payments | Solana Pay | SDM tap-to-pay URL on the card itself |
| Infra | Token-2022, ZK compression (Light/Helius), ALTs | raw versioned tx signing |

Full data: `COMPAT_MATRIX` in `sdk/src/ecosystem.ts`.

## Wallet-to-wallet portability

`WalletImportService` imports a **BIP-39 mnemonic** (Phantom/Solflare/Backpack
standard, `m/44'/501'/i'/0'`) or a raw bs58 private key, and exports the
Horqrux address — same key in every wallet, plus the card's VSS backup for
chip-to-chip moves. No lock-in on any side.

## Files

- `sdk/src/ecosystem.ts` — Wallet Standard descriptor, chains, features, compat matrix
- `mobile/src/services/WalletStandardService.ts` — registration + provider
- `mobile/src/services/DappLinkService.ts` — `solana:` deep links
- `mobile/src/services/WalletImportService.ts` — mnemonic / private-key import-export
- `mobile/src/services/DappSessionService.ts` — approval-gated signing core
