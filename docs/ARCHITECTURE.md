# Horqrux Architecture

## System Overview

```
┌─────────────────────────────────────────────────────────────────┐
│                         PHONE (Host)                             │
│  ┌─────────────┐  ┌──────────────┐  ┌────────────────────────┐  │
│  │  React      │  │  ApduClient  │  │  SolanaService         │  │
│  │  Native UI  │→│  (chunking)  │→│  (tx building, RPC)    │  │
│  └─────────────┘  └──────┬───────┘  └────────────────────────┘  │
│                          ↓                                       │
│                   ┌──────────────┐                              │
│                   │  NfcService  │  IsoDep.transceive()         │
│                   │  (Android)   │                              │
│                   └──────┬───────┘                              │
│                          │ NFC RF (13.56 MHz, ISO 14443-4)      │
└──────────────────────────┼──────────────────────────────────────┘
                           ↓
┌─────────────────────────────────────────────────────────────────┐
│                      NFC SMART CARD                              │
│  ┌─────────────────────────────────────────────────────────┐    │
│  │              JavaCard Runtime (JCRE)                      │    │
│  │  ┌─────────────┐  ┌──────────────┐  ┌────────────────┐  │    │
│  │  │ HorqruxApplet  │  │ ApduProtocol │  │ SigningEngine  │  │    │
│  │  │ (APDU disp.)│→│ (state mach.)│→│ (Ed25519+ML-DSA)│  │    │
│  │  └─────────────┘  └──────────────┘  └───────┬────────┘  │    │
│  │                                             ↓            │    │
│  │                                       ┌──────────────┐    │    │
│  │                                       │  KeyManager  │    │    │
│  │                                       │ (secure keys)│    │    │
│  │                                       └──────────────┘    │    │
│  │  ┌─────────────┐                              ┌────────┐ │    │
│  │  │ PinManager  │                              │EEPROM  │ │    │
│  │  │ (auth)      │                              │(keys)  │ │    │
│  │  └─────────────┘                              └────────┘ │    │
│  └─────────────────────────────────────────────────────────┘    │
│                    Secure Element (EAL5+/EAL6+)                  │
└─────────────────────────────────────────────────────────────────┘
```

## Data Flow: Signing a Solana Transaction

```
1. Phone builds v0 tx message (web3.js)
        │
        ▼
2. ApduClient.signTransaction(messageBytes)
        │
        ├── SELECT AID (00 A4 04 00 ...)
        ├── SIGN_TX_BEGIN  (80 40 00 00 | metadata)
        │       → card: session_id (2B)
        ├── SIGN_TX_CHUNK  (80 41 seq 00 | chunk≤240B) × N
        │       → card: 9000 ACK each
        └── SIGN_TX_FINALIZE (80 42 00 00 | last_chunk + len)
                → card: ed25519_sig(64B) + mldsa_sig(2420B)
        │
        ▼
3. Phone assembles VersionedTransaction with Ed25519 sig
        │
        ▼
4. Submit to Solana RPC → confirmed on-chain
```

## Memory Budget (Card)

| Component | Size | Type |
|-----------|------|------|
| Ed25519 private key (seed) | 32 B | EEPROM |
| Ed25519 public key | 32 B | EEPROM |
| ML-DSA-44 private key | 2,560 B | EEPROM |
| ML-DSA-44 public key | 1,312 B | EEPROM |
| PIN hash + salt | 48 B | EEPROM |
| Card UID + attestation | 72 B | EEPROM |
| Tx message buffer | 1,664 B | RAM (transient) |
| SHA-512 hash buffer | 64 B | RAM (transient) |
| Signature output buffer | 2,486 B | RAM (transient) |
| **Total persistent** | **~4.2 KB** | EEPROM |
| **Total transient** | **~4.2 KB** | RAM |

This fits comfortably in a 16 KB EEPROM / 4 KB RAM secure element (e.g., NXP JCOP 4, Infineon SLC38).

## Hybrid Signature Strategy

Every transaction gets **both** signatures from the card:

| Signature | Size | Use |
|-----------|------|-----|
| Ed25519 | 64 B | Solana v0 transactions (today) |
| ML-DSA-44 | 2,420 B | Solana v2 transactions (SIMD-0759, PQC) |

The phone submits the Ed25519-signed v0 tx now. When Solana activates PQC (target: Feb 2027), the same card can sign v2 transactions with ML-DSA-44 — no firmware update needed.
