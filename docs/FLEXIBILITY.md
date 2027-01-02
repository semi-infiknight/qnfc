# Flexibility — every axis of the wallet is swappable

Horqrux is built so no single choice locks you in. `resolveFlex()` in
`@horqrux/sdk` (`sdk/src/flex.ts`) resolves one consistent config across four
axes; the mobile `FlexService` auto-detects and lets the user override any of
them.

| Axis | Options | How it's chosen |
|------|---------|-----------------|
| **Transport** | NFC, BLE, animated QR (air-gap), USB/CCID | auto (`availableTransports`) or manual |
| **Chip** | every stock NFC chip — see [hardware-design/STOCK_CHIPS.md](hardware-design/STOCK_CHIPS.md) | auto (`detectStockChip`) or manual (`selectChip`) |
| **Chain** | Solana (more via `registerChainAdapter`) | default `solana`, extensible registry |
| **Scheme** | Ed25519 `0x00`, ML-DSA-44 `0x01`, FN-DSA-512 `0x02`, hybrid, Q-Day recovery `0xFE` | auto from detected network state, or manual |

## Network-state → scheme (Solana)

| Solana state | Scheme | Why |
|--------------|--------|-----|
| legacy / v1 | Ed25519 `0x00` | pre-PQC network |
| PQC v2 (SIMD-0759) | hybrid `0x00`+`0x01` | typed signers live |
| 8KB / 12KB (SIMD-0742) | hybrid | bigger txs, PQC era |
| Q-Day recovery (SIMD-0782) | `0xFE` via pq-key-registry | Ed25519 disabled network-wide |

The card itself carries the same logic (`SolanaStateService` on the phone,
verifier in `program/src/lib.rs`), so card and app never disagree on format.

## Cross-axis rules

- **Chip tier caps scheme**: only `full` tier signs PQC on-card; `secure-module`
  does Ed25519 in the SE + ML-DSA phone-side (`se-assisted`); `lite` is always
  `phone-side-threshold`; `phone-only` is Ed25519-only.
- **Any chip, same wallet**: VSS/Shamir backup export → restore on another chip
  keeps the same address.
- **Any transport, same session**: QR air-gap mode carries the same APDUs,
  chunked and ML-DSA-signed where applicable.

## Files

- `sdk/src/flex.ts` — `Transport`, `SchemeId`, `CHAIN_ADAPTERS`, `resolveFlex()`, `availableTransports()`
- `sdk/src/hardware.ts` — `STOCK_CHIPS`, `detectStockChip()`
- `mobile/src/services/FlexService.ts` — auto-detect + override per session
- `mobile/src/services/HardwareService.ts` — chip tier detection/selection
