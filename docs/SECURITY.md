# Horqrux Security Model

## Threat Model

| Threat | Mitigation |
|--------|-----------|
| Private key extraction from card | Keys generated and stored in EAL5+/EAL6+ secure element; never exported |
| NFC eavesdropping | SCP02 secure messaging (AES-128 MAC + optional encryption) for sensitive APDUs |
| Replay attacks | Session IDs + challenge-response in secure channel establishment |
| Brute-force PIN | 5 tries max, then card blocks; PIN stored as salted SHA-256 |
| Malicious host (phone) | Card only signs what it receives; tx details must be confirmed by user on phone UI |
| Side-channel attacks | Constant-time ML-DSA in secure element; Ed25519 via hardware crypto engine |
| Firmware tampering | Card attestation cert chain (device-unique, signed at factory) |
| Quantum computer forging Ed25519 | Hybrid ML-DSA-44 signature provides post-quantum security (SIMD-0759) |

## Key Lifecycle

```
┌─────────────┐     ┌──────────────┐     ┌─────────────┐     ┌─────────────┐
│  Factory    │────→│  On-card gen  │────→│  Signing    │────→│  Wipe       │
│  (attest)   │     │  (EEPROM)     │     │  (RAM only) │     │  (reset)    │
└─────────────┘     └──────────────┘     └─────────────┘     └─────────────┘
     │                    │                    │                  │
  Attestation         Private keys          Message + sigs      Zeroize all
  cert burned         never leave SE         in transient RAM    key material
```

## PIN Security

- Default PIN: `0000` (must be changed on first use)
- Stored as `SHA-256(salt || PIN)` — salt is 16 random bytes, regenerated on PIN change
- 5 failed attempts → card blocks all signing operations
- Unblock requires successful PIN entry or factory reset
- PIN transmitted over SCP02 secure channel (encrypted + MAC'd)

## Secure Messaging (SCP02)

```
Phone                                    Card
  │─── EXTERNAL AUTHENTICATE (challenge) ──→│
  │←── card challenge + cryptogram ────────│
  │─── MUTUAL AUTH (verify cryptogram) ───→│
  │←── session keys derived ───────────────│
  │                                         │
  │─── [MAC] VERIFY_PIN(encrypted) ───────→│
  │←── [MAC] 9000 ─────────────────────────│
  │─── [MAC+ENC] SIGN_TX_* ───────────────→│
  │←── [MAC] signatures ───────────────────│
```

## Post-Quantum Security

ML-DSA-44 (FIPS 204) provides NIST Category 2 security (roughly 128-bit classical, quantum-resistant). Combined with Ed25519:

- **Today**: Ed25519 signature secures the transaction on Solana mainnet
- **Q-Day**: ML-DSA-44 signature takes over via SIMD-0759 v2 transactions
- **Defense in depth**: An attacker would need to break BOTH Ed25519 (via quantum computer) AND ML-DSA-44 (lattice problem) to forge a transaction
