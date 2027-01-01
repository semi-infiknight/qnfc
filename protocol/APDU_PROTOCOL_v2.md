# Horqrux APDU Protocol Specification v2.0 (Research Edition)

Extends v1.0 with research commands for threshold signing, anti-relay,
split-tap PQC, dynamic NDEF, and FN-DSA.

## Transport

Same as v1.0: ISO-DEP (ISO/IEC 14443-4), T=1. ATS advertises FWI=0 (FWT≈302µs)
for relay defense. Max APDU data: 240 bytes.

## New Commands (v2)

| INS  | Name                | P1   | P2        | Data In                          | Data Out                          |
|------|---------------------|------|-----------|----------------------------------|-----------------------------------|
| 0x80 | THRESHOLD_SETUP     | 0x00 | 0x00      | phone_pub_share(32B)             | card_pub(32B) + combined_P(32B)  |
| 0x81 | THRESHOLD_BEGIN     | 0x00 | 0x00      | message bytes                    | R_card(32B)                       |
| 0x82 | THRESHOLD_FINAL     | 0x00 | 0x00      | R_phone(32B) + S_phone(32B)      | R(32B) + S(32B) = Ed25519 sig     |
| 0x90 | GET_CHALLENGE       | 0x00 | 0x00      | —                                | counter(4B) + nonce(16B)          |
| 0xA0 | SET_NDEF            | 0x00 | 0x00      | Solana Pay URL (UTF-8, ≤504B)    | status(1B)                        |
| 0xB0 | SPLITTAP_STAGE1     | 0x00 | 0x00      | rnd(32B) + message               | status(1B)                        |
| 0xB1 | SPLITTAP_STAGE2     | 0x00 | 0x00      | —                                | status(1B): 0=ok, 1=retry, 0xFE   |
| 0xB2 | SPLITTAP_STAGE3     | 0x00 | 0x00      | —                                | ML-DSA-44 sig(2420B)              |
| 0xC0 | FALCON_SIGN         | 0x00 | 0x00      | message bytes                    | FN-DSA-512 sig(666B)              |
| 0xC1 | GET_FALCON_PK       | 0x00 | chunk_idx | —                                | pubkey chunk(≤240B)               |

## Threshold Signing Protocol (INS 0x80-0x82)

```
Round 0 (setup, once):
  Phone → Card: THRESHOLD_SETUP(phone_pub_share = s_phone * B)
  Card  → Phone: card_pub_share(32B) || combined_P(32B)
                where combined_P = s_card*B + s_phone*B = s*B

Round 1 (per signature):
  Phone → Card: THRESHOLD_BEGIN(message)
  Card  → Phone: R_card = r_card * B
  Phone computes: R_phone = r_phone * B (own nonce)
                R = R_card + R_phone (card does point addition)
                k = H(R || P || m) mod l
                S_phone = r_phone + k * s_phone mod l

Round 2:
  Phone → Card: THRESHOLD_FINAL(R_phone || S_phone)
  Card  computes: S = r_card + k*s_card + S_phone mod l
  Card  → Phone: R(32B) || S(32B)  = valid Ed25519 signature (64B)
```

## Anti-Relay Protocol (INS 0x90)

```
Phone → Card: GET_CHALLENGE
Card  → Phone: [counter(4B, BE) || random_nonce(16B)]
Phone measures RTT of every APDU; if any RTT > 5000µs → abort (relay suspected)
Phone includes the challenge in the next signing command (replay protection)
```

## Split-Tap ML-DSA Protocol (INS 0xB0-0xB2)

```
Tap 1: Phone → Card: SPLITTAP_STAGE1(rnd(32B) || message)
       Card:  sample y, w = A·y, tr = H(0x00||rnd||M), persist → status=0x00

Tap 2: Phone → Card: SPLITTAP_STAGE2
       Card:  c = H(tr || w₁), z = y + c·s, check ||z|| bounds
              → status=0x00 (accepted) or 0x01 (rejected, retry from tap 1)

Tap 3: Phone → Card: SPLITTAP_STAGE3
       Card:  encode σ = (c || z) → 2420-byte ML-DSA-44 signature
```

## Dynamic NDEF (INS 0xA0)

```
Phone → Card: SET_NDEF("solana:<address>?amount=0.1&label=Horqrux")
Card:  writes NDEF Type 4 Tag record → status=0x00
Result: any NFC phone tapping the card reads the Solana Pay URL
```

## Error Codes (v2 additions)

| SW    | Meaning |
|-------|---------|
| 6985  | Threshold session not active / relay suspected |
| 6F01  | Split-tap stage out of order |
| 6F02  | Split-tap rejection sampling exhausted (>10 retries) |
