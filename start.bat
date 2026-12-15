@echo off
cd /d "%~dp0"
cargo build --release --locked || exit /b 1
node launch.mjs
