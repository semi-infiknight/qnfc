# Hardware design — Horqrux NFC card inlay

KiCad 8 project in `hardware/kicad/`:

- `horqrux.kicad_pcb` — ISO 7810 ID-1 card (85.6 × 53.98 mm), 4-turn 13.56 MHz
  NFC loop antenna (72 × 42 mm, 0.5 mm tracks), matching network (C1/C2),
  NXP JCOP 4 / Infineon SLC38 footprint (QFN-32 5×5 mm), optional LED
- `horqrux.kicad_sch` — schematic: antenna loop → C1/C2 matching → SE
- `hardware/BOM.csv` — bill of materials for HeyPCB PCBA
- `hardware/CPL.csv` — pick-and-place (centroid) file
- `hardware/HEYPCB_ORDER.md` — step-by-step ordering + antenna tuning

## Antenna math
- 4-turn rectangular loop, outer 72 × 42 mm, 0.5 mm track/0.5 mm gap
- Inductance ≈ 3–5 µH (measured on VNA after fab)
- Resonate at 13.56 MHz: C_total = 1/(2πf)²L ≈ 27–45 pF → split into
  C1 (series) + C2 (parallel) and trim on VNA for |Z|=50Ω, Q 20–40
- Range at 106 kbit/s with FWI=0: ~4 cm; at 848 kbit/s: ~2 cm

## Layer stack (2-layer, 0.76 mm final after lamination)
```
0.05 mm  PVC top overlay
0.30 mm  F.Cu (antenna + components)
0.20 mm  FR-4 core
0.30 mm  B.Cu (ground plane under antenna — keep clear of loop!)
0.05 mm  PVC bottom overlay
```
Note: B.Cu under the antenna detunes it — keep the loop area clear on B.Cu
(see Edge.Cuts keepout in the PCB file).
