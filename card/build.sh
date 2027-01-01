#!/bin/bash
# Build the Horqrux JavaCard applet into a CAP file.
# Requires: Java Card Development Kit (JCDK) 3.1+ or 3.2+
# Set JC_HOME to your JCDK installation path.

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SRC_DIR="$SCRIPT_DIR/src"
BUILD_DIR="$SCRIPT_DIR/build"
PACKAGE="com.horqrux.applet"
PACKAGE_AID="A0:00:00:03:08:48:52:43:58"
APPLET_AID="A0:00:00:03:08:48:52:43:58:01"
APPLET_CLASS="HorqruxApplet"
MAJOR_VERSION=1
MINOR_VERSION=0

if [ -z "${JC_HOME:-}" ]; then
    echo "Error: JC_HOME not set. Point it to your JCDK installation."
    echo "  export JC_HOME=/path/to/jcdk3.2.2  (or jcdk3.1.x)"
    exit 1
fi

JAVAC="$JC_HOME/bin/javac"
CONVERTER="$JC_HOME/bin/converter"
CAPGEN="$JC_HOME/bin/capgen"  # JCDK 3.2+; use 'converter' for older

rm -rf "$BUILD_DIR"
mkdir -p "$BUILD_DIR/classes" "$BUILD_DIR/cap"

echo "=== Compiling Java sources ==="
find "$SRC_DIR" -name '*.java' > "$BUILD_DIR/sources.txt"
"$JAVAC" \
    -source 8 -target 8 \
    -g \
    -classpath "$JC_HOME/lib/api_classic.jar" \
    -d "$BUILD_DIR/classes" \
    @"$BUILD_DIR/sources.txt"

echo "=== Generating CAP file ==="
if [ -x "$CAPGEN" ]; then
    "$CAPGEN" \
        -classdir "$BUILD_DIR/classes" \
        -exportpath "$JC_HOME/lib/api_classic.jar" \
        -applet "$APPLET_AID" "$PACKAGE.$APPLET_CLASS" \
        -out CAP \
        -target 3.0.5 \
        -package "$PACKAGE" "$PACKAGE_AID" "$MAJOR_VERSION" "$MINOR_VERSION" \
        "$BUILD_DIR/cap"
else
    "$CONVERTER" \
        -classdir "$BUILD_DIR/classes" \
        -exportpath "$JC_HOME/lib/api_classic.jar" \
        -applet "$APPLET_AID" "$PACKAGE.$APPLET_CLASS" \
        -out CAP \
        -target 3.0.5 \
        -package "$PACKAGE" "$PACKAGE_AID" "$MAJOR_VERSION" "$MINOR_VERSION" \
        "$BUILD_DIR/cap"
fi

echo "=== Build complete ==="
ls -la "$BUILD_DIR/cap/"
echo "CAP file: $BUILD_DIR/cap/$(echo $PACKAGE | tr '.' '_').cap"
