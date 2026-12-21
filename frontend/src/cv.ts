import { skills } from "../../edge/src/match";
import { unzipSync, strFromU8 } from "fflate";
import worker from "pdfjs-dist/build/pdf.worker.min.mjs?url";
export async function extract(file: File) {
  if (file.size > 3000000) throw Error("3 MB");
  const data = new Uint8Array(await file.arrayBuffer());
  let text = "";
  if (/\.txt$/i.test(file.name)) text = new TextDecoder().decode(data);
  else if (/\.pdf$/i.test(file.name)) {
    const pdf = await import("pdfjs-dist");
    pdf.GlobalWorkerOptions.workerSrc = worker;
    const task = pdf.getDocument({
      data,
      disableFontFace: true,
      useSystemFonts: false,
    });
    try {
      const doc = await task.promise;
      if (doc.numPages > 30) throw Error("30 pages max");
      for (let i = 1; i <= doc.numPages; i++) {
        const page = await doc.getPage(i);
        const content = await page.getTextContent();
        text +=
          content.items
            .map((item) =>
              "str" in item ? item.str + (item.hasEOL ? "\n" : " ") : "",
            )
            .join("") + "\n";
        page.cleanup();
      }
    } finally {
      await task.destroy();
    }
  } else if (/\.docx$/i.test(file.name)) {
    const path = "word/document.xml";
    const xml = strFromU8(
      unzipSync(data, {
        filter: (f) => f.name === path && f.originalSize < 5000000,
      })[path],
    );
    if (/<!DOCTYPE/i.test(xml)) throw Error("Invalid XML");
    const doc = new DOMParser().parseFromString(xml, "application/xml");
    text = Array.from(
      doc.getElementsByTagNameNS("*", "p"),
      (p) => p.textContent,
    ).join("\n");
  }
  text = text.trim();
  if (!text || text.length > 24000)
    throw Error("1–24,000 characters • نص قابل للقراءة");
  const sections: Record<string, string> = {};
  let key = "";
  for (const line of text.split("\n")) {
    const heading = line
      .trim()
      .match(
        /^(?:professional |work |technical )?(experience|projects|certifications|education|languages|skills)\b[: ]*(.*)$/i,
      );
    if (heading) key = heading[1].toLowerCase();
    if (key)
      sections[key] = (
        (sections[key] || "") +
        "\n" +
        (heading ? heading[2] : line)
      ).trim();
  }
  sections.seniority =
    text.match(/\b(junior|mid.level|senior|staff|principal|lead)\b/i)?.[0] ||
    "";
  return { text, sections, skills: skills(text).join(", ") };
}
