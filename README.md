<img width="1375" height="703" alt="image" src="https://github.com/user-attachments/assets/b0c3a5df-912b-4a86-a709-8ad17dc9fe13" />

# Practice English

[English](README.en.md) · v0.1.0 · [MIT](LICENSE)

**把你喜欢的英文视频，变成可以逐句跟读的教材。**

隔了很多年，我又捡起了英语。

**为什么只做了电脑版，没做手机版？**

我经常拿起手机，明明是想练几句英语，结果一条通知弹出来，顺手点进去，等再回到练习页面，刚才那句读到哪儿都忘了。

跟读的时候，一句话往往要来回听、反复读。好不容易跟上原音的节奏，低头回个消息就断了。所以我干脆把手机放到一边，坐到电脑前，专心练完这一段。

看英文视频时，有些句子看着字幕都懂，关掉字幕却听不出来。想跟着读几遍，还得来回拖进度条。

基于我自己的需求，我做了 Practice English，想把这件事变简单。选中一句，先听原音，再点「开始录音」跟着读。读完点「听录音」，就能马上听到自己刚才读的那一遍。哪个词听不清，就放慢速度，再听几次。

## 可以怎么练

- **盲听**　先藏起字幕，试试自己能听懂多少，再揭晓原文。
- **精听**　选中没听清的那一句，调慢语速，单句循环。想看中文时再点「显示中文」。
- **跟读**　对照原音和自己的录音。Whisper 会把录音转成文字，标出没匹配上的词，方便回听。标色不能判定发音对错。
- **连读**　逐句练完，连续播放整段，看看能不能跟上原来的语速。

你可以粘贴一段英文，导入本地音视频和字幕，或使用支持的平台链接。无需注册，学习进度、生词和录音保存在本机。在线导入和翻译会访问外部服务。

**第一次试用**　下载源码 ZIP 并解压，双击 [Practice-English.html](Practice-English.html) 即可试用内置的咖啡店对话。单文件预览支持文本和字幕练习。导入音视频、自动转写和在线翻译请使用本机练习版或桌面版。

## 先试一句

用 Chrome 打开 Practice-English.html。点“听原音”试听系统朗读，点一个词听发音或收藏，点“开始录音”跟读，录制中点“听录音”即可停止并回放本次录音，点“停止录音”则只保存。没有系统英语语音时请先安装。浏览器可能要求授予麦克风权限。预览使用浏览器的 IndexedDB，换浏览器或移动文件可能看不到记录。

- 支持粘贴英文、选择 TXT、VTT、SRT。长句按语义停顿和词数拆分，长字幕的子时间轴按字符数估算。
- 设置中可恢复最近十个学习快照，每十分钟内首次保存时记录，录音只保留最新版本。快照不替代外部备份。
- 文字练习显示示意波形。载入不超过 14 MB 的音频后尝试显示实际波形，超出时使用示意图。

## Mac 本机练习版

已有 Rust、Node.js、sqlite3、FFmpeg 时，双击 Start.command。它在本机编译 Rust 核心（首次编译需联网获取依赖），并通过随机端口在 127.0.0.1 打开浏览器。关闭终端或按 Ctrl+C 停止服务。文件存放在 ~/.practice-english/，独立于预览和桌面版。只在本机使用，勿分享启动链接。

如已装 Homebrew，可运行 setup-mac.command。它会联网安装缺少的命令行工具并下载约 466 MiB 的英文专用 Whisper Small.en 到 ~/.practice-english/ggml-small.en.bin，校验通过后启动。该脚本尚未在联网环境验证。也可设置 PE_MODEL 指向模型绝对路径。

- 媒体使用 ffmpeg，网络链接使用 yt-dlp，英语字幕优先，缺失时用 whisper-cli。导入无字幕音视频或录音匹配需要模型。导入的网址随课程保存在本地，显示在倍速旁，可编辑或移除。可同时选择一份媒体与对应的 VTT/SRT。单个本地文件上限 150 MB，建议从短片开始。
- 评分按识别文本与目标词序匹配，橙色表示未匹配，不能判断具体音素是否正确。静音检测依赖浏览器解码。
- PDF 需要 pdftotext，仅支持文字层。DOCX 需要 unzip。旧版 DOC 仅 macOS 使用 textutil。
- 点击“显示中文”时，优先使用已保存的译文。没有译文时，先将当前句子发送至微软 Edge 翻译（自动获取临时令牌，无需填写密钥）。若失败则尝试 MyMemory，最后尝试 Google 翻译。服务可能限流或变更，敏感文本请勿提交。译文默认隐藏，点击“显示中文”展开，再点“隐藏中文”收起。展开后可以编辑，换句自动隐藏。网址导入会访问素材平台，不自动读取或导入浏览器 Cookie。仅处理有权使用且符合平台条款的材料。

## macOS 桌面开发版

运行 bash package-mac.sh 可使用已缓存的 Cargo 依赖离线打包到 dist。先在联网环境执行 cargo fetch --manifest-path src-tauri/Cargo.toml。开发包仅用本机临时签名，未经 Apple 公证。首次使用英文识别时运行 bash Install-Small-en.command。它优先检查已下载的 ggml-small.en.bin，校验 SHA-256，再安装缺少的 whisper-cli 和 ffmpeg。识别成功后无需联网。没有模型也可以练习文字、系统朗读或导入已带时间轴的字幕。

## 开发与验证

Rust stable、Node.js 22+、SQLite 3 命令行工具。Windows 需将工具加入 PATH，运行 start.bat。Linux 运行 cargo build --release --locked 和 node launch.mjs。桌面数据位于 Tauri 应用数据目录。外部程序需单独安装。

    cargo test --locked
    npm install
    npm run build
    node build-preview.mjs
    npm test
    npm run desktop

桌面构建需 Tauri 2 平台开发环境。真实浏览器回归另执行 npx playwright install chromium 和 npm run ui。tests/integration.cjs 使用模拟 DOM、真实 Rust 子进程和临时 SQLite，不访问个人数据。暂未验证真实设备录音、网络接口、安装包与跨平台兼容性。

MIT 仅覆盖本仓库原创代码。外部工具、模型、素材及打包依赖按各自许可使用，正式分发前需核对实际构建产物。

[Windows / macOS 安装包构建说明](packaging/RELEASE.md)
