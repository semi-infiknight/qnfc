# Stock chip matrix — Horqrux runs on every common NFC chip

The Horqrux applet and the Lite/SE-assisted protocols are not tied to one piece
of silicon. `STOCK_CHIPS` in `sdk/src/hardware.ts` is the canonical registry;
`detectStockChip()` auto-identifies chips that answer standard probes, and
every other chip can be selected manually in the app (same wallet, same key).

## The matrix

| Chip | Vendor | Tier | Crypto on chip | Programmable | ~$/unit | Auto-detect | Horqrux role |
|------|--------|------|----------------|--------------|---------|-------------|--------------|
| JCOP 4 / SmartMX (Horqrux PCB) | NXP | **Full** | AES + SCP + PQC applet | JavaCard | 3.50 | applet SELECT | on-card ML-DSA/FN-DSA/Ed25519 |
| JCOP 4 bare SE | NXP | **Full** | same | JavaCard | 3.50 | manual | flash Horqrux applet |
| Infineon SLE 78 | Infineon | **Full** | AES + SCP | JavaCard | 3.00 | manual | flash Horqrux applet |
| SmartCafe / Samsung S3 | G&D / Samsung | **Full** | AES + SCP | JavaCard | 3.00 | manual | flash Horqrux applet |
| EdgeLock SE050/051/052 | NXP | **Secure module** | AES SCP03, EAL6+ | fixed applets | 2.50 | manual | SE holds key share, Ed25519 in SE, ML-DSA phone-side |
| STSAFE-A110/A120 | ST | **Secure module** | AES + ECC, EAL5+ | fixed commands | 1.80 | manual | same SE-assisted model |
| OPTIGA Trust M/X | Infineon | **Secure module** | ECC/AES, EAL4+ | I2C/SPI SE | 1.50 | manual | same SE-assisted model |
| NTAG 424 DNA / TagTamper | NXP | **Lite** | AES-128 EV2 + CMAC, SDM | fixed firmware | 0.50 | GetVersion | 2-of-2 share + SDM tap-to-pay |
| MIFARE DESFire EV3 | NXP | **Lite** | AES-128 EV2, app files | fixed firmware | 1.20 | GetVersion | Lite with more memory/files |
| MIFARE Plus EV1 | NXP | **Lite** | AES-128 | fixed firmware | 0.80 | manual | cheaper Lite |
| NTAG 213/215/216 | NXP | **Lite** | password only | fixed firmware | 0.20 | GetVersion | tap factor + plain NDEF URL |
| ST25DV | ST | **Lite** | password, GPO | fixed firmware | 0.40 | manual | tap factor + dynamic URL |
| (no card) | — | **Phone only** | Secure Enclave | — | 0 | fallback | watch-only, Ed25519 |

## How auto-detection works

`detectStockChip(transceive)` probes in order:

1. `SELECT A0 00 00 03 08 48 52 43 58 01` (HRCX applet) → SW `9000` → `horqrux-full`
2. raw `GetVersion` (`0x60`) → SW `91AF` with NXP vendor byte `0x04`:
   - productType `0x01` → `desfire-ev3`
   - productType `0x00` → `ntag424dna` (NTAG family)
3. nothing answers → `unknown` (phone-only)

JavaCard SEs, SE050/STSAFE/OPTIGA and ST25DV don't answer a universal probe
over plain NFC, so they're picked manually via `hardwareService.selectChip()` —
the capability profile then drives signing mode exactly like an auto-detected chip.

## Tier → signing mode

| Tier | signingMode | What the card alone can do |
|------|-------------|---------------------------|
| Full | `on-card` | sign anything, incl. ML-DSA-44/87 + FN-DSA-512 |
| Secure module | `se-assisted` | Ed25519 in SE; ML-DSA phone-side gated by SE key share |
| Lite | `phone-side-threshold` | release encrypted share A only after EV2 auth; never sign |
| Phone only | `phone-only` | nothing (no card) |

## Key portability

The wallet key is VSS/Shamir-split in every tier (`BackupManager` on Full,
2-of-2 on Lite/SE-assisted). Export the encrypted backup on one chip and
restore on any other — same Solana address, no vendor lock-in.

See [HARDWARE_OPTIONS.md](HARDWARE_OPTIONS.md) for the tier-level view.
