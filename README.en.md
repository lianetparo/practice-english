# Practice English

[中文](README.md) · [v0.1.0-rc.1-1 · Pre-release](https://github.com/lianetparo/practice-english/releases/tag/v0.1.0-rc.1-1)

Practice listening and shadowing with your own material.

## Download and install

Choose one installer. All three include Whisper Small.en, FFmpeg and yt-dlp. No separate model download or development tools are required.

| Computer | Download | Installation |
| --- | --- | --- |
| Windows x64 | [Windows installer](https://github.com/lianetparo/practice-english/releases/download/v0.1.0-rc.1-1/Practice-English-Windows-x64-Setup.exe) | Run the EXE and follow the prompts. WebView2 setup may need an internet connection. |
| Mac with Apple silicon (M series) | [Apple silicon ZIP](https://github.com/lianetparo/practice-english/releases/download/v0.1.0-rc.1-1/Practice-English-Mac-AppleSilicon.zip) | Unzip, drag Practice English.app to Applications and open it. |
| Mac with Intel processor | [Intel ZIP](https://github.com/lianetparo/practice-english/releases/download/v0.1.0-rc.1-1/Practice-English-Mac-Intel.zip) | Unzip, drag Practice English.app to Applications and open it. |

On Mac, choose Apple menu → About This Mac to check your chip. The [release assets](https://github.com/lianetparo/practice-english/releases/tag/v0.1.0-rc.1-1) include SHA256SUMS.txt for verification. You can skip the source archives.

> This pre-release lacks developer certificate signing and Apple notarization. Your system may warn that the developer cannot be verified. Download from this repository and check the source.

## Try your first sentence

1. Open **At the Coffee Shop** and choose **Shadow**.
2. Select a sentence and click **Listen**. The sample uses your system voice. Try 0.8× speed for slower playback.
3. Click **Record**, allow microphone access and read the sentence aloud. Click **Replay** to stop and hear your take, or **Stop** to save it without playback.
4. Click **Show Chinese** for the translation, then **Next** to continue.

To practice with your own material, click **＋ Import**, paste a supported Bilibili, YouTube or X link or select a local media file, then click **Start practice**. You can select a matching SRT or VTT file alongside the media. Without usable captions, the app transcribes the audio locally. Try a short clip first.

**Why did I build a desktop app and skip the mobile version?**

I’d pick up my phone to practice a few sentences, see a notification and tap it without thinking. By the time I got back, I’d forgotten where I was in the sentence.

It can take a few tries to match the speaker’s rhythm. One quick reply is enough to break it. So I put my phone aside and sit down at my computer to finish the whole passage in one go.

Clicking “Show Chinese” uses a saved translation or sends the sentence to Microsoft Edge translation (temporary token, no user API key), then on failure to MyMemory and finally to Google without another prompt. Online services can change or impose quotas. Only import permitted materials and follow provider terms. No cookies or bundled media. External tools, models and third-party dependencies have separate licenses.

## Daily check-ins

Open **Daily practice** in the sidebar and select a date to see recording time and takes. The calendar also shows your streak, total days completed and total takes.

**Record 10 minutes of valid takes in a day to check in automatically.** Each saved take counts at its actual duration, including retakes of the same sentence. Listening, replaying, idle time and rejected silent or short clips do not count.

Recordings that cross local midnight contribute time to both days and one take to the day they end. Earlier take counts are kept. Legacy activity time does not count toward the recording goal.

## Optional browser preview

Open Practice-English.html in a modern browser for a standalone sample. Paste English or select TXT, VTT or SRT. Choose Blind, Listen, Shadow or Continuous. Click words to pronounce or save them. The preview uses browser speech and IndexedDB. It does not run Whisper.

## Running from source

For the Rust-backed local edition, run Start.command on macOS, start.bat on Windows, or cargo build --release --locked followed by node launch.mjs on Linux. Requires Rust, Node 22+, sqlite3 and the relevant tools on PATH. The launcher binds to loopback only. Do not share its URL. Data lives in ~/.practice-english, separate from both preview and desktop data. Progress snapshots retain the latest recording only.

The optional macOS setup-mac.command uses Homebrew and downloads the English-only Whisper Small.en model (466 MiB). Alternatively set PE_MODEL to its absolute path. Media requires FFmpeg, links require yt-dlp, transcription and word matching require whisper-cli. Pair one local media file with timed captions to skip transcription. Text PDFs need pdftotext, DOCX needs unzip, legacy DOC needs macOS textutil. Match counts measure transcript overlap, not pronunciation. Waveforms are illustrative for text and large files.

## macOS desktop development build

Fetch the crates with cargo fetch --manifest-path src-tauri/Cargo.toml, then run bash package-mac.sh. The local ad-hoc build in dist is not notarized. Run bash Install-Small-en.command for the verified English-only model, whisper-cli and FFmpeg. Text practice works without the model.

## Development

The first Rust build needs network access to fetch dependencies. Run npm install, npm run build, node build-preview.mjs and npm test. The experimental desktop shell needs Tauri 2 prerequisites and npm run desktop. Microphone access, network providers and cross-platform compatibility still need verification. MIT covers original project code.

[Windows / macOS build instructions](packaging/RELEASE.md)
