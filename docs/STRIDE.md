# STRIDE Attack Model — Horqrux card

STRIDE applied to the card + phone + backend system.

## Spoofing (identity)
| Threat | Mitigation |
|--------|-----------|
| Fake card | Factory attestation (Ed25519 signed) + PQ anonymous credentials (unlinkable proof of genuineness) |
| Fake phone app | App store signing + SDK pinning of card attestation pubkey |
| Replayed APDU session | Monotonic nonce counter + challenge-response (RelayGuard) |

## Tampering
| Threat | Mitigation |
|--------|-----------|
| Modified tx between phone and card | SCP-PQ channel (AES-256-GCM, ML-KEM hybrid KEX) — tamper-evident |
| Firmware tampering | ML-DSA-87-signed CAP + anti-rollback version counter |
| NDEF tampering | NDEF writes require PIN + signed over secure channel |

## Repudiation
| Threat | Mitigation |
|--------|-----------|
| "I didn't sign that" | Signature is proof; threshold mode adds 2-of-2 witness; attestation logs (backend) |

## Information disclosure
| Threat | Mitigation |
|--------|-----------|
| Key extraction | EAL6+ SE, keys non-exportable, masked NTT vs side channels |
| NFC eavesdropping | PQ hybrid channel encrypts all APDUs |
| Card UID linking | Anonymous credentials — unlinkable proofs per tap |
| Balance leakage | Stealth addresses + private balance proofs (Pedersen + range ZK) |
| Covert channel via NDEF | NDEF stego is a feature (deniable), documented |

## Denial of service
| Threat | Mitigation |
|--------|-----------|
| PIN lockout DoS | 5-try lockout is the defense; duress PIN for coercion |
| Relay flooding | Distance bounding rejects relays cryptographically |
| Firmware brick | Atomic update — old firmware runs until new one verifies |

## Elevation of privilege
| Threat | Mitigation |
|--------|-----------|
| Applet privilege escalation | JavaCard firewall + applet isolation; only one applet |
| Duress PIN misuse | Decoy wallet is independent; real keys untouched |
| Backup blob swap | Blob bound to both card UIDs + passphrase; wrong target fails decrypt |
