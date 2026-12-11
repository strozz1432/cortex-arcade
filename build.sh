#!/bin/bash
# Builds Cortex Arcade and installs it as the ONE copy, in /Applications. Run after editing any source file.
set -e
cd "$(dirname "$0")"
NAME="Cortex Arcade.app"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
APP="$TMP/$NAME"
rm -rf "$NAME"   # no second copy in the project folder
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"
swiftc -O -swift-version 5 main.swift -o "$APP/Contents/MacOS/CortexArcade" -framework Cocoa -framework WebKit
cp -R mars "$APP/Contents/Resources/"
cp -R vendor "$APP/Contents/Resources/"
cp index.html mars.js sandbox.js maths.js study.js study.css AppIcon.icns "$APP/Contents/Resources/"
cat > "$APP/Contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleName</key><string>Cortex Arcade</string>
<key>CFBundleDisplayName</key><string>Cortex Arcade</string>
<key>CFBundleIdentifier</key><string>local.cortexarcade</string>
<key>CFBundleExecutable</key><string>CortexArcade</string>
<key>CFBundleIconFile</key><string>AppIcon</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleShortVersionString</key><string>1.0</string>
<key>CFBundleVersion</key><string>1</string>
<key>LSMinimumSystemVersion</key><string>12.0</string>
<key>NSHighResolutionCapable</key><true/>
</dict></plist>
PLIST
codesign --force -s - "$APP" >/dev/null 2>&1 || true
rm -rf "/Applications/$NAME"; ditto "$APP" "/Applications/$NAME"
echo "Installed /Applications/$NAME"
