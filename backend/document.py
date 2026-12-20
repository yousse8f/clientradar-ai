"""Extract plain text in a time-bounded child process. Never follow document links."""

from io import BytesIO
import sys
import zipfile
from defusedxml.ElementTree import fromstring


def extract(data):
    if data.startswith(b"%PDF-"):
        from pypdf import PdfReader

        doc = PdfReader(BytesIO(data))
        if doc.is_encrypted or len(doc.pages) > 15:
            raise ValueError()
        return "\n".join(page.extract_text()[:12000] for page in doc.pages)
    with zipfile.ZipFile(BytesIO(data)) as z:
        item = z.getinfo("word/document.xml")
        if item.file_size > 3000000 or len(z.infolist()) > 500:
            raise ValueError()
        root = fromstring(z.read(item))
        ns = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
        return "\n".join(
            "".join(n.text or "" for n in p.iter(ns + "t")) for p in root.iter(ns + "p")
        )


if __name__ == "__main__":
    if sys.platform == "linux":
        import resource

        resource.setrlimit(resource.RLIMIT_AS, (192 * 1024**2,) * 2)
    text = extract(sys.stdin.buffer.read(3000001)).strip()
    if not text or len(text) > 24000 or "\0" in text:
        sys.exit(1)
    sys.stdout.buffer.write(text.encode())
