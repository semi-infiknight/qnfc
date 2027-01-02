# Following the Unruggable roadmap — Horqrux alignment map

Unruggable (Solana-native hardware wallet, Colosseum Grand Champion) published
its direction: Solana-only deep integration, a second device with a screen for
**Solana Clear Signing** and dual secure elements, native **Jito / Squads /
Jupiter / Jup Lend / Titan / SNS** integrations, **privacy** (Privacy Hackathon
winner), **Internet Capital Markets** readiness, open hardware/firmware, no
token, anti-rug posture. Horqrux maps every item — most already shipped:

| Unruggable roadmap item | Horqrux status | Where |
|------------------------|---------------|-------|
| Solana-native, one-chain focus | ✅ Solana-first; PQC-ready for every network state | `docs/SOLANA_STATE_COMPATIBILITY.md` |
| Solana Clear Signing on-device screen | ✅ app-side clear signing + card-bound digest; on-card display = A1-class hardware roadmap | `mobile/src/services/ClearSigningService.ts` |
| Dual secure elements (A1) | 🔶 Full tier = JCOP 4 EAL6+; Lite on NTAG 424 DNA; dual-SE is the next PCB rev | `docs/hardware-design/STOCK_CHIPS.md` |
| Jupiter swaps | ✅ built-in swap action | `SolanaActionsService.swap` |
| Squads multisig | ✅ native (member-key raw tx signing) | `docs/UNIVERSAL_COMPAT.md` |
| Jito (MEV/bundles) | ✅ bundle + tip txs, low-latency signing path (848 kbit/s ATS) | `docs/PHY_PROFILE.md`, stacks |
| Jup Lend (earn) | ✅ `LendService` deposit via Jup Lend API | `mobile/src/services/LendService.ts` |
| Titan swaps | ✅ via universal signing | `COMPAT_MATRIX` |
| SNS (.sol names) | ✅ `SnsService` hashed-name resolution, no central API | `mobile/src/services/SnsService.ts` |
| Privacy (Privacy Cash) | ✅ stealth addresses, ZK service, anonymous credentials, confidential path | `StealthZkService`, `AnonymousCredential` |
| Internet Capital Markets (ACE/BAM, DoubleZero) | ✅ fast card signing + DoubleZero low-latency RPC selectable in flex transport config | `sdk/src/flex.ts`, `SolanaStateService` |
| Open source hardware/firmware/PCB | ✅ KiCad project, BOM/CPL, HeyPCB order doc | `hardware/` |
| No token, anti-rug | ✅ MIT, no token, duress PIN, relay guard | `SECURITY.md`, card applet |
| Physical-button signing + 2FA unlock | ✅ PIN/biometric gate + duress PIN; button = device button on Full tier | `PinManager`, `DuressPin` |
| Validator / staking | ✅ stake create/delegate/unstake/withdraw/merge actions | `SolanaActionsService` |

## Clear Signing flow

`ClearSigningService.review(tx)` → human-readable lines (program names via the
`KNOWN_PROGRAMS` registry, unknown programs flagged) + SHA-256 digest.
`signReviewed()` refuses to sign if the tx bytes no longer hash to the reviewed
digest — what you review is what the card signs.

## Files

- `mobile/src/services/ClearSigningService.ts` — clear-signing review + bound signing
- `mobile/src/services/SnsService.ts` — .sol forward/reverse resolution
- `mobile/src/services/LendService.ts` — Jup Lend earn deposits
- `sdk/src/ecosystem.ts` — COMPAT_MATRIX extended (Titan, Jup Lend, DeFiCarrot, SNS, ACE/BAM, DoubleZero)
