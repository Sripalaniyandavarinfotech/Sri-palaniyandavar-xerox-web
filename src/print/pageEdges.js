// "Straighten page" for photos of documents, like a scanner app: find the
// sheet of paper in the photo, then stretch its four corners out to a flat,
// square page.
//
// Corners are [topLeft, topRight, bottomRight, bottomLeft], each { x, y } from
// 0 to 1 on the original photo (before any turning).

const dims = (src) => ({ w: src.width ?? src.naturalWidth, h: src.height ?? src.naturalHeight });

// Corners a little inside the photo's edges: the starting point when the page
// can't be found, so the customer can drag them.
export const DEFAULT_CORNERS = [{ x: 0.08, y: 0.08 }, { x: 0.92, y: 0.08 }, { x: 0.92, y: 0.92 }, { x: 0.08, y: 0.92 }];

// Puts four points in the order top-left, top-right, bottom-right, bottom-left,
// whichever order they were dragged into.
export function orderCorners(pts) {
  const cx = pts.reduce((s, p) => s + p.x, 0) / 4, cy = pts.reduce((s, p) => s + p.y, 0) / 4;
  const around = [...pts].sort((a, b) => Math.atan2(a.y - cy, a.x - cx) - Math.atan2(b.y - cy, b.x - cx));
  // Sorted clockwise on screen (y points down), starting anywhere: rotate so top-left is first.
  let first = 0;
  around.forEach((p, i) => { if (p.x + p.y < around[first].x + around[first].y) first = i; });
  return [...around.slice(first), ...around.slice(0, first)];
}

// Looks for the sheet of paper: the largest bright area in the photo. Returns
// { corners, found }. When nothing sensible is found, the default corners come back.
export function detectPage(src) {
  const { w: sw, h: sh } = dims(src);
  const scale = Math.min(1, 360 / Math.max(sw, sh));
  const w = Math.max(8, Math.round(sw * scale)), h = Math.max(8, Math.round(sh * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(src, 0, 0, w, h);
  const px = ctx.getImageData(0, 0, w, h).data;
  const n = w * h;
  const gray = new Uint8Array(n);
  const hist = new Array(256).fill(0);
  for (let i = 0; i < n; i++) {
    const g = (px[i * 4] * 77 + px[i * 4 + 1] * 150 + px[i * 4 + 2] * 29) >> 8;
    gray[i] = g;
    hist[g]++;
  }

  // Otsu: the brightness that best splits paper from background.
  let sum = 0;
  for (let i = 0; i < 256; i++) sum += i * hist[i];
  let sumB = 0, wB = 0, best = 0, threshold = 128;
  for (let t = 0; t < 256; t++) {
    wB += hist[t];
    if (!wB) continue;
    const wF = n - wB;
    if (!wF) break;
    sumB += t * hist[t];
    const mB = sumB / wB, mF = (sum - sumB) / wF;
    const between = wB * wF * (mB - mF) ** 2;
    if (between > best) { best = between; threshold = t; }
  }

  // Largest connected bright area.
  const label = new Int32Array(n);
  const stack = new Int32Array(n);
  let bestLabel = 0, bestSize = 0, next = 1;
  for (let start = 0; start < n; start++) {
    if (label[start] || gray[start] <= threshold) continue;
    let top = 0, size = 0;
    stack[top++] = start;
    label[start] = next;
    while (top) {
      const i = stack[--top];
      size++;
      const x = i % w;
      const around = [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w];
      for (const j of around) {
        if (j >= 0 && j < n && !label[j] && gray[j] > threshold) { label[j] = next; stack[top++] = j; }
      }
    }
    if (size > bestSize) { bestSize = size; bestLabel = next; }
    next++;
  }
  const share = bestSize / n;
  if (share < 0.12 || share > 0.97) return { corners: DEFAULT_CORNERS, found: false };

  // The area's corners: the points furthest towards each corner of the photo.
  const ext = { tl: [Infinity, 0], tr: [-Infinity, 0], br: [-Infinity, 0], bl: [Infinity, 0] };
  for (let i = 0; i < n; i++) {
    if (label[i] !== bestLabel) continue;
    const x = i % w, y = (i - x) / w;
    if (x + y < ext.tl[0]) ext.tl = [x + y, i];
    if (x - y > ext.tr[0]) ext.tr = [x - y, i];
    if (x + y > ext.br[0]) ext.br = [x + y, i];
    if (x - y < ext.bl[0]) ext.bl = [x - y, i];
  }
  const pt = (i) => ({ x: ((i % w) + 0.5) / w, y: (Math.floor(i / w) + 0.5) / h });
  const corners = [pt(ext.tl[1]), pt(ext.tr[1]), pt(ext.br[1]), pt(ext.bl[1])];
  // A sliver or a triangle isn't a page.
  const area = Math.abs(corners.reduce((s, p, i) => { const q = corners[(i + 1) % 4]; return s + p.x * q.y - q.x * p.y; }, 0)) / 2;
  if (area < 0.1) return { corners: DEFAULT_CORNERS, found: false };
  return { corners, found: true };
}

// Size in pixels of the flattened page, on the original photo's scale.
export function warpedSize(src, corners) {
  const { w, h } = dims(src);
  const [tl, tr, br, bl] = orderCorners(corners).map((p) => ({ x: p.x * w, y: p.y * h }));
  const len = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  return { w: Math.max(1, Math.max(len(tl, tr), len(bl, br))), h: Math.max(1, Math.max(len(tl, bl), len(tr, br))) };
}

// The 3×3 perspective map from the flat page (0…W, 0…H) to the four points in
// the photo, solved as 8 equations.
function homography(W, H, [tl, tr, br, bl]) {
  const pairs = [[0, 0, tl], [W, 0, tr], [W, H, br], [0, H, bl]];
  const A = [];
  for (const [x, y, p] of pairs) {
    A.push([x, y, 1, 0, 0, 0, -p.x * x, -p.x * y, p.x]);
    A.push([0, 0, 0, x, y, 1, -p.y * x, -p.y * y, p.y]);
  }
  for (let c = 0; c < 8; c++) {
    let piv = c;
    for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[piv][c])) piv = r;
    [A[c], A[piv]] = [A[piv], A[c]];
    for (let r = 0; r < 8; r++) {
      if (r === c) continue;
      const f = A[r][c] / A[c][c];
      for (let k = c; k < 9; k++) A[r][k] -= f * A[c][k];
    }
  }
  return A.map((row, i) => row[8] / row[i]);
}

// Flattens the page. The result's long side is at most maxSide.
export function warpPage(src, corners, maxSide = 2400) {
  const { w: sw, h: sh } = dims(src);
  const size = warpedSize(src, corners);
  const outScale = Math.min(1, maxSide / Math.max(size.w, size.h));
  const W = Math.max(1, Math.round(size.w * outScale)), H = Math.max(1, Math.round(size.h * outScale));

  // Read the photo at a little more than the output's detail, not at full camera size.
  const inScale = Math.min(1, (Math.max(W, H) * 1.25) / Math.max(size.w, size.h));
  const iw = Math.max(1, Math.round(sw * inScale)), ih = Math.max(1, Math.round(sh * inScale));
  const inCanvas = document.createElement("canvas");
  inCanvas.width = iw;
  inCanvas.height = ih;
  const inCtx = inCanvas.getContext("2d", { willReadFrequently: true });
  inCtx.imageSmoothingQuality = "high";
  inCtx.drawImage(src, 0, 0, iw, ih);
  const inPx = inCtx.getImageData(0, 0, iw, ih).data;

  const quad = orderCorners(corners).map((p) => ({ x: p.x * iw - 0.5, y: p.y * ih - 0.5 }));
  const [a, b, c, d, e, f, g, hh] = homography(W, H, quad);
  const out = document.createElement("canvas");
  out.width = W;
  out.height = H;
  const outCtx = out.getContext("2d");
  const img = outCtx.createImageData(W, H);
  const o = img.data;
  const maxX = iw - 1, maxY = ih - 1;
  for (let y = 0; y < H; y++) {
    const yy = y + 0.5;
    for (let x = 0; x < W; x++) {
      const xx = x + 0.5;
      const z = g * xx + hh * yy + 1;
      let u = (a * xx + b * yy + c) / z, v = (d * xx + e * yy + f) / z;
      u = u < 0 ? 0 : u > maxX ? maxX : u;
      v = v < 0 ? 0 : v > maxY ? maxY : v;
      const x0 = u | 0, y0 = v | 0;
      const x1 = x0 < maxX ? x0 + 1 : x0, y1 = y0 < maxY ? y0 + 1 : y0;
      const fx = u - x0, fy = v - y0;
      const i00 = (y0 * iw + x0) * 4, i10 = (y0 * iw + x1) * 4, i01 = (y1 * iw + x0) * 4, i11 = (y1 * iw + x1) * 4;
      const k = (y * W + x) * 4;
      for (let ch = 0; ch < 3; ch++) {
        const top = inPx[i00 + ch] + (inPx[i10 + ch] - inPx[i00 + ch]) * fx;
        const bot = inPx[i01 + ch] + (inPx[i11 + ch] - inPx[i01 + ch]) * fx;
        o[k + ch] = top + (bot - top) * fy;
      }
      o[k + 3] = 255;
    }
  }
  outCtx.putImageData(img, 0, 0);
  return out;
}

// Flattened pages are kept for the photo while it's being edited, so moving a
// slider doesn't flatten the page again.
const cache = new WeakMap();
export function warpedSource(src, corners, maxSide) {
  const key = `${maxSide}|${corners.map((p) => `${p.x.toFixed(4)},${p.y.toFixed(4)}`).join(";")}`;
  let m = cache.get(src);
  if (!m) { m = new Map(); cache.set(src, m); }
  if (!m.has(key)) {
    if (m.size > 6) m.delete(m.keys().next().value);
    m.set(key, warpPage(src, corners, maxSide));
  }
  return m.get(key);
}
