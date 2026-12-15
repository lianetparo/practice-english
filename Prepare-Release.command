#!/bin/bash
# Upload the release sources to a NEW private repository and start a draft build.
set -euo pipefail
cd "$(dirname "$0")"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/project"
while IFS= read -r file; do
  case "$file" in /*|*..*|*/target/*|*/runtime/*|*.bin|*.sqlite*|*.env*|*.mp3|*.wav|*.webm) echo "Unexpected file: $file"; exit 1;; esac
  test -f "$file" && test ! -L "$file" || { echo "Missing file: $file"; exit 1; }
  mkdir -p "$tmp/project/$(dirname "$file")"
  cp "$file" "$tmp/project/$file"
done < packaging/source-files.txt
cd "$tmp/project"
git init -q -b main
git add -- .
if [ "${1:-}" = "--check" ]; then
  git diff --cached --stat | tail -1
  echo "本地上传清单检查通过，未联网。"
  exit 0
fi
command -v gh >/dev/null || { echo '需要 GitHub CLI (gh)。'; exit 1; }
if ! gh auth status -h github.com >/dev/null 2>&1; then
  gh auth login -h github.com --web --git-protocol https --scopes workflow
fi
owner=$(gh api user --jq .login)
repo="$owner/practice-english"
echo "将新建私有仓库 $repo 并上传源码，使用 GitHub Actions 构建三个版本。"
echo "只创建 Release 草稿。私有仓库运行 Actions 将消耗账户额度。"
read -r -p '确认后输入 BUILD 继续：' answer
[ "$answer" = BUILD ] || exit 0
git -c user.name="$owner" -c user.email="$owner@users.noreply.github.com" commit -qm 'Build Practice English desktop release candidate'
if gh repo view "$repo" >/dev/null 2>&1; then
  echo "仓库已存在，脚本不会覆盖它。已有工作流可在 https://github.com/$repo/actions 手动运行。"
  exit 1
fi
gh repo create "$repo" --private
test "$(gh api "repos/$repo" --jq .private)" = true
git -c credential.helper= -c 'credential.helper=!gh auth git-credential' push "https://github.com/$repo.git" main
echo "https://github.com/$repo/actions"
for attempt in {1..15}; do
  if gh api "repos/$repo/actions/workflows/desktop.yml" >/dev/null 2>&1; then
    gh workflow run desktop.yml --ref main -R "$repo"
    echo "三平台构建已提交。全部通过后打开 https://github.com/$repo/releases 查看草稿。"
    exit 0
  fi
  sleep 3
done
echo '请在 GitHub Actions 中打开 Desktop release candidate，选择 Run workflow。'
exit 1
