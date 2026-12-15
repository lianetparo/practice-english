# Desktop release candidates

On the maintainer’s Mac, run bash Prepare-Release.command --check to validate the exact list of files. Run bash Prepare-Release.command to sign in with GitHub CLI, review the destination and type BUILD. This first-time script refuses to overwrite an existing repository. It creates a private practice-english repository, pushes only the manifest and starts Desktop release candidate. It does not change the visibility or publish a release. GitHub Actions for private repositories can consume billable minutes.

For subsequent builds, push reviewed changes to the repository and run Desktop release candidate from Actions. On success, review the draft in Releases. Windows x64 uses a per-user NSIS installer. WebView2 installation can require internet on the first run. Mac users select the Intel or Apple Silicon ZIP, extract and open Practice English.app. The model is included in every full client. Never distribute a local development build in its place.

Before public distribution, verify each installer on a clean machine, with microphone access, offline transcription, local and online import and opt-in translation. Verify developer signing, notarization and the redistribution terms of each actual binary, including accompanying notices and corresponding sources for applicable copyleft components. The workflow currently creates test drafts only.

# 首次构建

在 Mac 双击 Prepare-Release.command。先核对显示的账号和目标私有仓库，确认后输入 BUILD。三台 GitHub 托管构建机分别生成 Windows x64 安装程序、Mac Intel 和 Apple 芯片应用包。每个包都要完成资源、数据库、音频转码、模型加载等检查。所有任务成功后才会创建草稿并附上 SHA256SUMS.txt。不会自动公开仓库或发布草稿。私有仓库构建会消耗 Actions 额度。

首次建仓脚本不会覆盖同名仓库。重跑已有构建请使用 GitHub Actions 的 Re-run jobs。公开分发前需在干净系统实测、核对签名与公证，并补齐第三方组件的授权及对应源码材料。
