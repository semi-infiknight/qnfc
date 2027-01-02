# Frontier Research — Horqrux wave 9 (hardening + interop)

## 1. APDU fuzz harness
`card/fuzz/fuzz_apdu.py` — mutates every INS with flipped/truncated/extended
payloads against jCardSim or a physical card; fails on any crash, malformed
response, or key-like leakage. Run in CI nightly.

## 2. Extended Tamarin model
`docs/models/horqrux_full.spthy` — adds lemmas for the PQ hybrid channel
(ML-KEM secrecy, forward secrecy per tap), distance bounding (no-relay), and
firmware anti-rollback.

## 3. Edgenet interop test
`tests/interop/edgenet.test.ts` — submits a real v2 ML-DSA-44 typed transaction
(scheme 0x01) to Solana edgenet signed by the card. Proves the full path:
card → phone → v2 tx → SIMD-0759 cluster.

## 4. Migration guide
`docs/guides/MIGRATION.md` — Tangem/Shield → Horqrux move: setup, backup,
PQ registration, batched transfer, automatic Q-Day recovery.

## Cumulative: 13 PRs, 9 waves
card (32 Java classes) · program · mobile · sdk · cli · backend · paper ·
8 frontier docs · STRIDE · Tamarin ×2 · benchmarks · PHY · manufacturing ·
release · legal · web
