import { strToU8, zipSync } from "fflate";
import { extract } from "./cv";
function xml(text: string) {
  return text.replace(
    /[&<>]/g,
    (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[char]!,
  );
}
export function printResume(
  exported: string[],
  ar: boolean,
  blocked: () => void,
) {
  const tab = window.open("", "_blank");
  if (!tab) {
    blocked();
    return;
  }
  tab.opener = null;
  tab.document.documentElement.lang = ar ? "ar" : "en";
  tab.document.documentElement.dir = ar ? "rtl" : "ltr";
  tab.document.title = "ClientRadar CV";
  const styles = tab.document.createElement("style");
  styles.textContent =
    "@page{margin:18mm} body{font:12pt/1.5 sans-serif} p{break-inside:avoid}";
  tab.document.head.append(styles);
  for (const text of exported) {
    const paragraph = tab.document.createElement("p");
    paragraph.dir = "auto";
    paragraph.textContent = text;
    tab.document.body.append(paragraph);
  }
  tab.focus();
  tab.print();
}

export async function downloadResume(exported: string[], ar: boolean) {
  if (!exported.length) throw Error("empty");
  const ns = "http://schemas.openxmlformats.org";
  const paragraphs = exported
    .map(
      (text) =>
        `<w:p>${ar ? "<w:pPr><w:bidi/></w:pPr>" : ""}<w:r><w:t xml:space="preserve">${xml(text)}</w:t></w:r></w:p>`,
    )
    .join("");
  const data = zipSync({
    "[Content_Types].xml": strToU8(
      `<Types xmlns="${ns}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`,
    ),
    "_rels/.rels": strToU8(
      `<Relationships xmlns="${ns}/package/2006/relationships"><Relationship Id="rId1" Type="${ns}/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`,
    ),
    "word/document.xml": strToU8(
      `<w:document xmlns:w="${ns}/wordprocessingml/2006/main"><w:body>${paragraphs}</w:body></w:document>`,
    ),
  });
  const file = new File([new Uint8Array(data)], "resume.docx", {
    type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  });
  if ((await extract(file)).text !== exported.join("\n"))
    throw Error("round trip");
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
