# Normal NFC chip vs secure element — Horqrux Lite (NTAG 424 DNA)

Can Horqrux run on a "normal" NFC chip? **Yes for a Lite variant, no for full PQC on-card.**

## Chip comparison

| | NTAG 424 DNA ("normal") | JCOP 4 / SLC38 (SE) |
|---|---|---|
| Price | ~$0.50 | ~$3.50 |
| Programmable applet | ❌ fixed firmware | ✅ JavaCard |
| ML-DSA on-card | ❌ | ✅ |
| Ed25519 on-card | ❌ | ✅ |
| AES-128 secure channel | ✅ EV2 + CMAC | ✅ SCP02/SCP-PQ |
| ECC originality sig | ✅ (NXP keys) | ✅ EAL6+ |
| SDM tap-to-URL | ✅ | ✅ (our NDEF) |
| Key extraction resistance | ⚠️ AES key in chip, not EAL6+ | ✅ EAL6+ |
| Firmware updates | ❌ | ✅ ML-DSA-signed |
| Certification | NXP certified | EAL6+ |

## Horqrux Lite architecture (NTAG 424 DNA)

```
Phone (holds share B in Secure Enclave, runs ML-DSA-44)
   │  EV2 AES auth + encrypted ReadData
   ▼
NTAG 424 DNA (holds AES key + encrypted share A, SDM Solana Pay URL)
   │  tap
   ▼
Any phone (reads encrypted SUN URL → payment flow)
```

- **2-of-2 threshold**: wallet key = shareA + shareB. Card alone: nothing. Phone alone: nothing.
- **PQC lives on the phone**: ML-DSA-44 signing happens phone-side (gated by card auth). This is the same tradeoff Tangem makes — but Horqrux Lite adds threshold + SDM + open source.
- **Cost**: ~$2/unit vs ~$5 → 3-pack could retail at $29.

## When to use which

| Use case | Chip |
|----------|------|
| High-value holdings, Q-Day recovery, on-card PQC | JCOP 4 (full Horqrux) |
| Everyday spending, tap-to-pay, low cost | NTAG 424 DNA (Horqrux Lite) |

Implementation: `mobile/src/ntag/Ntag424Service.ts` (EV2 auth, ReadData share, SDM config, threshold sign).

See [HARDWARE_OPTIONS.md](HARDWARE_OPTIONS.md) for the full tier matrix (Full / Lite / Phone-only) and how the app picks a tier on every tap.
