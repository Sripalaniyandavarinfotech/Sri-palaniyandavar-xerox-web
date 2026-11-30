import { warpedSize, warpedSource } from "./pageEdges";

// Photo processing on the customer's phone, with plain canvas pixel work so it
// behaves the same in every browser (Safari included).
//
// Edits: rotate (quarter turns, clockwise), straighten (−15…15°), crop (0–1
// box on the rotated photo), brightness and contrast (−100…100), and a look:
// "original", "bw" (grey) or "scan" (grey with a white background and dark
// text, like a photocopy of a paper). corners: null, or the four corners of a
// document in the photo, which is then flattened into a square page first
// (see pageEdges.js).

export const DEFAULT_EDITS = { rotate: 0, straighten: 0, crop: { x: 0, y: 0, w: 1, h: 1 }, brightness: 0, contrast: 0, look: "original", corners: null };

export async function loadBitmap(file) {
  if ("createImageBitmap" in window) {
    try { return await createImageBitmap(file, { imageOrientation: "from-image" }); } catch { /* fall back below */ }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = "async";
    img.src = url;
    await img.decode();
    return img;
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

const dims = (src) => ({ w: src.width ?? src.naturalWidth, h: src.height ?? src.naturalHeight });

// Rotated + straightened photo, scaled so its long side is at most maxSide.
// Straightening zooms in just enough that no blank corners show.
export function rotatedCanvas(original, edits, maxSide) {
  const src = edits.corners ? warpedSource(original, edits.corners, maxSide) : original;
  const { w: sw, h: sh } = dims(src);
  const scale = Math.min(1, maxSide / Math.max(sw, sh));
  const w = Math.round(sw * scale), h = Math.round(sh * scale);
  const quarter = ((edits.rotate % 360) + 360) % 360;
  const swap = quarter === 90 || quarter === 270;
  const cw = swap ? h : w, ch = swap ? w : h;
  const canvas = document.createElement("canvas");
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, cw, ch);
  const a = (edits.straighten * Math.PI) / 180;
  const cover = Math.abs(a) > 0 ? Math.cos(Math.abs(a)) + Math.sin(Math.abs(a)) * (Math.max(cw, ch) / Math.min(cw, ch)) : 1;
  ctx.translate(cw / 2, ch / 2);
  ctx.rotate((quarter * Math.PI) / 180 + a);
  ctx.scale(cover, cover);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(src, -w / 2, -h / 2, w, h);
  return canvas;
}

// Brightness, contrast and look, applied to the pixels in place.
export function applyTone(canvas, { brightness, contrast, look }) {
  if (!brightness && !contrast && look === "original") return canvas;
  const ctx = canvas.getContext("2d");
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const d = img.data;
  const b = brightness * 1.28; // −128…128
  const c = (259 * (contrast * 1.28 + 255)) / (255 * (259 - contrast * 1.28));
  const tone = (v) => c * (v - 128) + 128 + b;
  for (let i = 0; i < d.length; i += 4) {
    let r = tone(d[i]), g = tone(d[i + 1]), bl = tone(d[i + 2]);
    if (look !== "original") {
      let y = 0.299 * r + 0.587 * g + 0.114 * bl;
      // Scan: paper turns white, ink turns dark, like a photocopy.
      if (look === "scan") y = ((y - 70) * 255) / (205 - 70);
      r = g = bl = y;
    }
    d[i] = r < 0 ? 0 : r > 255 ? 255 : r;
    d[i + 1] = g < 0 ? 0 : g > 255 ? 255 : g;
    d[i + 2] = bl < 0 ? 0 : bl > 255 ? 255 : bl;
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

// The finished photo: rotate, straighten, crop, tone. Optionally cut to an
// aspect ratio (width / height) from the centre, e.g. passport 35:45.
// Width ÷ height of the photo after turning and cropping (without drawing it).
export function editedAspect(src, edits) {
  const { w, h } = edits.corners ? warpedSize(src, edits.corners) : dims(src);
  const q = ((edits.rotate % 360) + 360) % 360;
  const swap = q === 90 || q === 270;
  return ((swap ? h : w) * edits.crop.w) / ((swap ? w : h) * edits.crop.h);
}

export function renderEdited(src, edits, { maxSide = 2400, aspect = null } = {}) {
  const rot = rotatedCanvas(src, edits, maxSide);
  const { x, y, w, h } = edits.crop;
  let cx = Math.round(x * rot.width), cy = Math.round(y * rot.height);
  let cw = Math.max(1, Math.round(w * rot.width)), ch = Math.max(1, Math.round(h * rot.height));
  if (aspect) {
    if (cw / ch > aspect) { const nw = Math.round(ch * aspect); cx += Math.round((cw - nw) / 2); cw = nw; }
    else { const nh = Math.round(cw / aspect); cy += Math.round((ch - nh) / 2); ch = nh; }
  }
  const out = document.createElement("canvas");
  out.width = cw;
  out.height = ch;
  out.getContext("2d").drawImage(rot, cx, cy, cw, ch, 0, 0, cw, ch);
  return applyTone(out, edits);
}

// Pixels across the finished photo as it goes into the print file (before
// any rotation of the photo on the sheet): used to warn when it's too small to
// print sharply at the size it's placed.
export function printPixelsWide(src, edits, maxSide = MAX_RENDER) {
  const base = edits.corners ? warpedSize(src, edits.corners) : dims(src);
  const scale = Math.min(1, maxSide / Math.max(base.w, base.h));
  const q = ((edits.rotate % 360) + 360) % 360;
  const w = (q === 90 || q === 270 ? base.h : base.w) * scale;
  return w * edits.crop.w;
}

// Largest picture we draw for printing (long side, pixels).
export const MAX_RENDER = 4000;

// True when the photo hasn't been changed in the editor at all.
export const isUnedited = (e) => !e.rotate && !e.straighten && !e.brightness && !e.contrast && e.look === "original" && !e.corners
  && e.crop.x === 0 && e.crop.y === 0 && e.crop.w === 1 && e.crop.h === 1;

// JPEG photos store which way up they are (EXIF orientation). The original file
// can only go straight into the PDF when it's already the right way up (1 or not set).
export function jpegUpright(bytes) {
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return false;
  let i = 2;
  while (i + 4 < bytes.length && bytes[i] === 0xff) {
    const marker = bytes[i + 1], len = (bytes[i + 2] << 8) | bytes[i + 3];
    if (marker === 0xe1 && String.fromCharCode(...bytes.slice(i + 4, i + 8)) === "Exif") {
      const t = i + 10, le = bytes[t] === 0x49;
      const u16 = (o) => (le ? bytes[t + o] | (bytes[t + o + 1] << 8) : (bytes[t + o] << 8) | bytes[t + o + 1]);
      const u32 = (o) => (le ? (bytes[t + o] | (bytes[t + o + 1] << 8) | (bytes[t + o + 2] << 16) | (bytes[t + o + 3] << 24)) : ((bytes[t + o] << 24) | (bytes[t + o + 1] << 16) | (bytes[t + o + 2] << 8) | bytes[t + o + 3])) >>> 0;
      const ifd = u32(4), n = u16(ifd);
      for (let k = 0; k < n; k++) {
        const e = ifd + 2 + k * 12;
        if (u16(e) === 0x0112) return u16(e + 8) === 1;
      }
      return true;
    }
    if (marker === 0xda) break; // image data starts: no orientation found
    i += 2 + len;
  }
  return true;
}

export const canvasToJpeg = (canvas, quality = 0.88) =>
  new Promise((resolve) => canvas.toBlob((b) => b.arrayBuffer().then((buf) => resolve(new Uint8Array(buf))), "image/jpeg", quality));
