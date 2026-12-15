"""Standalone document reader. A bundled interpreter is provided by PyInstaller."""
import io
import sys
import zipfile
from pypdf import PdfReader

def docx(data):
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        entry = archive.getinfo("word/document.xml")
        if entry.file_size > 32 * 1024 * 1024:
            raise ValueError("Document too large")
        return archive.read(entry)

def main(mode):
    if mode == "self-test":
        buffer = io.BytesIO()
        with zipfile.ZipFile(buffer, "w") as archive:
            archive.writestr("word/document.xml", b"<test/>")
        assert docx(buffer.getvalue()) == b"<test/>"
        return
    data = sys.stdin.buffer.read()
    if mode == "docx":
        result = docx(data)
    elif mode == "pdf":
        pdf = PdfReader(io.BytesIO(data))
        result = "\n".join(page.extract_text() or "" for page in pdf.pages).encode()
    else:
        raise ValueError(mode)
    sys.stdout.buffer.write(result)

if __name__ == "__main__":
    main(sys.argv[1])
