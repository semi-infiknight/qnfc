# Edge Cases — Horqrux wave 12

Real-world failure modes and how the card/app handle them.

| Edge case | Failure mode | Handling |
|-----------|-------------|----------|
| **Power loss mid-split-tap** | NFC field drops during ML-DSA stage 2; half-written state | `AtomicJournal` write-ahead journal: roll back on boot, zero scratch — signing state never corrupts, no partial key material leaks |
| **Two readers tap at once** | Relay time-shares the RF channel, mixes APDU streams | `SessionGuard`: session bound to first reader's challenge nonce; foreign APDUs → SW 6985 |
| **PIN locked out (5 wrong)** | No way back except destructive reset | `PukManager`: 8-digit PUK (printed at setup) unblocks + sets new PIN; PUK itself 3-try locked |
| **Blockhash expires mid-sign** | Split-tap ML-DSA takes seconds; blockhash ~90s | `EdgeCaseService.signWithFreshBlockhash`: detects expiry, rebuilds, re-signs once |
| **Long APDU response (>frame)** | 2,420B ML-DSA sig exceeds reader buffer | `EdgeCaseService.readLongResponse`: GET RESPONSE (0x61xx) chaining until 9000 |
| **EEPROM/RAM exhaustion** | Key gen or NDEF write OOMs mid-transaction | `MemoryGuard.atomic`: pre-check free memory, abortTransaction rolls back — clean SW 6F10/6F11, no partial state |
| **NFC field drop mid-APDU** | User pulls card away | T=0/T=1 retransmission at ISO level + journal at app level; UI shows "tap to resume from stage N" |

All implemented in code: `AtomicJournal`, `SessionGuard`, `PukManager`,
`MemoryGuard` (card) + `EdgeCaseService` (phone).
