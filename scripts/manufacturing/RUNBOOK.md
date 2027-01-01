# Horqrux Manufacturing Runbook

Step-by-step guide to produce physical Horqrux cards at a certified card manufacturer.

## Phase 1: Prepare (you)

1. **Build the CAP file**
   ```bash
   export JC_HOME=/path/to/jcdk3.2.2
   cd card && ./build.sh
   # → card/build/cap/com_horqrux_applet.cap
   ```

2. **Prepare provisioning data**
   - Run the backend: `cd backend && npm start`
   - For each card UID, call `POST /provision` → get attestation pubkey + SCP02 key
   - Generate a CSV: `card_uid, attestation_private_key, scp02_key`

3. **Choose a manufacturer**
   - NXP certified partners, IDEMIA, G+D (Giesecke+Devrient), CardContact
   - MOQ: 1,000–10,000 units for personalization services
   - Lead time: 6–10 weeks

## Phase 2: Personalization (manufacturer)

1. **Load the applet**
   ```bash
   gp -load card/build/cap/com_horqrux_applet.cap -key <kek>
   gp -install card/build/cap/com_horqrux_applet.cap
   gp -install -instantiate -package A0:00:00:03:08:48:52:43:58 \
     -applet A0:00:00:03:08:48:52:43:58:01 -create
   ```

2. **Burn per-card keys** (via SCP02 secure channel or factory personalization mode)
   - Attestation Ed25519 private key (from backend provisioning CSV)
   - SCP02 pre-shared AES-128 card key
   - Card UID (8 random bytes, stored + reported to backend)

3. **Lock the card** — set lifecycle to CARD_LOCKED (no more applet changes)

## Phase 3: Inlay + Lamination (manufacturer)

1. Antenna: 4-turn etched/printed loop, 13.56 MHz, tuned to 50Ω (see docs/HARDWARE.md)
2. Chip bonding: wire-bond or flip-chip the SE into the antenna inlay
3. Laminate: PVC/PET layers, 0.76mm final thickness, ISO 7810 ID-1 size
4. Print: card art on one side, Horqrux branding + UID QR on the other

## Phase 4: Certification (lab)

| Test | Lab | Cost | Duration |
|------|-----|------|----------|
| NFC Forum Type 4 Tag | authorized lab | $10–30K | 4–8 weeks |
| ISO/IEC 14443-4 conformance | authorized lab | included | — |
| EMVCo (if payment use case) | EMV lab | $50–150K | 12–16 weeks |
| Common Criteria EAL6+ (SE only, reuse chip cert) | cert body | chip cert reused | — |

## Phase 5: QA + Ship

1. Run `python3 card/apdu-tests/test_protocol.py` on a sample of each batch via ACR122
2. Verify attestation: `POST /verify` against backend for sampled cards
3. Package: card in anti-static sleeve + quick-start card
4. Ship with app download link (Play Store / GitHub release)

## Unit economics (at 10K units)

| Item | Cost/unit |
|------|-----------|
| Secure element (JCOP 4) | $3.50 |
| Inlay + antenna | $0.40 |
| Lamination + print | $0.60 |
| Personalization | $0.30 |
| Packaging | $0.20 |
| **Total** | **~$5.00** |
| Retail price target | $29–49 |
