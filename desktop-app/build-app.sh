#!/bin/bash
set -euo pipefail

PROJECT_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DESKTOP_APP_DIR="$PROJECT_ROOT/dist/Unstruck.app"
CONTENTS_DIR="$DESKTOP_APP_DIR/Contents"
MACOS_DIR="$CONTENTS_DIR/MacOS"
RESOURCES_DIR="$CONTENTS_DIR/Resources"
APP_FILES_DIR="$RESOURCES_DIR/app"

rm -rf "$DESKTOP_APP_DIR"
mkdir -p "$MACOS_DIR" "$APP_FILES_DIR"
cp "$PROJECT_ROOT/app.js" "$PROJECT_ROOT/index.html" "$PROJECT_ROOT/styles.css" "$PROJECT_ROOT/looks.css" "$PROJECT_ROOT/motion.css" \
  "$PROJECT_ROOT/instrument-renderer.js" "$PROJECT_ROOT/theme.js" "$PROJECT_ROOT/manifest.webmanifest" \
  "$PROJECT_ROOT/server.mjs" "$PROJECT_ROOT/launch.mjs" "$PROJECT_ROOT/favicon.svg" \
  "$PROJECT_ROOT/LICENSE" \
  "$APP_FILES_DIR/"
mkdir -p "$APP_FILES_DIR/docs/images"
cp "$PROJECT_ROOT/docs/images/unstruck-icon.png" "$APP_FILES_DIR/docs/images/unstruck-icon.png"
cp -R "$PROJECT_ROOT/src" "$APP_FILES_DIR/src"
cp -R "$PROJECT_ROOT/vendor" "$APP_FILES_DIR/vendor"
mkdir -p "$APP_FILES_DIR/public/samples" "$APP_FILES_DIR/public/instruments"
cp -R "$PROJECT_ROOT/public/samples/." "$APP_FILES_DIR/public/samples/"
cp -R "$PROJECT_ROOT/public/instruments/." "$APP_FILES_DIR/public/instruments/"
cp "$PROJECT_ROOT/desktop-app/launch-unstruck.sh" "$RESOURCES_DIR/launch-unstruck.sh"
chmod +x "$RESOURCES_DIR/launch-unstruck.sh"

clang -fno-modules -framework Cocoa "$PROJECT_ROOT/desktop-app/main.m" -o "$MACOS_DIR/Unstruck"

cat > "$CONTENTS_DIR/Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleInfoDictionaryVersion</key><string>6.0</string>
  <key>CFBundleDevelopmentRegion</key><string>en</string>
  <key>CFBundleName</key><string>Unstruck</string>
  <key>CFBundleDisplayName</key><string>Unstruck</string>
  <key>CFBundleIdentifier</key><string>com.resonance.gesturesynth</string>
  <key>CFBundleExecutable</key><string>Unstruck</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleSignature</key><string>UNST</string>
  <key>CFBundleIconFile</key><string>Unstruck.icns</string>
  <key>CFBundleVersion</key><string>1.6.0</string>
  <key>CFBundleShortVersionString</key><string>1.6.0</string>
  <key>LSMinimumSystemVersion</key><string>12.0</string>
</dict>
</plist>
PLIST

cp "$PROJECT_ROOT/desktop-app/Unstruck.icns" "$RESOURCES_DIR/Unstruck.icns"
codesign --force --deep --sign - "$DESKTOP_APP_DIR"
