# Ordering from HeyPCB

HeyPCB (www.heypcb.com) does PCB fab + PCBA (SMT assembly). You upload
Gerbers + BOM + pick-and-place (CPL). Steps:

## 1. Export Gerbers from KiCad
```
Open hardware/kicad/horqrux.kicad_pcb in KiCad 8 → File → Fabrication Outputs → Gerbers
Layers: F.Cu, B.Cu, F.Mask, B.Mask, F.SilkS, B.SilkS, Edge.Cuts
→ Plot → Drill file (Excellon) → Generate → zip the gerbers/ folder
```
(Pre-generated zips land in `hardware/gerbers/` when produced.)

## 2. Upload to HeyPCB
- **PCB fab**: upload Gerber zip. Specs: 85.6 × 53.98 mm, 0.76 mm (or 1.6 mm for dev),
  2 layers, 1 oz copper, ENIG finish, green soldermask (or white for the card look)
- **PCBA**: upload `hardware/BOM.csv` + `hardware/CPL.csv`, select "turnkey"
  (HeyPCB sources parts) or "kitted" (you supply the SE — recommended for
  JCOP 4, since it's a secure element you provision yourself)

## 3. Inlay → card lamination
The fabbed PCB *is* the inlay. Send inlays + PVC card layers to a card
laminator (or HeyPCB can refer one): cold-laminate inlay between 2 PVC sheets
→ 0.76 mm ISO 7810 card.

## 4. Personalize
Flash the applet (`gp -install`) + burn per-card keys via the backend BEFORE
lamination (easier reader access), then lock the card.

## 5. Antenna tuning (critical)
After first fab, measure the loop with a VNA at 13.56 MHz and adjust C1/C2:
- Target: |Z| = 50Ω, Q ≈ 20–40
- Iterate BOM values, re-spin only the matching caps (cheap)

## Cost estimate (HeyPCB, 1,000 pcs)
- PCB fab (2-layer, ENIG): ~$0.15/pc
- PCBA (SMT, kitted SE): ~$0.40/pc assembly
- SE (JCOP 4, kitted by you): ~$3.50/pc
- Lamination + print: ~$0.80/pc
- **Total ≈ $4.85/pc → retail 3-pack $49**
