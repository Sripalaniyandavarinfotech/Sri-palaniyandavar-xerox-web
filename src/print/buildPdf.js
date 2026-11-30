import { PDFDocument, degrees } from "pdf-lib";
import { MM, PAPERS } from "./prices";
import { MAX_RENDER, canvasToJpeg, isUnedited, renderEdited } from "./imaging";
import { backBlanks, placeAspect, sourcesOf } from "./arrange";

// Builds the one print-ready PDF for a job, on the customer's phone, from the
// customer's sheets (see arrange.js). What the preview shows is exactly what
// the shop prints.
//
// items: the customer's files
//   { kind: "pdf", bytes, pages: [{ index, include, rotate }] }   rotate: clockwise degrees
//   { kind: "image", bitmap, edits }
// options: { paper: "a4" | "legal" | "a3" | "photo_4x6", free,
//            duplex, between (start each file on a new sheet), copies }
// Double-sided, blank back pages are added where backBlanks() says (arrange.js).
// They are returned as `blankPages` (1-based page numbers), and are not charged.
//
// PDF pages are copied in as PDF (text stays sharp), photos as JPEG.

// Position for drawing something of size w×h, turned `cw` degrees clockwise,
// as large as fits inside the box, centred. pdf-lib turns anticlockwise around
// the bottom-left corner, so the corner is moved to keep the result centred.
function place(w, h, box, cw = 0) {
  const turned = cw === 90 || cw === 270;
  const vw = turned ? h : w, vh = turned ? w : h;
  const s = Math.min(box.w / vw, box.h / vh);
  const dw = w * s, dh = h * s;
  const cx = box.x + box.w / 2, cy = box.y + box.h / 2;
  const ccw = (360 - cw) % 360;
  const at = {
    0: { x: cx - dw / 2, y: cy - dh / 2 },
    90: { x: cx + dh / 2, y: cy - dw / 2 },
    180: { x: cx + dw / 2, y: cy + dh / 2 },
    270: { x: cx - dh / 2, y: cy + dw / 2 },
  }[ccw];
  return { ...at, width: dw, height: dh, rotate: degrees(ccw) };
}

export async function buildPrintPdf(items, { paper, free, duplex = false, between = true, copies = 1 }) {
  const doc = await PDFDocument.create();
  doc.setTitle("Print job – Sri Palaniyandavar Xerox");
  doc.setCreator("Sri Palaniyandavar Xerox website");
  const size = PAPERS[paper] ?? PAPERS.a4;
  const byKey = new Map(sourcesOf(items).map((s) => [s.key, s]));

  const photos = new Map(); // item id → embedded JPEG
  const pdfs = new Map(); // item id → loaded source PDF
  const pages = new Map(); // "id:index" → { obj, w, h, cw }
  const embed = async (src) => {
    if (src.kind === "image") {
      if (!photos.has(src.item.id)) {
        const it = src.item;
        let img;
        if (it.raw && isUnedited(it.edits)) {
          // Not edited: the customer's original photo, untouched (full quality).
          img = it.raw.type === "png" ? await doc.embedPng(it.raw.bytes) : await doc.embedJpg(it.raw.bytes);
        } else {
          // Edited: drawn sharp enough for 300 dpi at the biggest size it's placed.
          const longMm = need.get(src.key) ?? 210;
          const maxSide = Math.round(Math.min(MAX_RENDER, Math.max(1200, (longMm / 25.4) * 300)));
          img = await doc.embedJpg(await canvasToJpeg(renderEdited(it.bitmap, it.edits, { maxSide }), 0.92));
        }
        photos.set(it.id, img);
      }
      const img = photos.get(src.item.id);
      return { draw: (page, p) => page.drawImage(img, p), w: img.width, h: img.height, cw: 0 };
    }
    if (!pages.has(src.key)) {
      if (!pdfs.has(src.item.id)) pdfs.set(src.item.id, await PDFDocument.load(src.item.bytes, { ignoreEncryption: true }));
      const srcPage = pdfs.get(src.item.id).getPages()[src.index];
      // A page with nothing on it at all (no contents) can't be copied: it prints blank.
      if (!srcPage.node.Contents()) {
        const { width, height } = srcPage.getSize();
        pages.set(src.key, { obj: null, w: width, h: height, cw: 0 });
        return { draw: () => {}, w: width, h: height, cw: 0 };
      }
      const [obj] = await doc.embedPages([srcPage]);
      const own = srcPage.getRotation().angle || 0;
      pages.set(src.key, { obj, w: obj.width, h: obj.height, cw: (((own + src.page.rotate) % 360) + 360) % 360 });
    }
    const e = pages.get(src.key);
    return { draw: (page, p) => e.obj && page.drawPage(e.obj, p), w: e.w, h: e.h, cw: e.cw };
  };

  // The biggest each photo is placed (its long side, mm), to draw it sharp enough.
  const need = new Map();
  for (const sh of free?.sheets ?? []) for (const pl of sh.placements) {
    const src = byKey.get(pl.src);
    if (!src || src.kind !== "image") continue;
    const a = placeAspect(src, pl);
    need.set(pl.src, Math.max(need.get(pl.src) ?? 0, Math.max(pl.w, pl.w / a)));
  }
  const plan = duplex ? backBlanks(free, [...byKey.values()], { between, copies }) : { after: new Set() };
  const blankPages = [];
  let n = -1; // number of this sheet among the non-empty ones
  for (const sheet of free?.sheets ?? []) {
    const placed = sheet.placements.filter((pl) => byKey.has(pl.src));
    if (!placed.length) continue;
    n++;
    const dims = sheet.orientation === "landscape" ? [size.h, size.w] : [size.w, size.h];
    const page = doc.addPage(dims);
    const { height: H } = page.getSize();
    for (const pl of placed) {
      const src = byKey.get(pl.src);
      const e = await embed(src);
      const w = pl.w * MM, h = w / placeAspect(src, pl); // placements are in mm
      e.draw(page, place(e.w, e.h, { x: pl.x * MM, y: H - pl.y * MM - h, w, h }, (e.cw + (pl.r ?? 0)) % 360));
    }
    // A "Print again" file already holds its blank back pages (pages with nothing
    // on them at all): count them as blanks too, so they still aren't charged.
    if (duplex && placed.every((pl) => { const s = byKey.get(pl.src); return s.kind === "pdf" && pages.get(s.key)?.obj === null; })) blankPages.push(doc.getPageCount());
    if (plan.after.has(n)) { doc.addPage(dims); blankPages.push(doc.getPageCount()); }
  }
  if (!doc.getPageCount()) throw new Error("Nothing on the sheets yet. Open the A4 sheet editor and tap a photo or page to place it.");
  return { bytes: await doc.save(), pageCount: doc.getPageCount(), blankPages, paper };
}
