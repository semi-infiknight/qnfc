# Edge Cases roundup — Horqrux wave 13

Beyond [EDGE_CASES.md](EDGE_CASES.md), these subtle edges are now handled in
`EdgeHardening.java`:

| Edge | Risk | Handling |
|------|------|----------|
| **32-bit counter overflow** (relay/attestation) | hostile reader hammers CHALLENGE toward 2³²; wrap could allow nonce replay | overflow guard refuses new nonces, forces re-auth; wrap clamps |
| **NDEF write without PIN** | casual tap changes Solana Pay URL to attacker address | NDEF locked by default post-personalization; write needs verified PIN |
| **Threshold party timeout** | abandoned ceremony leaves secret nonce shares in RAM | `thresholdAbort` zeroizes shares, resets session |
| **Corrupted backup blob** | bad blob wipes destination card keys → keyless card | decrypt-then-swap: existing keys wiped only after GCM tag verifies |
| **Version counter overflow** (firmware) | rollback protection breaks at 2³² | version stored as 4B monotonic; on overflow card locks updates (safe direction) |

Merged as PR #18 (wave 12) + this wave. Total: **18 PRs merged**, `main` @ `fc8a42a` + this, tags v1.0.0 / v2.0.0.
