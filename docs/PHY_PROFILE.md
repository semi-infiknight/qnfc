# PQ NFC PHY Profile — Horqrux Type-PQ tag specification

Research basis: NFC Forum 2026 Technology Roadmap (relay-attack protection,
PQC hooks in tag specs, higher data rates 848 kbit/s); ISO/IEC 14443-4 Amd 3
(relay attack protection mechanisms, 2026); ISO/IEC 22369 (distance bounding).

This document specifies a "Type-PQ" NFC tag profile that Horqrux cards
implement at the PHY/link layer, ahead of the NFC Forum standardizing it.

## Link-layer parameters

| Parameter | Value | Note |
|-----------|-------|------|
| RF carrier | 13.56 MHz | ISO 14443-4 |
| Modulation | ASK 100% (Type A) | reader→card |
| Card→reader | Load modulation, 106 kbit/s (upgrade to 848) | NFC Forum 2026 roadmap |
| ATS FWI | 0 (FWT ≈ 302 µs) | tight — distance bounding |
| ATS FSCI | 8 (4,096B frames) | room for 2,420B ML-DSA sigs in one frame |
| Historical bytes | Horqrux app version + PQ capability bitmap | bit0=ML-DSA-44, bit1=FN-DSA-512, bit2=ML-KEM-768, bit3=distance-bounding |

## Capability bitmap (in ATS historical bytes)

```
byte 0: 'H' 'R' 'X'          — magic
byte 3: app version major
byte 4: app version minor
byte 5: PQ bitmap             — which schemes the card signs
byte 6: DB capability         — 1 = Brands-Chaum distance bounding supported
byte 7: max sig scheme        — 1=ML-DSA-44, 2=FN-DSA-512
```

## Frame-level protections

1. **Tight FWT (FWI=0)** — relay must respond within ~302µs per frame
2. **Distance bounding handshake** (see DistanceBounding.java) — cryptographic
   bound, not just timeout
3. **PQ secure channel** (see PqSecureChannel.java) — ML-KEM-768 hybrid KEX
   per session, AES-256-GCM frames
4. **Large frames (FSCI=8)** — 2,420B ML-DSA sigs fit in one R-APDU,
   no chaining → fewer taps, less relay surface

## Reader discovery

The card's NDEF advertises `horqrux:` URI scheme + capability URL, so any
phone can discover PQ capability before starting the APDU session.
