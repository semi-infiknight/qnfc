# Contributing to Horqrux

Thanks for helping build the post-quantum NFC card for Solana.

## Code of conduct

Be respectful, constructive, and security-minded. See [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).

## How to contribute

1. **Fork** the repo and create a branch: `vibe/<your-feature>`
2. **Pick an area**:
   - `card/` — JavaCard applet (Java, JCDK 3.2+)
   - `mobile/` — React Native app (TypeScript)
   - `sdk/` — `@horqrux/sdk` package (TypeScript)
   - `backend/` — provisioning service (TypeScript/Express)
   - `docs/` — documentation
3. **Test**: run the test suite for your package (`npx jest`), typecheck (`npx tsc --noEmit`), build the card (`card/build.sh`)
4. **Open a PR** with a clear description. CI runs card build + all tests.

## Security contributions

Read [SECURITY.md](SECURITY.md) first. **Never open a public issue for a vulnerability** — report privately per the disclosure policy.

## Good first issues

- Labels `good-first-issue` on GitHub
- Docs improvements, test coverage, iOS NDEF polish, benchmark reports

## Commit style

Conventional commits: `feat:`, `fix:`, `docs:`, `test:`, `refactor:`
