import QRCode from "qrcode";

// The A4 counter poster ("Skip the queue. Print from your phone."), drawn at
// 300 dpi and saved as a one-page PDF. Same design as posters/print-qr-poster.html,
// but made here so the QR follows the chosen branch and the price is current.

const W_MM = 210, H_MM = 297;
const PX = 2480 / W_MM; // pixels per mm at 300 dpi
const C = { deep: "#073f45", peacock: "#0b5e66", marigold: "#f6a91b", soft: "#fff4dc", softLine: "#f1d38f", ink: "#13262a", muted: "#4b6166", paper: "#fffdf8", line: "#cfdcdc" };
const DISPLAY = '"Anek Tamil", "Mukta Malar", system-ui, sans-serif';
const BODY = '"Mukta Malar", system-ui, sans-serif';

const loadImage = (src) => new Promise((resolve) => {
  const img = new Image();
  img.onload = () => resolve(img);
  img.onerror = () => resolve(null);
  img.src = src;
});

function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

// Writes text that fits in maxW (mm): wraps to more lines when needed. Returns the y after it.
function textBlock(g, text, x, y, maxW, size, lineH, align = "left") {
  const words = text.split(" ");
  const lines = [];
  let line = "";
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (g.measureText(next).width / PX > maxW && line) { lines.push(line); line = w; } else line = next;
  }
  if (line) lines.push(line);
  g.textAlign = align;
  lines.forEach((l, i) => g.fillText(l, x * PX, (y + i * lineH) * PX));
  return y + lines.length * lineH;
}

/**
 * @param {{ url: string, branch: string, phone: string, address: string[], bwPrice?: number|null }} o
 * @returns {Promise<Uint8Array>} the poster as a PDF
 */
export async function makeQrPoster({ url, branch, phone, address, bwPrice }) {
  await Promise.all([`800 60px ${DISPLAY}`, `700 60px ${BODY}`, `500 60px ${BODY}`].map((f) => document.fonts?.load(f).catch(() => null)));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(W_MM * PX);
  canvas.height = Math.round(H_MM * PX);
  const g = canvas.getContext("2d");
  const mm = (v) => v * PX;
  const font = (weight, sizeMm, family = BODY) => { g.font = `${weight} ${mm(sizeMm)}px ${family}`; };

  // Paper
  g.fillStyle = C.paper;
  g.fillRect(0, 0, canvas.width, canvas.height);

  // Top band + marigold strip
  const bandH = 74;
  g.fillStyle = C.deep;
  g.fillRect(0, 0, canvas.width, mm(bandH));
  g.fillStyle = C.marigold;
  g.fillRect(0, mm(bandH), canvas.width, mm(6));

  // Logo + name
  const logo = await loadImage("/logo.webp");
  g.save();
  g.beginPath();
  g.arc(mm(22), mm(18), mm(8), 0, Math.PI * 2);
  g.fillStyle = "#fff";
  g.fill();
  g.clip();
  if (logo) g.drawImage(logo, mm(14), mm(10), mm(16), mm(16));
  g.restore();
  g.fillStyle = "#fff";
  g.textBaseline = "alphabetic";
  font(800, 7, DISPLAY); g.textAlign = "left";
  g.fillText("Sri Palaniyandavar Xerox", mm(34), mm(18));
  font(500, 4);
  g.globalAlpha = 0.85;
  g.fillText(`Xerox · Printing · Aadhaar · e-Sevai · ${branch}`, mm(34), mm(24.5));
  g.globalAlpha = 1;

  // "First in Palani" ribbon, top right
  font(800, 4.2, DISPLAY);
  const ribbon = "★ FIRST IN PALANI";
  const rw = g.measureText(ribbon).width / PX + 9;
  g.fillStyle = C.marigold;
  roundRect(g, mm(W_MM - 14 - rw), mm(11), mm(rw), mm(9), mm(4.5)); g.fill();
  g.fillStyle = C.deep; g.textAlign = "center";
  g.fillText(ribbon, mm(W_MM - 14 - rw / 2), mm(17.2));
  g.textAlign = "left"; g.fillStyle = "#fff";

  // Headline
  font(800, 14, DISPLAY);
  g.fillText("Skip the queue.", mm(14), mm(44));
  g.fillStyle = C.marigold;
  g.fillText("Print from your phone.", mm(14), mm(57));
  g.fillStyle = "#fff";
  font(700, 6.2);
  g.globalAlpha = 0.92;
  g.fillText("வரிசையில் நிற்க வேண்டாம் · போனிலிருந்தே பிரிண்ட்!", mm(14), mm(67.5));
  g.globalAlpha = 1;

  // QR card
  const qrSize = 62, pad = 5, cardW = qrSize + 2 * pad;
  const cardX = (W_MM - cardW) / 2, cardY = 92;
  g.fillStyle = C.marigold;
  roundRect(g, mm(cardX), mm(cardY + 2), mm(cardW), mm(cardW), mm(6)); g.fill();
  g.fillStyle = "#fff";
  roundRect(g, mm(cardX), mm(cardY), mm(cardW), mm(cardW), mm(6)); g.fill();
  g.lineWidth = mm(1.2); g.strokeStyle = C.deep; g.stroke();
  const qr = await loadImage(await QRCode.toDataURL(url, { width: Math.round(mm(qrSize)), margin: 0, errorCorrectionLevel: "H", color: { dark: C.deep, light: "#ffffff" } }));
  g.imageSmoothingEnabled = false;
  if (qr) g.drawImage(qr, mm(cardX + pad), mm(cardY + pad), mm(qrSize), mm(qrSize));
  g.imageSmoothingEnabled = true;

  let y = cardY + cardW + 11;
  g.fillStyle = C.deep;
  font(800, 7.5, DISPLAY); g.textAlign = "center";
  g.fillText("Scan with your phone camera", mm(W_MM / 2), mm(y));
  g.fillStyle = C.muted;
  font(700, 4.6);
  g.fillText("கேமராவில் ஸ்கேன் செய்யுங்கள்", mm(W_MM / 2), mm(y + 6.5));
  font(500, 3.6);
  g.fillText(url.replace(/^https:\/\//, ""), mm(W_MM / 2), mm(y + 12));

  // Three steps
  y += 19;
  const steps = [["Scan the QR", "No app, no login"], ["Choose your PDF or photo", "B&W or colour, copies, double-sided"], ["Show your token", "Collect at the counter"]];
  const gap = 4, boxW = (W_MM - 28 - 2 * gap) / 3, boxH = 37;
  steps.forEach(([title, sub], i) => {
    const x = 14 + i * (boxW + gap);
    g.fillStyle = "#fff";
    roundRect(g, mm(x), mm(y), mm(boxW), mm(boxH), mm(4)); g.fill();
    g.lineWidth = mm(0.5); g.strokeStyle = C.line; g.stroke();
    g.fillStyle = C.marigold;
    g.beginPath(); g.arc(mm(x + boxW / 2), mm(y + 8), mm(5), 0, Math.PI * 2); g.fill();
    g.fillStyle = C.deep; font(800, 5.5, DISPLAY); g.textAlign = "center";
    g.fillText(String(i + 1), mm(x + boxW / 2), mm(y + 10));
    g.fillStyle = C.ink; font(700, 4.6);
    const after = textBlock(g, title, x + boxW / 2, y + 19, boxW - 6, 4.6, 5.2, "center");
    g.fillStyle = C.muted; font(500, 3.5);
    textBlock(g, sub, x + boxW / 2, after + 0.5, boxW - 6, 3.5, 4.2, "center");
  });

  // Badges (chips), centred rows
  y += boxH + 6;
  const chips = ["📄 PDF, Word & photos", "🪪 ID card & passport photos", "🛡 Every file safety-checked", "💳 Pay by UPI or cash", "❄️ AC shop with seating", ...(bwPrice != null ? [`B&W A4 ₹${bwPrice} per sheet`] : []), "🗑 Files deleted after printing"];
  font(700, 3.9);
  const chipH = 8, chipGap = 2.5, maxRow = W_MM - 28;
  const widths = chips.map((c) => g.measureText(c).width / PX + 8);
  const rows = [[]];
  let rowW = 0;
  chips.forEach((c, i) => {
    if (rowW + widths[i] > maxRow && rows[rows.length - 1].length) { rows.push([]); rowW = 0; }
    rows[rows.length - 1].push(i);
    rowW += widths[i] + chipGap;
  });
  rows.forEach((row, r) => {
    const total = row.reduce((n, i) => n + widths[i], 0) + chipGap * (row.length - 1);
    let x = (W_MM - total) / 2;
    const cy = y + r * (chipH + chipGap);
    row.forEach((i) => {
      g.fillStyle = C.soft;
      roundRect(g, mm(x), mm(cy), mm(widths[i]), mm(chipH), mm(chipH / 2)); g.fill();
      g.lineWidth = mm(0.4); g.strokeStyle = C.softLine; g.stroke();
      g.fillStyle = C.ink; g.textAlign = "center";
      g.fillText(chips[i], mm(x + widths[i] / 2), mm(cy + 5.5));
      x += widths[i] + chipGap;
    });
  });

  // Footer
  const footH = 24;
  g.fillStyle = C.peacock;
  g.fillRect(0, mm(H_MM - footH), canvas.width, mm(footH));
  g.fillStyle = "#fff";
  g.textAlign = "left";
  font(800, 6, DISPLAY);
  g.fillText(`📞 ${phone}`, mm(14), mm(H_MM - footH + 10));
  font(500, 3.8);
  g.fillText("WhatsApp your file to the same number · Mon–Sat 10 am – 8 pm", mm(14), mm(H_MM - footH + 17));
  g.textAlign = "right";
  address.forEach((l, i) => g.fillText(l.replace(/,\s*$/, ""), mm(W_MM - 14), mm(H_MM - footH + 10 + i * 5.5)));

  // Into a one-page A4 PDF
  const { PDFDocument } = await import("pdf-lib");
  const doc = await PDFDocument.create();
  doc.setTitle(`QR poster – ${branch}`);
  const png = await doc.embedPng(await new Promise((r) => canvas.toBlob((b) => b.arrayBuffer().then(r), "image/png")));
  const page = doc.addPage([595.28, 841.89]);
  page.drawImage(png, { x: 0, y: 0, width: 595.28, height: 841.89 });
  return doc.save();
}
