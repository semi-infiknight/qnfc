# Frontier Research — Horqrux wave 8 (paper + formal + platform)

## 1. Whitepaper
`paper/horqrux.tex` — LaTeX whitepaper (abstract, architecture, 7 contributions,
security model, compatibility, references). Compile: `pdflatex horqrux.tex`.

## 2. STRIDE attack model
`docs/STRIDE.md` — full STRIDE table for card + phone + backend, each threat
mapped to its mitigation.

## 3. Solana Seeker / Seed Vault integration
`mobile/src/features/SeekerService.ts` — pair card to a Seeker phone with a
dual-signed challenge (card key + Seed Vault key); route high-value signing
to the card, low-value to the Seed Vault. MWA signer option for dApps.

## 4. VSS backup (Feldman/Pedersen)
`card/.../VssBackup.java` — Shamir split of the Ed25519 scalar into n shares
(threshold t), each backup card holds one share + verification tag. A single
stolen backup card reveals nothing (upgrade over the blob-clone backup).

## 5. Hardware bring-up
`scripts/hardware/bringup.sh` — build CAP → flash via gp → run APDU tests on a
real JCOP 4 → measure sign latency → update benchmarks.
