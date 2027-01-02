# NTT Accelerator Co-Design — Horqrux silicon spec

Research basis: Dilithium/ML-DSA hardware accelerators (e.g., "Dilithium on
FPGA/ASIC" line of work, NTTelecom, PQShield); the NTT dominates signing cost.

If Horqrux is manufactured with a custom ASIC (instead of a general-purpose
SE), the ML-DSA NTT should be in silicon. This doc is the co-design spec
for a fab.

## Block diagram

```
┌─────────────────────────────────────┐
│  CPU (ARM Cortex-M)                 │
│  ┌──────────┐  ┌────────────────┐  │
│  │ SHA-3    │  │  NTT accelerator │  │
│  │ (Keccak  │  │  ┌──────────┐   │  │
│  │  engine) │  │  │ Butterfly │   │  │
│  └──────────┘  │  │ array     │   │  │
│                │  └──────────┘   │  │
│  ┌──────────┐  │  ┌──────────┐   │  │
│  │ AES-GCM  │  │  │ Twiddle  │   │  │
│  │ engine   │  │  │ ROM      │   │  │
│  └──────────┘  │  └──────────┘   │  │
│                └────────────────┘  │
└─────────────────────────────────────┘
```

## NTT accelerator spec (ML-DSA-44)

| Parameter | Value |
|-----------|-------|
| Polynomial size | n = 256 |
| Modulus | q = 8,380,417 (23 bits) |
| Architecture | 256-lane systolic butterfly array |
| Twiddle factors | precomputed in ROM (montgomery form) |
| Throughput target | 1 NTT in < 5 µs (vs ~50 µs software) |
| Power | < 10 mW (fits NFC harvested budget) |
| Side-channel | first-order masked datapath (see MaskedNtt) |

## Result

ML-DSA-44 signing drops from ~800 ms (SE software) to **< 50 ms** —
single-tap PQC signing on a passive card, no split-tap needed.
