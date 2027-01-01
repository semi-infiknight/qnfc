# FAQ — Horqrux

## What is Horqrux?
An open-source NFC smart card that acts as a hardware wallet for Solana. Tap it against your phone to sign transactions. Keys live in the card's EAL6+ secure element and can't be extracted.

## How is it different from Tangem?
Tangem's card firmware is closed and frozen — it can't do post-quantum crypto. Horqrux's applet is open source and signs with Ed25519 **and** ML-DSA-44 / FN-DSA-512 on the card itself, so it's ready for Solana's post-quantum upgrade (Feb 2027) with no hardware swap.

## Does it work on iPhone?
Today: yes for tap-to-receive (NDEF Solana Pay + QR). Full signing on iOS needs Apple's ISO 7816 NFC entitlement, which we've documented in [IOS_STRATEGY.md](IOS_STRATEGY.md) — same path Tangem/Ledger/Yubico took.

## What happens at "Q-Day" (quantum computers break Ed25519)?
Solana's SIMD-0782 plan disables Ed25519 and enables recovery via pre-registered post-quantum keys. Horqrux registers your card's ML-DSA-44 key in the pq-key-registry at setup, so your wallet recovers automatically. See [SOLANA_STATE_COMPATIBILITY.md](SOLANA_STATE_COMPATIBILITY.md).

## What if I lose the card?
Buy a 2- or 3-pack. Clone the key to backup cards via the app (BackupService) — AES-256-GCM encrypted blob relayed by your phone, bound to both card UIDs. The phone never sees plaintext keys.

## Is the PIN secure?
PIN is stored as salted SHA-256 on the card; 5 wrong attempts lock signing. All sensitive APDUs run over an SCP02 secure channel. Optional biometric gate on the phone adds a 30-second session token before each signing tap.

## Can someone relay my NFC signal (relay attack)?
Horqrux defends with FWT distance bounding (per-APDU round-trip timing, >5ms = abort) plus a monotonic nonce challenge that rejects replayed sessions.

## Which Solana transaction formats are supported?
All of them: legacy (1,232B), v0/v1 (4,096B), v2 typed signers with ML-DSA-44 (SIMD-0759), 8KB/12KB, and Q-Day recovery (scheme 0xFE). The app detects the network state automatically.

## How do I build the card firmware?
```
export JC_HOME=/path/to/jcdk3.2
cd card && ./build.sh
gp -install card/build/cap/horqrux.cap
```
See [RELEASE.md](RELEASE.md).

## How do I integrate Horqrux into my own app?
`npm install @horqrux/sdk` — see [sdk/README.md](../sdk/README.md).

## Is it audited?
Not yet — audit is on the roadmap and we're seeking funding (see SECURITY.md for the disclosure policy and bounty scope). The entire codebase is MIT-licensed so anyone can audit it now.

## How much does a card cost to make?
~$5/unit at 10K volume (NXP JCOP 4 + inlay + lamination + personalization). Retail target: 3-pack at $49. See [manufacturing runbook](../scripts/manufacturing/RUNBOOK.md).

## Where do I report a vulnerability?
Privately via [SECURITY.md](../SECURITY.md) — not as a public issue. 72h acknowledgment, 90-day coordinated fix, safe harbor for good-faith research.
