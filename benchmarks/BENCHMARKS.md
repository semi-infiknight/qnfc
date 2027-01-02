# Horqrux benchmark suite — signing latency, energy, size

Targets measured on NXP JCOP 4 (EAL6+) at 13.56 MHz NFC. Run on hardware with
`card/apdu-tests/` + this table updated from real measurements.

## Signing latency (single tap, powered by NFC field)

| Operation | Target | Notes |
|-----------|--------|-------|
| Ed25519 sign | < 100 ms | HW EC engine |
| ML-DSA-44 sign (single tap) | ~800 ms | SE PQC accelerator |
| ML-DSA-44 sign (split-tap ×3) | ~2.4 s total | EnergyScheduler adapts |
| FN-DSA-512 sign | ~500 ms | compact PQC |
| WOTS+ sign (1 key) | ~300 ms | hash-based, 2,048B sig |
| ML-KEM-768 encaps | ~200 ms | PQ channel setup |
| AES-256-GCM frame (240B) | < 5 ms | per APDU |

## Signature / key sizes

| Scheme | Sig | Pubkey | Fits 1,232B tx? | Fits 4,096B v2? |
|--------|-----|--------|-----------------|-----------------|
| Ed25519 | 64 B | 32 B | ✅ | ✅ |
| FN-DSA-512 | 666 B | 897 B | ✅ (pair = 1,563B > 1,232 ✗) | ✅ |
| ML-DSA-44 | 2,420 B | 1,312 B | ✗ | ✅ (typed = 3,734B with pk inline) |
| WOTS+ | 2,048 B | 2,048 B | ✗ | ✅ |
| Group sig (lattice) | ~3,584 B | group key 1,312 B | ✗ | ✅ |

## Energy per tap (split-tap scheduling)

| Stage | Cost | Cumulative |
|-------|------|------------|
| ML-DSA stage 1 (NTT mat-vec) | 60% | 60% |
| ML-DSA stage 2 (challenge+z) | 30% | 90% |
| ML-DSA stage 3 (encode) | 10% | 100% |
| Full single-tap (if energy allows) | 100% | 1 tap |

## Relay detection

| Defense | Detection threshold | Relay RTT | Result |
|---------|--------------------|-----------|--------|
| FWT (FWI=0) | 302 µs | ≥ 10 ms | rejected |
| Brands-Chaum DB | d ≤ 10 cm | adds ≥ 2·d/c per bit | rejected cryptographically |

## NFC tap count by scheme

| Scheme | Taps (typical) | Taps (weak coupling) |
|--------|---------------|---------------------|
| Ed25519 | 1 | 1 |
| FN-DSA-512 | 1 | 2 |
| ML-DSA-44 | 1 (strong) / 3 (split) | 3–5 |
