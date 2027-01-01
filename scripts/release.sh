#!/bin/bash
# Horqrux Release Script — builds and tags a release.
#
# Prerequisites:
#   - JCDK 3.2+ (export JC_HOME=/path/to/jcdk)
#   - GlobalPlatformPro (gp) for card deployment
#   - Node 20+, EAS CLI (npm i -g eas-cli) for mobile builds
#   - gh CLI authenticated
#
# Usage: ./scripts/release.sh <version>   e.g. ./scripts/release.sh 1.0.0

set -euo pipefail

VERSION="${1:?Usage: release.sh <version>}"
TAG="v${VERSION}"
REPO="semi-infiknight/horqrux"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(dirname "$SCRIPT_DIR")"

echo "=== Horqrux Release ${TAG} ==="

# 1. Build the JavaCard applet → CAP file
echo "--- Building card applet ---"
if [ -n "${JC_HOME:-}" ]; then
    cd "$ROOT/card" && ./build.sh
    CAP_FILE=$(ls build/cap/*.cap 2>/dev/null | head -1)
    echo "CAP file: $CAP_FILE"
else
    echo "WARNING: JC_HOME not set — skipping card build."
    echo "Set JC_HOME=/path/to/jcdk3.2 and re-run to build the CAP."
    CAP_FILE=""
fi

# 2. TypeScript check on mobile
echo "--- Type-checking mobile app ---"
cd "$ROOT/mobile"
if [ -d node_modules ]; then
    npx tsc --noEmit && echo "TypeScript OK"
else
    echo "node_modules missing — run 'npm install' first, skipping tsc"
fi

# 3. Git tag
echo "--- Tagging ${TAG} ---"
cd "$ROOT"
git tag -a "$TAG" -m "Horqrux release ${VERSION}

- JavaCard applet: Ed25519 + ML-DSA-44 + FN-DSA-512 hybrid PQC signing
- Threshold 2-of-2 card+phone threshold signing
- Anti-relay FWT distance bounding
- Split-tap ML-DSA for passive NFC energy budget
- SIMD-0782 pq-key-registry Q-Day recovery client
- Dynamic NDEF Solana Pay tap-to-receive
- SIMD-0759 v2 hybrid typed transactions
- SCP02 secure messaging, biometric gate, card attestation"
git push origin "$TAG"

# 4. Build mobile artifacts with EAS (optional — needs eas-cli + login)
echo "--- Mobile build (EAS) ---"
if command -v eas &>/dev/null; then
    cd "$ROOT/mobile"
    echo "Building Android APK (preview)..."
    eas build --platform android --profile preview --non-interactive || echo "EAS build skipped (login required)"
else
    echo "eas-cli not installed — skipping mobile build"
    echo "Install: npm i -g eas-cli && eas login"
fi

# 5. Create GitHub release with artifacts
echo "--- Creating GitHub release ---"
RELEASE_NOTES=$(cat <<EOF
## Horqrux ${VERSION}

Solana-first post-quantum NFC smart card. Tap to sign.

### Highlights
- Hybrid Ed25519 + ML-DSA-44 (FIPS 204) + FN-DSA-512 signing on-card
- Threshold 2-of-2 signing: neither phone nor card alone can sign
- Anti-relay: FWT distance bounding + monotonic nonce guard
- Split-tap ML-DSA: PQC signing across 3 NFC taps for passive cards
- SIMD-0782 pq-key-registry: Q-Day recovery, no firmware update needed
- Dynamic NDEF Solana Pay: tap any phone to pay, no app required
- SIMD-0759 v2 hybrid typed transactions
- SCP02 secure channel, biometric gate, hardware attestation

### Artifacts
- \`horqrux-applet.cap\` — JavaCard applet (deploy with \`gp -install\`)
- \`horqrux-mobile.apk\` — Android companion app (devnet)

### Quick start
\`\`\`bash
# Card
gp -install card/build/cap/horqrux.cap

# Phone
cd mobile && npm install && npx expo start
\`\`\`
EOF
)

if [ -n "$CAP_FILE" ]; then
    gh release create "$TAG" --repo "$REPO" --title "Horqrux ${VERSION}" --notes "$RELEASE_NOTES" "$ROOT/$CAP_FILE"
else
    gh release create "$TAG" --repo "$REPO" --title "Horqrux ${VERSION}" --notes "$RELEASE_NOTES"
fi

echo ""
echo "=== Release ${TAG} complete ==="
echo "GitHub: https://github.com/${REPO}/releases/tag/${TAG}"
