import * as pdfjs from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";

// Reads PDFs for previews: how many pages, and small pictures of each page.
pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

export async function openPdf(bytes) {
  // pdf.js takes ownership of the buffer it is given, so hand it a copy.
  return pdfjs.getDocument({ data: bytes.slice(0), isEvalSupported: false }).promise;
}

// A picture of one page, about `width` pixels wide, as a canvas.
async function pageCanvas(pdf, pageNumber, width = 220, extraRotate = 0) {
  const page = await pdf.getPage(pageNumber);
  const base = page.getViewport({ scale: 1, rotation: (page.rotate + extraRotate) % 360 });
  const viewport = page.getViewport({ scale: width / base.width, rotation: (page.rotate + extraRotate) % 360 });
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(viewport.width);
  canvas.height = Math.round(viewport.height);
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: ctx, viewport }).promise;
  return canvas;
}

export async function pageImage(pdf, pageNumber, width = 220, extraRotate = 0) {
  return (await pageCanvas(pdf, pageNumber, width, extraRotate)).toDataURL("image/jpeg", 0.8);
}

// Small pictures of the pages, plus which ones look blank (check(canvas) → true).
export async function pdfThumbnails(bytes, width = 220, max = 60, check = null) {
  const pdf = await openPdf(bytes);
  const out = [];
  const flagged = [];
  for (let n = 1; n <= Math.min(pdf.numPages, max); n++) {
    const canvas = await pageCanvas(pdf, n, width);
    if (check && check(canvas)) flagged.push(n - 1);
    out.push(canvas.toDataURL("image/jpeg", 0.8));
  }
  await pdf.destroy();
  if (check) out.flagged = flagged;
  return out;
}
