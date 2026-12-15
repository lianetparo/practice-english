#!/bin/bash
set -eu
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
model="$HOME/.practice-english/ggml-small.en.bin"
digest=c6138d6d58ecc8322097e0f987c32f1be8bb0a18532a3f88f734d1bbf9c41e5d
valid(){
 [ -s "$1" ] && [ "$(shasum -a 256 "$1" | cut -d' ' -f1)" = "$digest" ]
}
mkdir -p "$(dirname "$model")"
if ! valid "$model"; then
 if valid "$HOME/Downloads/ggml-small.en.bin"; then
   cp "$HOME/Downloads/ggml-small.en.bin" "$model.part"
 elif ! valid "$model.part"; then
   echo "正在下载 Whisper Small.en (466 MiB)…"
   curl -fL --proto '=https' --proto-redir '=https' --retry 3 --connect-timeout 15 -C - -o "$model.part" https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-small.en.bin
 fi
 if ! valid "$model.part"; then
   mv "$model.part" "$model.invalid-$(date +%s)"
   echo "校验失败，未安装，请重新运行。"; exit 1
 fi
 if [ -f "$model" ]; then mv "$model" "$model.previous-$(date +%s)"; fi
 mv "$model.part" "$model"
fi
echo 'Small.en SHA-256 OK'
for pair in 'whisper-cli whisper.cpp' 'ffmpeg ffmpeg'; do
 read -r cmd formula <<< "$pair"
 if ! command -v "$cmd" >/dev/null; then
   if ! command -v brew >/dev/null; then echo 'Homebrew required: https://brew.sh'; exit 1; fi
   brew install "$formula"
 fi
 command -v "$cmd" >/dev/null
done
tmp="$(mktemp -d)"
trap 'rm -f "$tmp/test.wav" "$tmp/test.vtt"; rmdir "$tmp" 2>/dev/null || true' EXIT
ffmpeg -nostdin -v error -f lavfi -i anullsrc=r=16000:cl=mono -t 1 "$tmp/test.wav"
whisper-cli -m "$model" -l en -f "$tmp/test.wav" -ovtt -of "$tmp/test"
echo 'Whisper Small.en 加载成功。现在可以回到 Practice English 录音练习。'
