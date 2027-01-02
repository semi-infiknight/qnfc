# New stacks — x402, explorers, arbitrary contracts, emerging Solana stacks

Horqrux signs **any** transaction, so every smart contract on Solana works —
the layer below makes the *surrounding* stacks work too: verifying what you
signed on explorers, paying for APIs with x402 micropayments, and the new
protocol stacks.

## Arbitrary smart contracts

- Universal versioned-tx signing: any program ID, any instruction data, CPIs, ALTs
- `KNOWN_PROGRAMS` / `lookupProgram()` in `sdk/src/stacks.ts`: metadata
  (name, verified, category) for review screens; unknown programs are
  flagged "Unknown program" but still signable with a warning — never blocked
- Covered categories: system, tokens (SPL + Token-2022), DEX, lending, perps,
  multisig (Squads), NFT (Metaplex/Bubblegum), governance, staking, payments,
  infra (memo, compute budget, ALT, BPF upgrades, Jito)

## Explorers

`ExplorerService` (mobile) + `explorerTxUrl` / `explorerAddressUrl` (sdk):
cluster-aware links for **Solscan, SolanaFM, explorer.solana.com** (mainnet /
devnet / testnet) plus tx history fetch. Every card-signed tx can be verified
at `solscan.io/tx/<signature>`.

## x402 micropayments (HTTP 402)

`X402Service.fetchWithPayment(url, payerAddress)`:

1. plain fetch → if `402`, parse the challenge (`X-PAYMENT-REQUIRED` header or
   JSON body `accepts[]`: scheme, network, maxAmountRequired, payTo, asset)
2. build a USDC SPL transfer to `payTo` (`buildPaymentMessage`)
3. **sign with the card** (one tap, state-aware scheme) and submit
4. retry the request with the `X-PAYMENT` header (base64-encoded settlement)

Works with any x402-enabled API on Solana (USDC settlement).

## Emerging stacks (all supported via universal signing)

- **ZK compression** — Light Protocol / Bubblegum, address lookup tables
- **SPL Token-2022** — transfer hooks, confidential transfers, mint extensions
- **Jito bundles / MEV** — bundle + tip txs
- **8KB / 12KB tx states** (SIMD-0742), **Q-Day recovery** (SIMD-0782 `0xFE`)

Full list: `SUPPORTED_STACKS` in `sdk/src/stacks.ts`.

## Files

- `sdk/src/stacks.ts` — explorers, x402 challenge/payment codecs, program registry, stack list
- `mobile/src/services/X402Service.ts` — 402 challenge → card-signed payment → retry
- `mobile/src/services/ExplorerService.ts` — links + history
