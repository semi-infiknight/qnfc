# Supply chain, secure boot & tamper evidence

How a Horqrux card proves it's genuine — the chain from factory HSM to your hand.

## Provisioning ceremony (factory)

1. Card UID + measured boot hash (`SecureBoot.measureBoot`: SHA-256 of
   fwHash ‖ config ‖ uid) are read over NFC in the provisioning cage.
2. A factory **HSM** (offline, air-gapped ceremony machine) signs the
   attestation `(uid, bootHash, fwHash, timestamp)` with the factory key;
   only the public key ships in the app/backend. Private key never leaves
   the HSM.
3. Backend registers `(uid → attestation pubkey)` in the provisioning DB
   (`POST /provision`) and serves `POST /genuine` checks.

## Secure boot on card

- `SecureBoot.measureBoot()` runs at applet select: every boot recomputes
  bootHash and bumps a persistent monotonic counter.
- Anti-rollback: `FirmwareUpdater` (ML-DSA-87 signed images) must present a
  counter strictly greater than stored; `checkRollback()` refuses downgrades.
- Tamper evidence: `JCSystem.requestPowerLossDetection()` is armed around
  persistent writes; a mid-write power loss sets the persistent `tampered`
  flag → card refuses to sign, and `/genuine` reports `tampered: true`.

## Genuine check (user side)

App flow: tap card → read uid + attestation + bootHash + tamper flag →
`POST /genuine` → backend checks (a) uid is in the provisioned registry,
(b) attestation verifies under the factory key, (c) fwHash matches the pinned
current release, (d) tamper flag clear. SDK-side verification of the
attestation signature is real ECDSA P-256 (`sdk/src/genuine.ts`,
known-answer + forgery tests).

## Tamper-evident packaging

Each card ships in a sealed pouch with:
- a holographic seal over the pouch opening (physical tamper evidence),
- an NFC-readable attestation label on the pouch: tapping the *sealed pouch*
  runs the genuine check before first use — if the seal was opened and the
  card tampered, the check fails,
- the card's SDM URL only activates after first genuine-check pass.

## Files

- `card/src/com/horqrux/applet/SecureBoot.java` — measured boot, rollback counter, tamper flag
- `backend/src/index.ts` — `/provision`, `/attestation/:uid`, `/verify`, `/genuine`
- `sdk/src/genuine.ts` — real attestation sign/verify (P-256)
- `scripts/manufacturing/RUNBOOK.md` — physical production flow
