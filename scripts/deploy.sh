#!/bin/bash
# Deploy the qNFC applet to a JavaCard via GlobalPlatformPro (gp).
# Usage: ./deploy.sh [path-to-cap-file]

set -euo pipefail

CAP_FILE="${1:-card/build/cap/com_qnfc_applet.cap}"
APPLET_AID="A0:00:00:03:08:51:4E:46:43:01"
PACKAGE_AID="A0:00:00:03:08:51:4E:46:43"

if [ ! -f "$CAP_FILE" ]; then
    echo "Error: CAP file not found: $CAP_FILE"
    echo "Build first: cd card && ./build.sh"
    exit 1
fi

echo "=== Installing qNFC applet ==="
gp -install "$CAP_FILE"

echo "=== Installing applet instance ==="
gp -install -instantiate \
    -package "$PACKAGE_AID" \
    -applet "$APPLET_AID" \
    -create

echo "=== Done ==="
echo "Verify with: gp -list"
