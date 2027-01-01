# Security Policy — Horqrux

## Responsible Disclosure

Horqrux is an open-source hardware wallet. Security research is welcome.

**Please do NOT open a public GitHub issue for vulnerabilities.**

Report privately to: **security@horqrux.dev** (or via GitHub Security Advisories on this repo).

### Scope
- JavaCard applet (`card/`) — key extraction, signing bypass, APDU protocol flaws
- Mobile app (`mobile/`) — NFC session hijack, relay, signature malleability
- SDK (`sdk/`) — APDU injection, response parsing bugs
- Backend (`backend/`) — attestation forgery, provisioning flaws

### Out of scope
- Physical attacks on the secure element requiring chip decapping (EAL6+ rated)
- Social engineering
- Denial of service against the provisioning backend

### Response timeline
- Acknowledgment: within 72 hours
- Triage + severity: within 7 days
- Fix + coordinated disclosure: within 90 days

### Safe harbor
We will not pursue legal action against researchers who follow this policy
in good faith.

## Supported versions

| Version | Supported |
|---------|-----------|
| v1.x    | ✅ |
| < v1.0  | ❌ |
