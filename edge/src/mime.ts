const utf8 = new TextEncoder();
const xml = (text: string) =>
  text
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
function crc32(bytes: Uint8Array) {
  let crc = -1;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++)
      crc = (crc >>> 1) ^ (-(crc & 1) & 0xedb88320);
  }
  return (crc ^ -1) >>> 0;
}
function concat(parts: Uint8Array[]) {
  const data = new Uint8Array(
    parts.reduce((sum, part) => sum + part.length, 0),
  );
  let offset = 0;
  for (const part of parts) {
    data.set(part, offset);
    offset += part.length;
  }
  return data;
}
function zip(files: Record<string, string>) {
  const local: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  for (const [name, text] of Object.entries(files)) {
    const path = utf8.encode(name),
      body = utf8.encode(text),
      crc = crc32(body);
    const header = new Uint8Array(30 + path.length),
      h = new DataView(header.buffer);
    h.setUint32(0, 0x04034b50, true);
    h.setUint16(4, 20, true);
    h.setUint16(12, 0x21, true);
    h.setUint32(14, crc, true);
    h.setUint32(18, body.length, true);
    h.setUint32(22, body.length, true);
    h.setUint16(26, path.length, true);
    header.set(path, 30);
    const entry = new Uint8Array(46 + path.length),
      e = new DataView(entry.buffer);
    e.setUint32(0, 0x02014b50, true);
    e.setUint16(4, 20, true);
    e.setUint16(6, 20, true);
    e.setUint16(14, 0x21, true);
    e.setUint32(16, crc, true);
    e.setUint32(20, body.length, true);
    e.setUint32(24, body.length, true);
    e.setUint16(28, path.length, true);
    e.setUint32(42, offset, true);
    entry.set(path, 46);
    local.push(header, body);
    central.push(entry);
    offset += header.length + body.length;
  }
  const directory = concat(central),
    end = new Uint8Array(22),
    e = new DataView(end.buffer);
  e.setUint32(0, 0x06054b50, true);
  e.setUint16(8, central.length, true);
  e.setUint16(10, central.length, true);
  e.setUint32(12, directory.length, true);
  e.setUint32(16, offset, true);
  return concat([...local, directory, end]);
}
export function resumeAttachment(lines: string[]) {
  const ns = "http://schemas.openxmlformats.org";
  return zip({
    "[Content_Types].xml": `<Types xmlns="${ns}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`,
    "_rels/.rels": `<Relationships xmlns="${ns}/package/2006/relationships"><Relationship Id="rId1" Type="${ns}/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`,
    "word/document.xml": `<w:document xmlns:w="${ns}/wordprocessingml/2006/main"><w:body>${lines
      .flatMap((l) => l.split(/\r?\n/))
      .map(
        (l) =>
          `<w:p><w:r><w:t xml:space="preserve">${xml(l)}</w:t></w:r></w:p>`,
      )
      .join("")}</w:body></w:document>`,
  });
}
function base64(bytes: Uint8Array) {
  let ascii = "";
  for (let i = 0; i < bytes.length; i += 4096)
    ascii += String.fromCharCode(...bytes.subarray(i, i + 4096));
  return btoa(ascii);
}
export function draftMime(
  recipient: string,
  subject: string,
  body: string,
  attachment: Uint8Array,
  boundary: string,
) {
  if (!/^[A-Za-z0-9_-]+$/.test(boundary) || /[\r\n]/.test(recipient + subject))
    throw Error("invalid message");
  const wrap = (value: string) => value.match(/.{1,76}/g)?.join("\r\n") || "";
  const subjectWords: string[] = [];
  const chars = Array.from(subject);
  for (let index = 0; index < chars.length; index += 10)
    subjectWords.push(
      "=?UTF-8?B?" +
        base64(utf8.encode(chars.slice(index, index + 10).join(""))) +
        "?=",
    );
  const mime = [
    "To: " + recipient,
    "Subject: " + subjectWords.join("\r\n "),
    "MIME-Version: 1.0",
    'Content-Type: multipart/mixed; boundary="' + boundary + '"',
    "",
    "--" + boundary,
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    wrap(base64(utf8.encode(body))),
    "--" + boundary,
    "Content-Type: application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    'Content-Disposition: attachment; filename="resume.docx"',
    "Content-Transfer-Encoding: base64",
    "",
    wrap(base64(attachment)),
    "--" + boundary + "--",
    "",
  ].join("\r\n");
  return base64(utf8.encode(mime))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
}
