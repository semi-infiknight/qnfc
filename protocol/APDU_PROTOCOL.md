# Horqrux APDU Protocol Specification v1.0

Communication between the phone (host) and the Horqrux card applet over ISO-DEP (NFC Type 4 / ISO 7816-4).

## Transport

- **Protocol**: ISO-DEP (ISO/IEC 14443-4), T=1 or T=CL
- **Android**: `android.nfc.tech.IsoDep` — `transceive()` for raw APDU exchange
- **iOS**: Core NFC tag reading; full APDU requires NFC entitlement
- **Max APDU data**: 240 bytes per command (safe for NFC framing); extended APDUs supported on JavaCard 3.0.5+

## AID

```
A0 00 00 03 08 00 00 10 00 48 52 43 58 01
│  │  │  │  │  │  │  │  │  │  │  │  │  │  │  └── Applet ID (HORQRUX v1)
│  │  │  │  │  │  │  │  │  │  │  │  │  │  └─── RID continuation
│  │  │  │  │  │  │  │  │  │  │  │  │  └─── "10 00" registered
│  │  │  │  │  │  │  │  │  │  │  │  └─── Application provider
│  │  │  │  │  │  │  │  │  │  │  └─── "08 00" payment system
│  │  │  │  │  │  │  │  │  │  └─── AID length (12 bytes follow)
│  │  │  │  │  │  │  │  │  └─── Proprietary (A0 00 00)
└─── ISO 7816-5 registered application provider
```

Short form: `A0 00 00 03 08 48 52 43 58 01` (selectable by 8-byte AID).

## CLA Byte

```
0x00  Standard ISO 7816 CLA
0x80  Proprietary CLA (Horqrux-specific commands)
```

## Command Summary

| INS  | Name             | P1   | P2   | Data In                          | Data Out                          | SW   |
|------|------------------|------|------|----------------------------------|-----------------------------------|------|
| 0xA4 | SELECT           | 0x04 | 0x00 | AID (8 bytes)                    | FCI                               | 9000 |
| 0x10 | GET_INFO         | 0x00 | 0x00 | —                                | Info blob (see below)             | 9000 |
| 0x20 | GENERATE_KEYS    | 0x00 | 0x00 | —                                | Status + pubkey hashes            | 9000 |
| 0x22 | IMPORT_SEED      | 0x00 | 0x00 | Encrypted seed (SCP02)           | Status                            | 9000 |
| 0x30 | GET_PUBKEY       | 0x00 | 0x01=Ed / 0x02=ML-DSA | —                     | Pubkey bytes                      | 9000 |
| 0x40 | SIGN_TX_BEGIN    | 0x00 | 0x00 | Tx metadata (see below)          | Session ID (2B)                   | 9000 |
| 0x41 | SIGN_TX_CHUNK    | seq# | 0x00 | Tx bytes (≤240B)                 | ACK                               | 9000 |
| 0x42 | SIGN_TX_FINALIZE | 0x00 | 0x00 | Last chunk flag + total length   | Ed25519 sig + ML-DSA sig          | 9000 |
| 0x50 | VERIFY_PIN       | 0x00 | 0x00 | Encrypted PIN (SCP02)            | Remaining tries (1B)              | 9000/63CX |
| 0x51 | CHANGE_PIN       | 0x00 | 0x00 | Encrypted new PIN (SCP02)        | Status                            | 9000 |
| 0x60 | RESET            | 0x00 | 0x00 | PIN + confirmation (SCP02)       | Status                            | 9000 |
| 0x70 | GET_ATTESTATION  | 0x00 | 0x00 | Challenge (16B)                  | Attestation response              | 9000 |

## Detailed Command Formats

### SELECT (0xA4)

```
C-APDU: 00 A4 04 00 08 A0 00 00 03 08 48 52 43 58 01 00
R-APDU: 6F 0A 84 08 A0 00 00 03 08 48 52 43 58 01 9000
```

### GET_INFO (0x10)

```
C-APDU: 80 10 00 00 00
R-APDU: [version_major(1) | version_minor(1) | patch(1) |
         supported_schemes_bitmap(2) | card_uid_len(1) | card_uid(N) |
         eeprom_free(2) | ram_free(2) | 9000]
```

Supported schemes bitmap:
- Bit 0: Ed25519
- Bit 1: ML-DSA-44
- Bit 2: ML-DSA-65
- Bit 3: ML-KEM-768 (future)

### GENERATE_KEYS (0x20)

```
C-APDU: 80 20 00 00 00
R-APDU: [status(1) | ed25519_pk_hash(32) | mldsa_pk_hash(32) | 9000]
status: 0x00=success, 0x01=already_initialized, 0xFF=error
```

Keys are generated inside the secure element. Only hashes of public keys are returned for verification.

### GET_PUBKEY (0x30)

```
C-APDU: 80 30 P1 00 00    (P1=0x01 Ed25519, P1=0x02 ML-DSA-44)
R-APDU (Ed25519):  [32-byte Ed25519 public key | 9000]
R-APDU (ML-DSA):   [1312-byte ML-DSA-44 public key | 9000]
```

ML-DSA-44 pubkey (1312 bytes) exceeds single APDU response. Use GET_PUBKEY with offset:

```
C-APDU: 80 30 02 P2 00   (P2 = chunk index: 0x00, 0x01, 0x02, 0x03, 0x04, 0x05)
R-APDU: [up to 240 bytes of pubkey | 9000]
```

### SIGN_TX_BEGIN (0x40)

```
C-APDU: 80 40 00 00 Lc [tx_metadata]
tx_metadata:
  [message_length(4, big-endian) | num_signers(1) | signer_index(1) |
   tx_version(1: 0x80=v0, 0x02=v2/PQC) | reserved(1) | 9000]
R-APDU: [session_id(2) | 9000]
```

### SIGN_TX_CHUNK (0x41)

```
C-APDU: 80 41 P1 00 Lc [chunk_data]
P1 = sequence number (0x00..0xFF, wraps)
chunk_data: up to 240 bytes of the serialized transaction message
R-APDU: 9000 (ACK)
```

### SIGN_TX_FINALIZE (0x42)

```
C-APDU: 80 42 00 00 Lc [last_chunk(≤240B) | total_length(4)]
R-APDU: [ed25519_sig(64) | mldsa_sig_len(2, BE) | mldsa_sig(2420) | 9000]
Total R-APDU: 64 + 2 + 2420 + 2 = 2488 bytes → sent in response APDU chain or extended APDU
```

If extended APDUs are not available, the card returns the Ed25519 sig first, then ML-DSA sig via subsequent GET_SIGNATURE commands.

### VERIFY_PIN (0x50)

```
C-APDU: 80 50 00 00 Lc [encrypted_pin_block]
R-APDU: [remaining_tries(1) | 9000]  or  [63 CX] where X = remaining tries
```

### RESET (0x60)

```
C-APDU: 80 60 00 00 Lc [encrypted(pin + 0xFF confirm byte)]
R-APDU: 9000 (all keys wiped, card returns to uninitialized state)
```

## Secure Messaging (SCP02)

All sensitive commands (IMPORT_SEED, VERIFY_PIN, CHANGE_PIN, RESET, SIGN_TX_*) are wrapped in SCP02 secure channel:

1. Phone sends `80 50 80 00 08 [host_challenge(8)]` → card returns card challenge + cryptogram
2. Both sides derive session keys (ENC, MAC) from mutual authentication
3. Subsequent APDUs are MAC-protected and optionally encrypted

## Error Codes

| SW    | Meaning |
|-------|---------|
| 9000  | Success |
| 63CX  | PIN verification failed, X tries remaining |
| 6700  | Wrong length |
| 6A82  | Applet not found / not selected |
| 6A86  | Incorrect P1/P2 |
| 6D00  | INS not supported |
| 6E00  | CLA not supported |
| 6F00  | Internal error / no keys generated |
| 6985  | Conditions not satisfied (e.g., signing without PIN verified) |
