// Word files (.docx) are sent to the shop as they are and printed from
// Microsoft Word on the shop computer, so they print exactly as made. The phone
// only reads the page count that Word saves inside the file (docProps/app.xml).
//
// A .docx is a ZIP file. This reads just enough of it, with the browser's own
// decompression, to find that one small file.

export const DOCX_TYPE = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
export const isDocx = (file) => file.type === DOCX_TYPE || /\.docx$/i.test(file.name);
export const isOldWord = (file) => file.type === "application/msword" || /\.(doc|rtf|odt)$/i.test(file.name);

const u16 = (b, i) => b[i] | (b[i + 1] << 8);
const u32 = (b, i) => (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24)) >>> 0;

export function zipEntries(bytes) {
  // End of central directory record: within the last 64 KB + 22 bytes.
  let end = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
    if (u32(bytes, i) === 0x06054b50) { end = i; break; }
  }
  if (end < 0) throw new Error("not a zip");
  const count = u16(bytes, end + 10);
  let at = u32(bytes, end + 16);
  const entries = new Map();
  const dec = new TextDecoder();
  for (let k = 0; k < count && u32(bytes, at) === 0x02014b50; k++) {
    const method = u16(bytes, at + 10), size = u32(bytes, at + 20);
    const nameLen = u16(bytes, at + 28), extraLen = u16(bytes, at + 30), commentLen = u16(bytes, at + 32);
    const local = u32(bytes, at + 42);
    entries.set(dec.decode(bytes.subarray(at + 46, at + 46 + nameLen)), { method, size, local });
    at += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

export async function readEntry(bytes, e) {
  const start = e.local + 30 + u16(bytes, e.local + 26) + u16(bytes, e.local + 28);
  const raw = bytes.subarray(start, start + e.size);
  if (e.method === 0) return new TextDecoder().decode(raw);
  if (e.method !== 8 || typeof DecompressionStream === "undefined") return null;
  const stream = new Blob([raw]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Response(stream).text();
}

// { pages }: the page count Word saved, or null if the file doesn't say.
// Throws if the file isn't a Word document.
export async function readDocx(bytes) {
  const entries = zipEntries(bytes);
  if (!entries.has("word/document.xml")) throw new Error("not a Word document");
  const app = entries.get("docProps/app.xml");
  let pages = null;
  if (app) {
    try {
      const xml = await readEntry(bytes, app);
      const m = xml && /<Pages>\s*(\d+)\s*<\/Pages>/.exec(xml);
      if (m && Number(m[1]) > 0) pages = Number(m[1]);
    } catch { /* page count unknown: the customer types it */ }
  }
  return { pages };
}
