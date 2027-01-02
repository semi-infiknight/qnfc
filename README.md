<div align="center">

# Horqrux

### The post-quantum NFC card for Solana. Tap to sign.

[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](CONTRIBUTING.md)
[![Security](https://img.shields.io/badge/security-disclosure-blue.svg)](SECURITY.md)
[![Solana](https://img.shields.io/badge/Solana-native-14F195?logo=solana)](docs/SOLANA_INTEGRATION.md)
[![Post-Quantum](https://img.shields.io/badge/PQC-ML--DSA--44%20%2B%20FN--DSA--512-9945FF)](#post-quantum-ready)

<img src="web/banner.svg" alt="Horqrux" width="100%"/>

**Horqrux** is an open-source hardware wallet in the shape of an NFC card.
Keys are generated inside an EAL6+ secure element and **never leave the chip**.
Tap the card against your phone to sign Solana transactions — with
**Ed25519 today** and **ML-DSA-44 / FN-DSA-512 post-quantum signatures on the
same card** for when Solana goes quantum-safe (Feb 2027).

[Get a dev card](#quick-start) · [Read the research](docs/RESEARCH.md) · [SDK for developers](sdk/README.md) · [Security policy](SECURITY.md)

</div>

---

## Why Horqrux

| | Horqrux | Tangem | Solflare Shield | Ledger |
|---|:---:|:---:|:---:|:---:|
| Open source (card + app + SDK) | ✅ MIT | ⚠️ app only | ❌ | ⚠️ partial |
| NFC tap-to-sign | ✅ | ✅ | ✅ | ❌ |
| Post-quantum **on the card** | ✅ ML-DSA-44 + FN-DSA-512 | ❌ frozen firmware | ❌ | ❌ |
| Threshold 2-of-2 (card + phone) | ✅ | ❌ | ❌ | ❌ |
| Anti-relay (FWT distance bounding) | ✅ | ❌ | ❌ | ❌ |
| Q-Day recovery registered (SIMD-0782) | ✅ | ❌ | ❌ | ❌ |
| Split-tap PQC signing | ✅ | ❌ | ❌ | ❌ |
| Tap-to-receive (NDEF Solana Pay) | ✅ | ❌ | ❌ | ❌ |
| Solana-native depth (priority fees, Jupiter, staking) | ✅ | ⚠️ | ✅ | ⚠️ |
| Works in **every** Solana state (legacy→PQC→Q-Day) | ✅ | ❌ | ❌ | ❌ |

**One card. Every era of Solana.** See [Solana state compatibility](docs/SOLANA_STATE_COMPATIBILITY.md).

---

## How it works

```
┌──────────────┐     NFC tap (ISO 14443-4)      ┌──────────────────────┐
│   Phone app  │  ═══════════════════════════   │    NFC Smart Card     │
│  (React      │   SELECT → GET_PUBKEY →        │  ┌────────────────┐  │
│   Native)    │   SIGN_TX (chunked) → sigs     │  │  JavaCard      │  │
│              │                               │  │  Applet        │  │
└──────────────┘                               │  │  ┌──────────┐  │  │
                                               │  │  │ Ed25519  │  │  │
                                               │  │  │ ML-DSA-44│  │  │
                                               │  │  │ FN-DSA   │  │  │
                                               │  │  └──────────┘  │  │
                                               │  │  EAL6+ SE      │  │
                                               │  └────────────────┘  │
                                               └──────────────────────┘
        One tap → card returns Ed25519 (64B) + ML-DSA-44 (2,420B) + FN-DSA-512 (666B)
```

The phone builds the Solana transaction, streams it to the card over NFC in
≤240-byte APDU chunks, and the card signs inside the secure element. The app
submits the result to Solana. Full flow: [ARCHITECTURE.md](docs/ARCHITECTURE.md).

---

## Quick start

### Card firmware
```bash
export JC_HOME=/path/to/jcdk3.2   # Oracle Java Card Development Kit
cd card && ./build.sh             # → card/build/cap/horqrux.cap
gp -install card/build/cap/horqrux.cap   # flash to NXP JCOP 4 / Infineon SLC38
```

### Mobile app (Android — full NFC APDU)
```bash
cd mobile && npm install
npx expo run:android               # dev build on an NFC phone
# or production:
eas build --platform android --profile production
```

### SDK (integrate into any app)
```bash
npm install @horqrux/sdk
```
```ts
import { HorqruxCard } from '@horqrux/sdk';
const card = new HorqruxCard();
const address = await card.getAddress();              // tap
const sigs = await card.signTransaction(msgBytes);      // tap → Ed25519 + ML-DSA-44
```

---

## Post-quantum ready

Solana activates post-quantum signatures on mainnet in **February 2027**
(SIMD-0759, v2 typed transactions, ML-DSA-44). Horqrux cards are already ready:

- **ML-DSA-44** (FIPS 204) signed on the secure element — scheme `0x01` in v2 txs
- **FN-DSA-512** (Falcon, 666B sigs) — compatible with Blueshift Afterglow and SIMD-0461
- **Hybrid v2 transactions** — Ed25519 (`0x00`) + ML-DSA-44 (`0x01`) in one tx, valid before and after the switch
- **Q-Day insurance** — card's PQ pubkey pre-registered in the SIMD-0782 pq-key-registry; at cutover the wallet recovers automatically (scheme `0xFE`), no firmware update
- **Split-tap ML-DSA** — quantum-safe signing split across 3 NFC taps for passive cards

Details: [RESEARCH.md](docs/RESEARCH.md) · [SOLANA_STATE_COMPATIBILITY.md](docs/SOLANA_STATE_COMPATIBILITY.md)

---

## Security

- Keys generated and stored in an **EAL6+ secure element** — non-exportable
- **SCP02 secure channel** (AES-128-CMAC mutual auth) for all sensitive APDUs
- **PIN** (salted SHA-256, 5-try lockout) + optional **biometric gate** on the phone
- **Anti-relay**: FWT distance bounding + monotonic nonce replay guard
- **Threshold 2-of-2** (optional): key split between card and phone — neither alone can sign
- **Card attestation**: factory-signed challenge-response, verifiable against the provisioning backend

Threat model: [docs/SECURITY.md](docs/SECURITY.md) · Report vulnerabilities: [SECURITY.md](SECURITY.md) (72h ack, 90d fix, safe harbor)

---

## Hardware options — one wallet, any NFC chip

| Tier | Chips | PQC signing | Price | Best for |
|------|-------|-------------|-------|----------|
| **Full** | JCOP 4 PCB, JCOP 4 bare, SLE 78, SmartCafe | on-card (ML-DSA-44/87 + FN-DSA-512) | ~$5/unit | high value, Q-Day recovery |
| **Secure module** | SE050/051/052, STSAFE-A110, OPTIGA Trust M | SE-assisted (Ed25519 in SE, ML-DSA phone-side) | ~$3.50/unit | certified SE, no custom PCB |
| **Lite** | NTAG 424 DNA, DESFire EV3, MIFARE Plus, NTAG 21x, ST25DV | phone-side, 2-of-2 threshold with card | ~$2/unit | everyday spending, tap-to-pay |
| **Phone only** | Secure Enclave | phone-only Ed25519 | free | watch-only, no card yet |

The app auto-detects the chip on every tap (`detectStockChip` in `@horqrux/sdk`) and adapts; any stock chip can also be picked manually. Full details: [docs/hardware-design/HARDWARE_OPTIONS.md](docs/hardware-design/HARDWARE_OPTIONS.md) · [docs/hardware-design/STOCK_CHIPS.md](docs/hardware-design/STOCK_CHIPS.md)

---

## Repo map

```
Horqrux/
├── card/        JavaCard applet — 10 classes (signing, threshold, relay, backup, PQC)
├── sdk/         @horqrux/sdk — npm package for third-party apps
├── mobile/      React Native app — onboarding, wallet, swaps, staking
├── backend/     Provisioning + attestation service (reference)
├── web/         Landing page + app store metadata
├── protocol/    APDU protocol v1 + v2 specs
├── docs/        Architecture · Research · Hardware · Release · Comparisons
└── scripts/     Build · deploy · release · manufacturing runbook
```

## Documentation

| Doc | What |
|-----|------|
| [Architecture](docs/ARCHITECTURE.md) | System design, data flow, memory budget |
| [Research](docs/RESEARCH.md) | The 7 novel contributions, with citations |
| [Solana integration](docs/SOLANA_INTEGRATION.md) | v0/v2 transactions, SIMD-0759 |
| [State compatibility](docs/SOLANA_STATE_COMPATIBILITY.md) | Every Solana state, one card |
| [Flexibility](docs/FLEXIBILITY.md) | Transport, chip, chain, scheme — all swappable |
| [Stock chips](docs/hardware-design/STOCK_CHIPS.md) | Every common NFC chip supported |
| [Solana actions](docs/SOLANA_ACTIONS.md) | Swaps, staking, NFTs, dApp sessions from the card |
| [Universal compatibility](docs/UNIVERSAL_COMPAT.md) | Wallet Standard + deep links — works with every dApp and wallet |
| [New stacks](docs/NEW_STACKS.md) | x402 payments, explorers, all contracts, ZK/Token-2022/Jito |
| [Unruggable roadmap](docs/UNRUGGABLE_ROADMAP.md) | Clear signing, SNS, Jup Lend, privacy, ICM alignment |
| [Solana Seeker](docs/SEEKER.md) | MWA signer + Seed Vault pairing on the Seeker phone |
| [Security model](docs/SECURITY.md) | Threats, mitigations, key lifecycle |
| [Hardware](docs/HARDWARE.md) | Reference BOM, antenna, memory |
| [Hardware options](docs/hardware-design/HARDWARE_OPTIONS.md) | Full vs Lite (NTAG 424) vs phone-only tiers |
| [Form factors](docs/HARDWARE_FORM_FACTORS.md) | Card, ring, sticker |
| [Release guide](docs/RELEASE.md) | Ship card + app + GitHub release |
| [Manufacturing](scripts/manufacturing/RUNBOOK.md) | 5-phase production runbook |
| [vs Tangem](docs/comparison/TANGEM.md) | Honest head-to-head |
| [Positioning](docs/comparison/POSITIONING.md) | Go-to-market |
| [iOS strategy](docs/IOS_STRATEGY.md) | Entitlement path + fallbacks |
| [APDU protocol v2](protocol/APDU_PROTOCOL_v2.md) | Full command spec |
| [FAQ](docs/FAQ.md) | Common questions |

## Roadmap

- [x] Hybrid PQC signing on-card (Ed25519 + ML-DSA-44 + FN-DSA-512)
- [x] Threshold 2-of-2, anti-relay, split-tap ML-DSA, Q-Day registry, dynamic NDEF
- [x] Full app + SDK + backend + CI + legal + manufacturing docs
- [x] Universal Solana-state compatibility
- [ ] Common Criteria EAL6+ product cert · EMVCo (if payment use case)
- [ ] Apple ISO 7816 entitlement (full iOS APDU)
- [ ] Third-party security audit (funded)

## Community

- [Contributing](CONTRIBUTING.md) · [Code of Conduct](CODE_OF_CONDUCT.md)
- [Discussions](https://github.com/semi-infiknight/horqrux/discussions) · [Issues](https://github.com/semi-infiknight/horqrux/issues)
- Security reports: see [SECURITY.md](SECURITY.md) — please don't open public issues for vulnerabilities

## License

[MIT](LICENSE) — card applet, app, SDK, backend, all of it.

---

<div align="center">
<b>Non-custodial. Your keys, your card, your risk.</b>
</div>
