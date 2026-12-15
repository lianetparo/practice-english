#!/bin/bash
set -eu
cd "$(dirname "$0")"
export PATH="$HOME/.cargo/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v node >/dev/null && [ -s "$HOME/.nvm/nvm.sh" ]; then
 set +u
 . "$HOME/.nvm/nvm.sh"
 set -u
fi
if command -v cargo >/dev/null; then cargo build --release --locked; fi
if [ ! -x target/release/practice-english ] || ! command -v node >/dev/null; then
 echo "Install Rust and Node.js to use media tools. Opening preview."
 open web/index.html
 exit
fi
exec node launch.mjs
