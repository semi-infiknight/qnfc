# Form Factors — Horqrux

Tangem ships card + ring. Horqrux supports the same form factors plus a sticker.

## 1. Card (ISO 7810 ID-1) — primary
- 85.60 × 53.98 × 0.76 mm, PVC laminated
- NXP JCOP 4 / Infineon SLC38 inlay
- Full-size printed antenna
- **Use**: wallet in your pocket, tap-to-pay

## 2. Ring — wearable
- Titanium or ceramic band with embedded SE inlay (3×5mm module)
- Same applet, same keys (clone via backup flow)
- NFC antenna integrated into ring band
- **Use**: always-on signing, hard to lose
- Est. cost: +$8/unit vs card

## 3. Sticker / mini tag
- 25 × 25 mm NFC sticker with SE
- Stick on phone case, laptop, keychain
- **Use**: tap-to-sign without carrying a separate card
- Est. cost: ~$3/unit

## Inlay spec (all form factors)
- Chip: JCOP 4 (J3R180) or SLC38, JavaCard 3.1+, EAL6+
- Antenna: tuned 13.56 MHz loop, Q 20–40
- Communication: ISO/IEC 14443-4 Type 4 Tag + ISO-DEP APDU
- Memory: 16KB+ EEPROM, 4KB+ transient RAM (fits split-tap ML-DSA state)

## Packaging (3-pack)
```
┌─────────────────────────┐
│  Horqrux  ◇◇◇             │
│  3 × post-quantum cards │
│  Tap to sign. Tap to    │
│  back up.               │
│  [QR: app download]     │
│  $49                    │
└─────────────────────────┘
```
