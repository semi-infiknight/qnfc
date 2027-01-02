#!/bin/bash
# Hardware bring-up: flash a Horqrux card and run the full test suite on metal.
#
# Prerequisites:
#   - JCDK 3.2+ (JC_HOME) to build the CAP
#   - GlobalPlatformPro (gp) in PATH
#   - ACR122U reader (or any PC/SC reader) + pcscd running
#   - Blank NXP JCOP 4 / Infineon SLC38 card
#
# Usage: ./scripts/hardware/bringup.sh

set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"

echo "=== 1. Build CAP ==="
cd "$ROOT/card"
if [ -n "${JC_HOME:-}" ]; then ./build.sh; else echo "JC_HOME unset — skipping build"; fi
CAP=$(ls build/cap/*.cap 2>/dev/null | head -1 || true)
[ -z "$CAP" ] && { echo "No CAP found — build first"; exit 1; }

echo "=== 2. Flash card ==="
gp -delete A0:00:00:03:08:48:52:43:58 2>/dev/null || true
gp -install "$CAP"
gp -install -instantiate -package A0:00:00:03:08:48:52:43:58 \
  -applet A0:00:00:03:08:48:52:43:58:01 -create

echo "=== 3. Run APDU tests on hardware ==="
cd "$ROOT/card/apdu-tests"
python3 test_protocol.py

echo "=== 4. Benchmarks (update benchmarks/BENCHMARKS.md with measured values) ==="
python3 - <<'PY'
import time, struct
from smartcard.System import readers
r = readers()[0].createConnection(); r.connect()
# time a sign operation
t0 = time.time()
r.transmit([0x80, 0x40, 0x00, 0x00, 0x08, 0,0,0,64, 1,0,0x80,0, 0x02])
print(f"SIGN_BEGIN round-trip: {(time.time()-t0)*1000:.1f} ms")
PY

echo "=== Bring-up complete ==="
