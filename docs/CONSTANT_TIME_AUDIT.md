# Constant-Time Audit Checklist — Horqrux card

Side-channel resistance review for the applet. Every item must be ✅ before
a security audit. Research basis: CRYPTO 2025 Dilithium power-trace analysis;
CHES masking work; JavaCard side-channel literature.

## Secret-dependent operations

- [ ] No secret-dependent branches (if/else on key bytes)
- [ ] No secret-dependent memory indices (array lookups keyed by secret bits)
- [ ] NTT butterflies use public twiddles only — masked shares (`MaskedNtt`)
- [ ] Polynomial arithmetic mod q uses constant-time mod reduction
- [ ] Rejection sampling loop count is data-independent (bounded, padded)
- [ ] Ed25519 scalar mult uses the SE's constant-time EC engine
- [ ] ML-DSA signing uses SE PQC engine (HW constant-time) or masked SW

## PIN / auth
- [ ] PIN comparison is constant-time (`PinManager`, `DuressPin`)
- [ ] PIN hash computation has no early exit
- [ ] Retry counter decrement is branchless

## Randomness
- [ ] All nonces from `RandomData.ALG_SECURE_RANDOM` (SE TRNG, FIPS 140-3)
- [ ] No `Math.random()` on secret paths (MaskedNtt uses secure random in prod)
- [ ] ML-DSA hedged mode uses fresh 32B randomness per signature (FIPS 204 §5.3)

## Memory
- [ ] Secrets zeroized after use (Util.arrayFillNonAtomic)
- [ ] Transient buffers CLEAR_ON_DESELECT / CLEAR_ON_RESET
- [ ] No secret material in APDU response buffers
- [ ] EEPROM writes of keys are atomic (JCSystem transaction)

## Protocol
- [ ] All responses same length regardless of secret state (no oracle)
- [ ] Error codes don't leak which check failed (generic SW)
- [ ] Fuzz harness (`card/fuzz/fuzz_apdu.py`) passes 100K iters with 0 leaks
