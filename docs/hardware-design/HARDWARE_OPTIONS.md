# Hardware options — one wallet, any NFC chip

Horqrux is not locked to one piece of silicon. The app detects what you tap
(`detectHardwareTier` in `@horqrux/sdk`, `sdk/src/hardware.ts`) and adapts
signing, backup and UI to the tier's capabilities. The same wallet, the same
Solana address, three hardware tiers:

| | **Horqrux Full** | **Horqrux Lite** | **Phone only** |
|---|---|---|---|
| Chip | JCOP 4 / SLC38 on custom PCB | NXP NTAG 424 DNA (normal NFC chip) | Secure Enclave / StrongBox |
| Unit cost | ~$3.50 | ~$0.50 | $0 |
| JavaCard applet | ✅ | ❌ fixed firmware | ❌ |
| ML-DSA / FN-DSA on-card | ✅ | ❌ (phone-side) | ❌ |
| Ed25519 on-card | ✅ | ❌ (phone-side) | ❌ |
| Threshold keys | ✅ on-card (ThresholdSigner) | ✅ 2-of-2 split card+phone | ❌ |
| Secure channel | SCP02 + hybrid ML-KEM-768 | AES-128 EV2 + CMAC | OS keystore |
| SDM tap-to-pay URL | ✅ | ✅ | ❌ |
| Signed firmware updates | ✅ (ML-DSA-87, anti-rollback) | ❌ | ❌ |
| Certification path | EAL6+ / EMVCo | NXP certified | OS TEE |
| Signing mode | `on-card` | `phone-side-threshold` | `phone-only` |
| 3-pack retail | $49 | $29 | free (in-app) |

## How detection works

On every tap the app probes, in order:

1. `SELECT` the Horqrux applet AID `A0 00 00 03 08 48 52 43 58 01` ("HRCX") → `full`
2. NTAG 424 `GetVersion` (`0x60`, SW `91AF`) → `lite`
3. Neither → `phone-only`

The capability matrix for each tier is exported as `HARDWARE_PROFILES`, so
wallets like Phantom can branch on `signingMode` without forking logic.

## When to use which

- **Full** — high-value holdings, Q-Day recovery via `pq-key-registry`,
  on-card PQC for every signature, duress PIN, group signatures.
- **Lite** — everyday spending money, tap-to-pay via Solana Pay SDM URL,
  still 2-of-2: a stolen phone alone can't sign (no share A on card), a
  stolen card alone can't sign (no share B on phone).
- **Phone only** — watch-only / view mode without a card, or before the card
  arrives in the mail.

## Key portability between tiers

The wallet key is Shamir/VSS-split (`BackupManager` + `VssBackup` on Full,
`Ntag424Service` 2-of-2 on Lite). Exporting the encrypted backup from one
tier and restoring on another keeps the **same Solana address** — you are
never locked into the first chip you bought.

## Secure module tier (SE050/SE051, STSAFE, OPTIGA)

A middle tier on a certified secure module (EAL5+/EAL6+, fixed applets, no
JavaCard programmability): Ed25519 runs in the SE, ML-DSA runs phone-side
gated by an SE-held key share (`se-assisted`). This is the upgrade path
between Lite and Full for users who want certification without the custom
PCB.

## Every stock chip

See [STOCK_CHIPS.md](STOCK_CHIPS.md) — the full market matrix (JCOP 4, SLE 78,
SmartCafe, SE050, STSAFE-A110, OPTIGA Trust M, NTAG 424 DNA, DESFire EV3,
MIFARE Plus, NTAG 21x, ST25DV), the auto-detection rules, and how to switch
chips without changing wallets.

## Files

- `sdk/src/hardware.ts` — tiers, capability matrix, detection (canonical, published)
- `mobile/src/services/HardwareService.ts` — RN-bound detection via NfcService
- `mobile/src/ntag/Ntag424Service.ts` — Lite-tier card operations
- `docs/hardware-design/NTAG_LITE.md` — Lite deep-dive
- `hardware/kicad/` — Full-tier PCB (KiCad 8)
