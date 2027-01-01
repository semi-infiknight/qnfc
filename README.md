# qNFC — Solana-First Post-Quantum NFC Smart Card (Research Edition)

A Solana-native hardware wallet in the form of an NFC smart card. Tap it against a phone to sign transactions. Keys never leave the card's secure element. Hybrid Ed25519 + ML-DSA (FIPS 204) signing prepares for Solana's post-quantum future (SIMD-0759).

**Research contributions**: threshold 2-of-2 signing (card+phone), anti-relay FWT distance bounding, split-tap PQC signing, SIMD-0782 Q-Day registry, dynamic NDEF Solana Pay, FN-DSA-512 compact PQC, SIMD-0759 v2 hybrid transactions. See [docs/RESEARCH.md](docs/RESEARCH.md).

```
┌──────────────┐     NFC (ISO 14443 / APDU)     ┌──────────────────────┐
│              │  ═══════════════════════════════  │   NFC Smart Card     │
│  Phone App   │  SELECT AID → GET_PUBKEY →       │  ┌────────────────┐  │
│  (React      │  SIGN_TX (chunked) → signature   │  │  JavaCard      │  │
│   Native)    │                                  │  │  Applet        │  │
│              │  ←── Ed25519 sig + ML-DSA sig ── │  │  ┌──────────┐  │  │
└──────────────┘                                  │  │  │ Ed25519  │  │  │
                                                  │  │  │ keypair  │  │  │
                                                  │  │  ├──────────┤  │  │
                                                  │  │  │ ML-DSA   │  │  │
                                                  │  │  │ keypair  │  │  │
                                                  │  │  └──────────┘  │  │
                                                  │  │  Secure Element│  │
                                                  │  └────────────────┘  │
                                                  │   EAL5+/EAL6+ chip   │
                                                  └──────────────────────┘
```

## Why

| Existing option | Limitation | qNFC approach |
|---|---|---|
| Tangem card | Firmware not updatable; PQC done in phone app, not on-card | Keys and PQC signing both live in the card's secure element |
| Solflare Shield | Proprietary, closed source | Open-source JavaCard applet + open mobile app |
| Ledger (USB/Bluetooth) | Not tap-to-sign; no NFC | NFC Type 4 / ISO-DEP tap against phone |
| Cryptnox card | Ethereum-focused | Solana-first: native v0/v2 transaction signing, SIMD-0759 ML-DSA-44 |

## Architecture

```
qNFC/
├── card/                  JavaCard applet (runs on the secure element)
│   └── src/com/qnfc/applet/
│       ├── QNfcApplet.java       Main applet: APDU dispatcher
│       ├── KeyManager.java       Ed25519 + ML-DSA key lifecycle
│       ├── SigningEngine.java    Hybrid signing engine
│       ├── ApduProtocol.java     Command handler state machine
│       └── PinManager.java       PIN / retry counter
├── mobile/                React Native (Expo) companion app
│   └── src/
│       ├── services/
│       │   ├── NfcService.ts     IsoDep NFC transport (Android)
│       │   ├── ApduClient.ts     APDU command construction & chunking
│       │   ├── CardService.ts    High-level card operations
│       │   └── SolanaService.ts  Transaction building & submission
│       ├── screens/              UI screens
│       └── components/           Reusable UI components
├── protocol/              APDU protocol specification
│   └── APDU_PROTOCOL.md
├── docs/
│   ├── ARCHITECTURE.md
│   ├── SECURITY.md
│   └── SOLANA_INTEGRATION.md
└── scripts/               Build & deploy tooling
```

## APDU Protocol Overview

| INS | Command | Description |
|-----|---------|-------------|
| `0xA4` | SELECT | Select the qNFC applet by AID |
| `0x10` | GET_INFO | Firmware version, supported schemes, card UID |
| `0x20` | GENERATE_KEYS | Generate Ed25519 + ML-DSA-44 keypairs on-card |
| `0x22` | IMPORT_SEED | Import from BIP-39 mnemonic (Ed25519 path) |
| `0x30` | GET_PUBKEY | Return Ed25519 pubkey (32B) + ML-DSA pubkey (1312B) |
| `0x40` | SIGN_TX_BEGIN | Start signing session, send tx metadata |
| `0x41` | SIGN_TX_CHUNK | Stream transaction bytes (chunked, up to 240B/APDU) |
| `0x42` | SIGN_TX_FINALIZE | Finalize: card returns Ed25519 sig (64B) + ML-DSA sig (2420B) |
| `0x50` | VERIFY_PIN | PIN verification (with secure messaging) |
| `0x60` | RESET | Factory reset (requires PIN + confirmation) |
| `0x70` | GET_ATTESTATION | Return device attestation cert chain |

See [protocol/APDU_PROTOCOL.md](protocol/APDU_PROTOCOL.md) for the full specification.

## Hybrid Signing (Ed25519 + ML-DSA)

Every transaction is signed with **both** schemes:

1. **Ed25519** (64-byte sig) — works on Solana today (v0 transactions)
2. **ML-DSA-44** (2,420-byte sig, FIPS 204) — post-quantum, enabled via SIMD-0759 v2 transactions

The card returns both signatures. The phone app submits a v0 transaction with the Ed25519 sig now, and can submit a v2 transaction with the ML-DSA sig when the network activates PQC. This gives forward compatibility without a card firmware update.

## Card Requirements

- JavaCard 3.0.5+ (3.1+ recommended for PQC APIs)
- NFC Forum Type 4 Tag compliant (ISO/IEC 14443-4 / ISO-DEP)
- Secure element: NXP JCOP, Infineon SLC27/SLC38, or ST SAFEN'TN
- Minimum 16 KB EEPROM for key storage + 4 KB RAM for ML-DSA working memory
- EAL5+ / EAL6+ certified chip

## Mobile App

- React Native (Expo) — Android primary (full IsoDep APDU support)
- iOS: NFC tag reading supported; full APDU requires entitlement (future)
- Solana: `@solana/web3.js` v1 or `@solana/kit` for transaction building
- Mobile Wallet Adapter compatible

## Getting Started

### Build the card applet

```bash
cd card
./build.sh        # Requires Java Card Development Kit (JCDK) 3.1+
```

### Install on card

```bash
cd scripts
gp -install card/build/qnfc.cap   # GlobalPlatformPro
```

### Run the mobile app

```bash
cd mobile
npm install
npx expo start
```

## Security Model

- Private keys are generated on-card and **never exported**
- PIN-protected signing (PIN entered on phone, verified on-card via secure channel)
- Secure messaging (SCP02) for all sensitive APDUs
- Anti-hammering: PIN retry counter with exponential backoff
- ML-DSA signing uses constant-time operations in the secure element
- See [docs/SECURITY.md](docs/SECURITY.md)

## Roadmap

- [x] Project scaffolding & architecture
- [x] JavaCard applet with Ed25519 + ML-DSA-44 hybrid signing
- [x] APDU protocol v1 + v2 (research commands)
- [x] React Native companion app (Android NFC + iOS NDEF stub)
- [x] Solana v0 transaction signing (Ed25519)
- [x] **Threshold 2-of-2 signing** (additive key-split, card+phone)
- [x] **Anti-relay defense** (FWT distance bounding + nonce replay guard)
- [x] **Split-tap ML-DSA** (multi-tap PQC for passive energy budget)
- [x] **SIMD-0782 pq-key-registry** client (Q-Day recovery registration)
- [x] **Dynamic NDEF Solana Pay** on card (tap-to-receive, no app needed)
- [x] **FN-DSA-512** compact PQC engine (666B sigs, SIMD-0461)
- [x] **SIMD-0759 v2 hybrid typed transactions** (Ed25519 + ML-DSA-44)
- [x] **SCP02 secure messaging** (AES-128-CMAC mutual auth)
- [x] **Biometric-gated signing** (Face ID/fingerprint → 30s session token)
- [x] **Card attestation** (factory key, challenge-response, monotonic counter)
- [x] **Open-source hardware reference** (NXP JCOP 4 / Infineon SLC38)
- [ ] iOS full APDU (requires Apple ISO 7816 entitlement)
- [ ] Production security audit (EAL6+ certification)

## License

MIT
