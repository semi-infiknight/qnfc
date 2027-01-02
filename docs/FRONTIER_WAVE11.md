# Frontier Research — Horqrux wave 11

## 1. Forward-secure key evolution on card
**Basis**: Bellare-Miner forward-secure signatures (EUROCRYPT 1999).
`ForwardSecureKeys.java` — the card evolves its key per epoch via a one-way
hash chain (`sk_{i+1} = H(sk_i)`, old key erased). A card stolen at epoch *i*
can only sign from *i* onward; all past signatures stay safe. Applies to both
the Ed25519 scalar and the ML-DSA seed. Chain root commitment published at
setup lets anyone verify any epoch's pubkey.

## 2. Watchtower
`WatchtowerService.ts` — backend polls the card's address; any transaction
without a matching pending-signature record triggers an alert (and can
freeze threshold signing). The card has no network — the watchtower is its
eyes.

## 3. NTT accelerator co-design
`docs/hardware-design/NTT_ACCELERATOR.md` — spec for a custom ASIC: 256-lane
systolic NTT butterfly array, <5µs per NTT, <10mW — drops ML-DSA-44 signing
from ~800ms to **<50ms**, enabling single-tap PQC on a passive card.

---

## Final cumulative state (15 PRs, 11 waves)

The repo now covers the full stack: card firmware (33 Java classes), on-chain
program, mobile app, SDK, CLI, backend, whitepaper, 11 frontier docs, 2
Tamarin models, STRIDE, fuzz harness, benchmarks, PHY/accelerator specs,
manufacturing, legal, web. Everything is merged to `main` on
`github.com/semi-infiknight/horqrux`.

What remains is no longer code: physical bring-up (`scripts/hardware/bringup.sh`),
funded audit, EAL6+/EMVCo certs, Apple entitlement. Those are in the roadmap.
