import { readEntry, zipEntries } from "./word";

// File check: every file is looked at closely on the customer's phone before
// anything is uploaded, and again at the shop before printing.
//
//  • What the file really is, from its first bytes (not its name), so a
//    renamed file can't pretend to be a PDF or photo.
//  • PDFs: scripts, auto-run actions, attachments and forms are noted. Only
//    the pages themselves are copied into the print file, so none of that
//    reaches the shop.
//  • Word files: macros, embedded programs/objects and content pulled from the
//    internet are refused, because the shop opens these in Microsoft Word.
//  • Print quality: blank pages and photos too small to print sharply.
//
// A check result is { level: "ok" | "warn" | "block", text }.

export const ok = (text) => ({ level: "ok", text });
export const warn = (text) => ({ level: "warn", text });
export const block = (text) => ({ level: "block", text });

// What the file really is, from its first bytes.
export async function sniff(file) {
  const b = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  const ascii = (from, to) => String.fromCharCode(...b.slice(from, to));
  if (ascii(0, 5) === "%PDF-") return "pdf";
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpeg";
  if (b[0] === 0x89 && ascii(1, 4) === "PNG") return "png";
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "webp";
  if (ascii(4, 8) === "ftyp" && /^(heic|heix|hevc|mif1|msf1|heim|heis|avif)$/.test(ascii(8, 12))) return "heic";
  if (ascii(0, 3) === "GIF") return "gif";
  if (b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04) return "zip";
  if (b[0] === 0xd0 && b[1] === 0xcf && b[2] === 0x11 && b[3] === 0xe0) return "ole"; // old .doc / .xls
  if (ascii(0, 2) === "MZ") return "program"; // Windows .exe / .dll
  if (b[0] === 0x7f && ascii(1, 4) === "ELF") return "program";
  if (ascii(0, 5) === "{\\rtf") return "rtf";
  return "unknown";
}

// Things inside a PDF that can do more than show a page.
const PDF_RISKS = [
  [/\/(JavaScript|JS)\s*[(<[]/, "scripts"],
  [/\/Launch\b/, "a command to open other programs"],
  [/\/EmbeddedFiles?\b/, "attached files"],
  [/\/RichMedia\b/, "embedded media"],
  [/\/XFA\b/, "a fill-in form"],
  [/\/SubmitForm\b/, "a form that sends data"],
];

export function scanPdfBytes(bytes) {
  // Latin-1 keeps every byte as one character, so markers are found anywhere.
  const text = new TextDecoder("latin1").decode(bytes);
  return PDF_RISKS.filter(([re]) => re.test(text)).map(([, label]) => label);
}

// Deeper: opens the PDF and looks at every object inside it, including ones
// packed into compressed sections that a plain byte search can't see.
export async function deepScanPdf(bytes) {
  const found = new Set(scanPdfBytes(bytes));
  try {
    const { PDFDocument, PDFDict, PDFStream } = await import("pdf-lib");
    const doc = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
    for (const [, obj] of doc.context.enumerateIndirectObjects()) {
      const dict = obj instanceof PDFDict ? obj : obj instanceof PDFStream ? obj.dict : null;
      if (!dict) continue;
      const text = dict.toString();
      for (const [re, label] of PDF_RISKS) if (re.test(text)) found.add(label);
      if (/\/S\s*\/JavaScript\b|\/(JS|JavaScript)\s+\d+\s+\d+\s+R/.test(text)) found.add("scripts");
    }
  } catch { /* unreadable here: the plain byte search above still counts */ }
  return [...found];
}

// Word file: anything that can run or fetch content when Word opens it.
export async function scanDocx(bytes) {
  let entries;
  try { entries = zipEntries(bytes); } catch { return [block("This isn't a readable Word file.")]; }
  const names = [...entries.keys()];
  if (!entries.has("word/document.xml")) return [block("This isn't a Word document.")];
  const out = [];
  if (names.some((n) => /vbaProject\.bin$|vbaData\.xml$/i.test(n))) out.push(block("It contains macros (small programs). For safety we don't open these. Save it as PDF and send that."));
  if (names.some((n) => /^word\/(activeX|embeddings)\//i.test(n))) out.push(block("It has embedded objects or programs inside. Save it as PDF and send that."));
  const rels = entries.get("word/_rels/document.xml.rels");
  const settingsRels = entries.get("word/_rels/settings.xml.rels");
  for (const e of [rels, settingsRels].filter(Boolean)) {
    const xml = (await readEntry(bytes, e)) || "";
    // Links in the text (hyperlinks) are fine; pictures, templates or frames loaded from the internet are not.
    const external = [...xml.matchAll(/<Relationship\b[^>]*>/g)].map((m) => m[0])
      .filter((r) => /TargetMode="External"/.test(r) && !/relationships\/hyperlink"/.test(r));
    if (external.length) { out.push(block("It loads content from the internet when opened. Save it as PDF and send that.")); break; }
  }
  return out.length ? out : [ok("Word file checked: no macros or hidden objects.")];
}

// Does a page picture look empty? (almost every pixel near white)
export function looksBlank(canvas) {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const { width: w, height: h } = canvas;
  const d = ctx.getImageData(0, 0, w, h).data;
  let ink = 0;
  const step = 4 * 3; // every 3rd pixel is plenty
  for (let i = 0; i < d.length; i += step) if (d[i] + d[i + 1] + d[i + 2] < 690) ink++;
  return ink / (d.length / step) < 0.0015;
}

// How sharp a placed photo will print: pixels across ÷ inches across.
export const MIN_DPI = 120;
export function printDpi(pixelsWide, mmWide) {
  return pixelsWide / (mmWide / 25.4);
}

// The final print file, checked once more just before it's uploaded.
export const MAX_UPLOAD_MB = 50; // the file store's limit
export const MAX_PAGES = 200; // the database's limit per job
export async function verifyPrintFile(bytes, pageCount) {
  const head = String.fromCharCode(...bytes.slice(0, 5));
  if (head !== "%PDF-") return "The print file didn't come out right. Please try again.";
  if (bytes.length > MAX_UPLOAD_MB * 1024 * 1024) return `The print file is bigger than ${MAX_UPLOAD_MB} MB. Use fewer or smaller photos, or send it as two jobs.`;
  if (pageCount < 1 || pageCount > MAX_PAGES) return `A job can have up to ${MAX_PAGES} sheets. Please send it as two jobs.`;
  if ((await deepScanPdf(bytes)).length) return "The print file didn't pass the safety check. Please try again or ask at the counter.";
  return "";
}

// At the shop: is this downloaded file safe to open? Returns "" when it is.
export async function shopCheck(bytes, fileType) {
  if (fileType === "docx") {
    const res = await scanDocx(bytes);
    const bad = res.find((r) => r.level === "block");
    return bad ? bad.text : "";
  }
  const head = String.fromCharCode(...bytes.slice(0, 5));
  if (head !== "%PDF-") return "This isn't a PDF file.";
  const risks = await deepScanPdf(bytes);
  // Files made by our print page never contain these, so this one wasn't.
  return risks.length ? `It contains ${risks.join(", ")}, which our print page never makes.` : "";
}
