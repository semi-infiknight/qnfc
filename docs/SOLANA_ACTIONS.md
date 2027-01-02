# Solana dApp & actions integration

Horqrux is a full Solana wallet, not just a signer: every action you'd
normally do in Phantom/Solflare works from the card, and external dApps can
request signing through a wallet-standard-style session.

## Action catalog

`ActionKind` in `sdk/src/actions.ts` — each entry declares its UI title,
sign mode, on-chain programs touched, and whether the hybrid PQC scheme
applies in PQC network states:

| Action | Programs | Sign mode |
|--------|----------|-----------|
| Send SOL | SystemProgram | send |
| Send SPL token | TokenProgram + ATA | send |
| Send NFT | TokenProgram + ATA + Metadata | send |
| Swap | Jupiter Aggregator v6 | send |
| Stake delegate / unstake / withdraw / merge | StakeProgram (+System) | send |
| Add memo | MemoProgram | send |
| Priority fee | ComputeBudgetProgram | send (prefix ix) |
| Durable nonce | SystemProgram | send |
| Vote / governance | Vote / Governance | send |
| Sign message (off-chain) | none | message |
| dApp raw transaction | dApp-supplied | sign / send |

## dApp sessions

`mobile/src/services/DappSessionService.ts` implements the provider surface:

- `connect(origin)` → session bound to the origin host, optional auto-approve
- `signMessage` / `signTransaction` / `signAllTransactions` / `signAndSendTransaction`
- every request: origin-bound, 60 s TTL, explicit user approval (card tap +
  PIN gate) unless the session is auto-approved; pending requests are listed
  in the Actions screen
- `signAndSendTransaction` deserializes the versioned tx, signs the message
  with the card (scheme chosen from the detected network state), re-assembles
  and submits

Any dApp exposing `window.solana`-compatible requests can be wired to this
service; the SDK exports the action types so third-party wallets can reuse
the catalog.

## State-aware execution

`SolanaActionsService` builds instructions, then for every send:

1. `SolanaStateService.detectState()` — legacy / v1 / PQC-v2 / 8KB / 12KB / Q-Day
2. compile v0 message, enforce the state's `maxTxBytes`
3. one tap → card returns Ed25519 + ML-DSA-44 (+FN-DSA) hybrid signatures
4. assemble the correct tx format for the state and submit

So the same action works on current Solana, every future PQC state, and
Q-Day recovery, without app updates.

## Files

- `sdk/src/actions.ts` — `ActionKind`, `ACTION_CATALOG`, `buildActionRequest`
- `mobile/src/services/SolanaActionsService.ts` — action implementations
- `mobile/src/services/DappSessionService.ts` — dApp session/provider layer
- `mobile/src/screens/ActionsScreen.tsx` — in-app action launcher
