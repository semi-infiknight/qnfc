# Horqrux Open-Source Hardware Reference

This document specifies the reference hardware design for building a Horqrux card.
The design targets a standard ISO/IEC 14443-4 NFC Type 4 Tag form factor
(85.60 × 53.98 mm, credit card size) with a JavaCard-compatible secure element.

## Bill of Materials

| Component | Part | Spec | Est. Cost |
|-----------|------|------|-----------|
| Secure Element | NXP JCOP 4 (J3R180) or Infineon SLC38 | JavaCard 3.1+, EAL6+, 16KB+ EEPROM, 4KB+ RAM | $3-5 |
| NFC Antenna | Etched PCB antenna, 13.56 MHz, ISO 14443-4 | 4-turn loop, ~70×40mm | included in PCB |
| Substrate | FR-4 or PET, 0.76mm thick (credit card) | ISO 7810 ID-1 | $0.20 |
| Optional LED | 0603 SMD, for tap confirmation blink | 1.6×0.8mm | $0.05 |

## Antenna Design

```
  ┌─────────────────────────────┐
  │ ┌───┐                       │
  │ │   │  ┌─────────────┐     │
  │ │SE │  │  Antenna    │     │
  │ │chip│  │  4-turn     │     │
  │ │   │  │  loop       │     │
  │ └───┘  │  ~70×40mm   │     │
  │        └─────────────┘     │
  │  ┌─────────────────────┐   │
  │  │  Tuning: C1, C2     │   │
  │  │  (match to 13.56MHz)│   │
  │  └─────────────────────┘   │
  └─────────────────────────────┘
```

- Target impedance: 50Ω at 13.56 MHz
- Q factor: 20-40 (balance between range and bandwidth)
- Matching network: 2 variable capacitors (C1 series, C2 parallel)

## Secure Element Pinout (JCOP 4 / SLC38)

| Pin | Function | Connects to |
|-----|----------|-------------|
| C1 | VCC | Antenna (via matching) |
| C2 | RFU | — |
| C3 | GND | Antenna (via matching) |
| C5 | I/O (ISO 7816) | Antenna coupling (NFC field → power + data) |
| C7 | I/O (ISO 7816) | Antenna coupling |

In NFC mode, the SE harvests power from the RF field and communicates
via ISO/IEC 14443-4 (ISO-DEP). No external power needed.

## Memory Budget

| Resource | Required | JCOP 4 / SLC38 |
|----------|----------|----------------|
| EEPROM (persistent) | 8 KB | 180 KB |
| RAM (transient) | 4 KB | 8 KB |
| Flash (applet code) | 32 KB | 512 KB |

## Manufacturing Notes

1. **Lamination**: Cold-laminate the inlay (chip + antenna) between PVC layers
2. **Personalization**: Load the Horqrux applet via GlobalPlatform (gp) before lamination
3. **Provisioning**: Burn factory attestation key + card key during personalization
4. **Testing**: Verify with `card/apdu-tests/test_protocol.py` via an ACR122 reader

## Compliance

- ISO/IEC 14443-4 (ISO-DEP, Type 4 Tag)
- ISO/IEC 7816-4 (APDU)
- NFC Forum Type 4 Tag
- Common Criteria EAL6+ (secure element)
- FIPS 204 (ML-DSA), FIPS 203 (ML-KEM future)
