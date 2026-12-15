#!/bin/bash
# Package a local development build, without downloading the separate Tauri CLI.
set -eu
cd "$(dirname "$0")"
export PATH="$HOME/.cargo/bin:$PATH"
cargo build -j 4 --offline --locked --manifest-path src-tauri/Cargo.toml --features custom-protocol
out="$PWD/dist"
mkdir -p "$out"
stage="$(mktemp -d "$out/stage.XXXXXX")"
app="$stage/Practice English.app"
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources"
exe="$app/Contents/MacOS/practice-english-desktop"
cp src-tauri/target/debug/practice-english-desktop "$exe"
strip -S "$exe"
cp src-tauri/icons/icon.icns "$app/Contents/Resources/"
cp src-tauri/Info.plist "$app/Contents/Info.plist"
field(){ plutil -insert "$1" -string "$2" "$app/Contents/Info.plist"; }
field CFBundleExecutable practice-english-desktop
field CFBundleName 'Practice English'
field CFBundleDisplayName 'Practice English'
field CFBundlePackageType APPL
field CFBundleIconFile icon.icns
field CFBundleIdentifier app.practiceenglish.study
field CFBundleShortVersionString 0.1.0
field CFBundleVersion 1
field LSMinimumSystemVersion 13.0
plutil -insert NSHighResolutionCapable -bool YES "$app/Contents/Info.plist"
plutil -lint "$app/Contents/Info.plist"
codesign --force --sign - --timestamp=none "$app"
codesign --verify --deep --strict --verbose=2 "$app"
"$exe" --self-test
if [ -e "$out/Practice English.app" ]; then
  mv "$out/Practice English.app" "$out/previous-$(date +%s).app"
fi
mv "$app" "$out/"
rmdir "$stage"
ditto -c -k --keepParent "$out/Practice English.app" "$out/Practice-English-Mac-$(uname -m).zip"
