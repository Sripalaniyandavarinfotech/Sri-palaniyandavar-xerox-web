import { MM, PAPERS } from "./prices";
import { editedAspect } from "./imaging";

// The A4 sheet editor: everything the customer sends (photos and PDF pages)
// is placed on sheets of paper, and they can move and resize each piece.
//
// free = {
//   sheets: [{ orientation: "portrait" | "landscape", placements: [{ id, src, x, y, w }] }],
//   known: [src, …]   pieces placed once already (new pieces get placed automatically)
// }
// src is a piece's key: "<itemId>" for a photo, "<itemId>:<pageIndex>" for a PDF page.
// x, y (top-left corner) and w are in millimetres on the paper, so a piece keeps
// its real printed size when the paper or its direction changes.
// A piece's height follows from its shape: h = w ÷ aspect.
// r (optional): the piece turned on the page, 0 / 90 / 180 / 270 degrees clockwise.

let nextPlacementId = 1;
export const newPlacementId = () => `p${nextPlacementId++}`;

export const newSheet = (orientation = "portrait") => ({ orientation, placements: [] });
export const EMPTY_FREE = { sheets: [newSheet()], known: [] };

// Sheet size in mm for the chosen paper and orientation.
export function sheetMm(paper, orientation) {
  const p = PAPERS[paper] ?? PAPERS.a4;
  const w = p.w / MM, h = p.h / MM;
  return orientation === "landscape" ? { w: h, h: w } : { w, h };
}

// Every piece that can go on a sheet, in the order the files were added.
// { key, kind, item, index, name, thumb, aspect, turn }  turn: extra clockwise
// quarter-turn to show a PDF page's picture the way it will print.
export function sourcesOf(items) {
  const out = [];
  for (const item of items) {
    if (item.kind === "image") {
      out.push({ key: String(item.id), kind: "image", item, name: item.name, thumb: item.thumb, aspect: editedAspect(item.bitmap, item.edits), turn: 0 });
    } else if (item.kind === "pdf") {
      item.pages.forEach((p) => {
        if (!p.include) return;
        const size = item.sizes?.[p.index] ?? { w: 210, h: 297 };
        const turned = p.rotate % 180 !== 0;
        out.push({
          key: `${item.id}:${p.index}`, kind: "pdf", item, index: p.index, page: p,
          name: `${item.name} · page ${p.index + 1}`, thumb: item.thumbs?.[p.index],
          aspect: turned ? size.h / size.w : size.w / size.h, turn: p.rotate,
        });
      });
    }
  }
  return out;
}

// Width ÷ height of a piece as placed (turning it a quarter swaps its shape).
export const placeAspect = (src, p) => ((p?.r ?? 0) % 180 ? 1 / src.aspect : src.aspect);

// Keep a placement fully on the sheet (sheet = { w, h } in mm).
export function clampPlacement(p, aspect, sheet) {
  let w = Math.min(p.w, sheet.w, sheet.h * aspect);
  w = Math.max(w, 10);
  const h = w / aspect;
  return { ...p, w, x: Math.min(Math.max(p.x, 0), sheet.w - w), y: Math.min(Math.max(p.y, 0), sheet.h - h) };
}

// As big as fits in the box (mm), centred.
function fitIn(src, box) {
  const w = Math.min(box.w, box.h * src.aspect);
  const h = w / src.aspect;
  return { id: newPlacementId(), src: src.key, x: box.x + (box.w - w) / 2, y: box.y + (box.h - h) / 2, w };
}

const PHOTO_MARGIN = 8; // mm around a photo printed on its own
const isWide = (src) => src.aspect > 1.02;

// Places pieces that are new since last time: a PDF page gets a sheet of its
// own (turned sideways for a wide page); photos go two to a row down the last
// photo sheet, starting a new sheet when full.
export function placeNew(free, sources, paper) {
  const fresh = sources.filter((s) => !free.known.includes(s.key));
  if (!fresh.length) return free;
  const sheets = free.sheets.map((s) => ({ ...s, placements: [...s.placements] }));
  const byKey = new Map(sources.map((s) => [s.key, s]));
  const margin = 10, gap = 8;
  const lastEmpty = () => sheets.length && !sheets[sheets.length - 1].placements.length;

  for (const src of fresh) {
    if (src.kind === "pdf") {
      const orientation = isWide(src) ? "landscape" : "portrait";
      if (lastEmpty()) sheets[sheets.length - 1].orientation = orientation;
      else sheets.push(newSheet(orientation));
      const size = sheetMm(paper, orientation);
      sheets[sheets.length - 1].placements.push(fitIn(src, { x: 0, y: 0, w: size.w, h: size.h }));
      continue;
    }
    // Photo: find the free spot on the last sheet (if it holds photos), else a new sheet.
    let sheet = sheets[sheets.length - 1];
    const holdsPdf = sheet?.placements.some((p) => byKey.get(p.src)?.kind === "pdf");
    if (!sheet || holdsPdf) { sheet = newSheet(); sheets.push(sheet); }
    const size = sheetMm(paper, sheet.orientation);
    const colW = (size.w - 2 * margin - gap) / 2;
    const h = colW / src.aspect;
    // Rows already used on this sheet.
    const bottoms = sheet.placements.map((p) => { const s = byKey.get(p.src); return s ? { y: p.y, b: p.y + p.w / s.aspect, x: p.x } : null; }).filter(Boolean);
    const lastRowTop = bottoms.length ? Math.max(...bottoms.map((b) => b.y)) : null;
    const inLastRow = bottoms.filter((b) => Math.abs(b.y - lastRowTop) < 0.5);
    let x = margin, y = margin;
    if (bottoms.length) {
      if (inLastRow.length === 1 && inLastRow[0].x < size.w / 2 - 1) { x = margin + colW + gap; y = lastRowTop; }
      else y = Math.max(...bottoms.map((b) => b.b)) + gap;
    }
    if (y + h > size.h - margin && sheet.placements.length) {
      sheet = newSheet(); sheets.push(sheet); x = margin; y = margin;
    }
    sheet.placements.push(clampPlacement({ id: newPlacementId(), src: src.key, x, y, w: colW }, src.aspect, sheetMm(paper, sheet.orientation)));
  }
  return { ...free, sheets, known: [...free.known, ...fresh.map((s) => s.key)] };
}

// Drops placements whose piece was removed (file removed or page switched off),
// keeps every placement on its sheet, and drops empty extra sheets.
export function tidyFree(free, sources, paper) {
  const byKey = new Map(sources.map((s) => [s.key, s]));
  const sheets = free.sheets.map((s) => ({
    ...s,
    placements: s.placements.filter((p) => byKey.has(p.src)).map((p) => clampPlacement(p, placeAspect(byKey.get(p.src), p), sheetMm(paper, s.orientation))),
  }));
  const kept = sheets.filter((s, i) => s.placements.length || (i === 0 && sheets.every((x) => !x.placements.length)));
  return { ...free, sheets: kept.length ? kept : [newSheet()], known: free.known.filter((k) => byKey.has(k)) };
}

// Pieces that aren't on any sheet (so won't print).
export function unplaced(free, sources) {
  const placed = new Set(free.sheets.flatMap((s) => s.placements.map((p) => p.src)));
  return sources.filter((s) => !placed.has(s.key));
}

// ---------- Quick layouts (the customer can still move things afterwards) ----------

const chunk = (arr, n) => Array.from({ length: Math.ceil(arr.length / n) }, (_, i) => arr.slice(i * n, i * n + n));

// 1, 2, 4 or 6 per sheet.
export function perSheet(sources, paper, n) {
  const known = sources.map((s) => s.key);
  if (n === 1) {
    const sheets = sources.map((src) => {
      const orientation = isWide(src) ? "landscape" : "portrait";
      const size = sheetMm(paper, orientation);
      const m = src.kind === "image" ? PHOTO_MARGIN : 0;
      return { orientation, placements: [fitIn(src, { x: m, y: m, w: size.w - 2 * m, h: size.h - 2 * m })] };
    });
    return { sheets: sheets.length ? sheets : [newSheet()], known };
  }
  const [cols, rows, orientation] = { 2: [2, 1, "landscape"], 4: [2, 2, "portrait"], 6: [2, 3, "portrait"] }[n];
  const size = sheetMm(paper, orientation);
  const margin = 6, gap = 4;
  const cw = (size.w - 2 * margin - (cols - 1) * gap) / cols, ch = (size.h - 2 * margin - (rows - 1) * gap) / rows;
  const sheets = chunk(sources, n).map((group) => ({
    orientation,
    placements: group.map((src, i) => fitIn(src, { x: margin + (i % cols) * (cw + gap), y: margin + Math.floor(i / cols) * (ch + gap), w: cw, h: ch })),
  }));
  return { sheets: sheets.length ? sheets : [newSheet()], known };
}

// ID card copy: front and back at real card size (85.6 × 54 mm), two per sheet.
export const CARD_MM = 85.6;
export function idCards(sources, paper) {
  const size = sheetMm(paper, "portrait");
  const sheets = chunk(sources, 2).map((pair) => ({
    orientation: "portrait",
    placements: pair.map((src, i) => {
      const w = src.aspect >= 1 ? CARD_MM : CARD_MM * src.aspect; // long side = card length
      return { id: newPlacementId(), src: src.key, x: (size.w - w) / 2, y: 30 + i * (54 + 12), w };
    }),
  }));
  return { sheets: sheets.length ? sheets : [newSheet()], known: sources.map((s) => s.key) };
}

// Fills one sheet with copies of a piece at the given width (mm), 2 mm apart, centred.
export function fillCopies(sheet, src, w, paper, r = 0) {
  const size = sheetMm(paper, sheet.orientation);
  const h = w / placeAspect(src, { r }), gap = 2, margin = 5;
  const cols = Math.max(1, Math.floor((size.w - 2 * margin + gap) / (w + gap)));
  const rows = Math.max(1, Math.floor((size.h - 2 * margin + gap) / (h + gap)));
  const ox = (size.w - cols * w - (cols - 1) * gap) / 2, oy = (size.h - rows * h - (rows - 1) * gap) / 2;
  const placements = [];
  for (let row = 0; row < rows; row++) for (let c = 0; c < cols; c++) placements.push({ id: newPlacementId(), src: src.key, x: ox + c * (w + gap), y: oy + row * (h + gap), w, r });
  return { ...sheet, placements };
}

// Passport photo: 35 × 45 mm. The width that fits a piece inside that box.
export const passportWidth = (src) => Math.min(35, 45 * src.aspect);

// Which file a sheet belongs to: the file of its first piece. All photos count
// as one set, "photos"; a PDF or Word file is its item id. null: nothing on it.
export const groupKeyOf = (item) => (item.kind === "image" ? "photos" : String(item.id));
export function sheetOwner(sheet, byKey) {
  const first = sheet.placements.find((p) => byKey.has(p.src));
  return first ? groupKeyOf(byKey.get(first.src).item) : null;
}

// One file's layout: its pages 1, 2 or 4 to a sheet, put where its sheets were.
export function layoutFile(free, sources, key, n, paper) {
  const byKey = new Map(sources.map((s) => [s.key, s]));
  const mine = sources.filter((s) => groupKeyOf(s.item) === key);
  if (!mine.length) return free;
  const kept = free.sheets.filter((sh) => sheetOwner(sh, byKey) !== null);
  const at = kept.findIndex((sh) => sheetOwner(sh, byKey) === key);
  const others = kept.filter((sh) => sheetOwner(sh, byKey) !== key);
  const pos = at < 0 ? others.length : kept.slice(0, at).filter((sh) => sheetOwner(sh, byKey) !== key).length;
  others.splice(pos, 0, ...perSheet(mine, paper, n).sheets);
  return { ...free, sheets: others, known: [...new Set([...free.known, ...mine.map((s) => s.key)])] };
}

// ---------- Double-sided: start each file on a new sheet ----------
// Printed double-sided, a file with an odd number of pages would leave its last
// page's back for the next file's first page. A blank back page after such a
// file makes the next one start on a fresh sheet. Sheets belong to the file of
// their first piece; all photo sheets count as one set (no blanks between photos).
// With more than one copy, an odd total gets a blank at the very end too, so the
// next copy also starts on a fresh sheet.
// Returns { after: Set of sheet numbers (0-based, among non-empty sheets) to put
// a blank page after, breaks: files that would need one, blanks: how many added }.
export function backBlanks(free, sources, { between = true, copies = 1 } = {}) {
  const byKey = new Map(sources.map((s) => [s.key, s]));
  const sheets = (free?.sheets ?? []).filter((sh) => sh.placements.some((p) => byKey.has(p.src)));
  const owner = (sh) => sheetOwner(sh, byKey);
  const odd = [];
  let run = 0;
  sheets.forEach((sh, i) => {
    run++;
    const last = i === sheets.length - 1;
    if (!last && owner(sheets[i + 1]) === owner(sh)) return;
    if (!last && run % 2) odd.push(i);
    run = 0;
  });
  const after = between ? [...odd] : [];
  if (copies > 1 && (sheets.length + after.length) % 2) after.push(sheets.length - 1);
  return { after: new Set(after), breaks: odd.length, blanks: after.length };
}
