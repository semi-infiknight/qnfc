# iOS Strategy — full Horqrux on iPhone

Tangem works fully on iOS because they hold Apple's NFC entitlement
(`com.apple.developer.nfc.readersession.iso7816.select-identifiers`),
which exposes raw ISO-DEP APDU transceive on iPhone.

## Path 1: NFC entitlement (preferred, matches Tangem)

1. Enroll in Apple Developer Program ($99/yr)
2. Request the ISO 7816 entitlement for the Horqrux app — Apple grants it for
   hardware-wallet / security-token use cases (Tangem, Ledger, Yubikey have it)
3. In Xcode, enable: `NFCReaderUsageDescription` + ISO 7816 AID list
   (`A0000003085 14E464301`) in entitlements
4. Use Core NFC `NFCTagReaderSession` → `Tag.iso7816` → `sendCommandAPDU`

## Path 2 (works today without entitlement): NDEF tap-to-receive

- iPhone reads the card's NDEF record (Solana Pay URL) via Core NFC tag reading
- Opens the payment flow in any wallet — no entitlement needed
- Already implemented in `IosNfcService.ts`

## Path 3: QR fallback

- The card's printed QR encodes the same Solana Pay URL
- iPhone scans QR → payment flow
- Always works, zero NFC needed

## Implementation plan

| Step | Effort | Status |
|------|--------|--------|
| NDEF reading (tap-to-receive) | 1 day | ✅ done (`IosNfcService.ts`) |
| QR fallback | 1 day | pending |
| Entitlement request + APDU signing | 2–4 weeks (Apple review) | pending |
| TestFlight beta | 1 week | pending |

The iOS APDU code path is identical to Android's `ApduClient` — only the
transport changes (Core NFC `sendCommandAPDU` vs `IsoDep.transceive`).
