#!/bin/bash
set -e
cd "$(dirname "$0")"
export PATH="$HOME/.cargo/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v brew >/dev/null; then echo 'Homebrew required: https://brew.sh'; exit 1; fi
for pair in 'node node' 'cargo rust' 'ffmpeg ffmpeg' 'yt-dlp yt-dlp' 'pdftotext poppler'; do
 read -r cmd formula <<< "$pair"
 command -v "$cmd" >/dev/null || brew install "$formula"
done
./Install-Small-en.command
exec ./Start.command
