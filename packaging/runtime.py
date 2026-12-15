"""Prepare native runtime files on a clean GitHub-hosted runner."""
from pathlib import Path
from importlib.metadata import distribution
import hashlib, os, shutil, subprocess, sys, tempfile, zipfile

WIN = sys.platform == "win32"
SUFFIX = ".exe" if WIN else ""
ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "src-tauri/runtime"

def fetch(url, dest, digest=None, algo="sha256"):
    subprocess.run(["curl.exe" if WIN else "curl", "-q", "-fsSL", "--retry", "4",
                    "--proto", "=https", "--proto-redir", "=https", "-o", str(dest), url], check=True)
    if digest:
        with dest.open("rb") as f:
            if hashlib.file_digest(f, algo).hexdigest() != digest:
                raise ValueError(f"Invalid checksum: {dest.name}")

def tool(src, name):
    binary = OUT / (name + SUFFIX)
    shutil.copy2(src, binary)
    binary.chmod(0o755)

def assemble(work):
    import imageio_ffmpeg
    OUT.mkdir(exist_ok=False)
    notices = OUT / "licenses"
    notices.mkdir()
    for name in ("imageio-ffmpeg","pypdf","pyinstaller"):
        dist = distribution(name)
        for f in dist.files or []:
            if f.name.lower().startswith(("license","copying")) and ".dist-info" in str(f):
                shutil.copyfile(dist.locate_file(f), notices / (name+"-"+f.name))
    tool(imageio_ffmpeg.get_ffmpeg_exe(),"ffmpeg")
    tool(shutil.which("deno"),"deno")
    tool(work / ("pe-document"+SUFFIX),"pe-document")
    tool(next((work/"whisper-build"/"bin").rglob("whisper-cli"+SUFFIX)),"whisper-cli")
    shutil.copyfile(work/"whisper"/"LICENSE",notices/"Whisper-cpp.txt")
    shutil.copyfile(ROOT/"LICENSE",notices/"Practice-English.txt")
    fetch("https://raw.githubusercontent.com/openai/whisper/main/LICENSE",notices/"Whisper.txt")
    fetch("https://raw.githubusercontent.com/denoland/deno/main/LICENSE.md",notices/"Deno.txt")
    fetch("https://raw.githubusercontent.com/FFmpeg/FFmpeg/master/COPYING.GPLv3",notices/"FFmpeg-GPLv3.txt")
    package = "yt-dlp.exe" if WIN else "yt-dlp_macos"
    url = "https://github.com/yt-dlp/yt-dlp/releases/latest/download/"
    fetch(url+"SHA2-256SUMS",work/"sums")
    digest = next(s.split()[0] for s in (work/"sums").read_text().splitlines()
                  if s.split() and s.split()[-1].lstrip("*")==package)
    fetch(url+package, work/package, digest)
    tool(work/package,"yt-dlp")
    fetch("https://raw.githubusercontent.com/yt-dlp/yt-dlp/master/LICENSE",notices/"yt-dlp.txt")
    if WIN:
        fetch("https://www.sqlite.org/2026/sqlite-tools-win-x64-3550000.zip",work/"sql.zip",
              "44f171f4e6a60b71f07863c30047862cf0a0d0dc980e9db2c11bb14ed447d890","sha3_256")
        with zipfile.ZipFile(work/"sql.zip") as z:
            (OUT/"sqlite3.exe").write_bytes(z.read("sqlite3.exe"))
    fetch("https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-small.en.bin",
          OUT/"ggml-small.en.bin","c6138d6d58ecc8322097e0f987c32f1be8bb0a18532a3f88f734d1bbf9c41e5d")
    shutil.copyfile(ROOT/"packaging/NOTICES.md",notices/"NOTICES.md")

if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as scratch:
        work = Path(scratch)
        def run(*args):
            subprocess.run(args, cwd=work, check=True)
        run("git","clone","--depth","1","--branch","v1.8.2","https://github.com/ggml-org/whisper.cpp.git","whisper")
        run("cmake","-S","whisper","-B","whisper-build","-DBUILD_SHARED_LIBS=OFF",
            "-DGGML_NATIVE=OFF","-DGGML_OPENMP=OFF","-DGGML_METAL=OFF","-DGGML_BLAS=OFF",
            "-DWHISPER_BUILD_TESTS=OFF","-DWHISPER_BUILD_EXAMPLES=ON","-DCMAKE_BUILD_TYPE=Release",
            "-DCMAKE_MSVC_RUNTIME_LIBRARY=MultiThreaded")
        run("cmake","--build","whisper-build","--config","Release","--target","whisper-cli","--parallel","3")
        run(sys.executable,"-m","PyInstaller","--clean","--onefile","--name","pe-document",
            "--distpath",str(work),str(ROOT/"packaging/document.py"))
        assemble(work)
