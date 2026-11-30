// Straighten a photographed document
const QUAD = [[420, 170], [1230, 250], [1180, 1080], [330, 1010]].map(([x, y]) => [x / 1600, y / 1200]);
const dots = async () => {
  const box = await page.locator(".pe-box").boundingBox();
  const pts = [];
  for (const el of await page.locator(".pe-pt").all()) { const b = await el.boundingBox(); pts.push([(b.x + b.width / 2 - box.x) / box.width, (b.y + b.height / 2 - box.y) / box.height]); }
  return pts;
};
const near = (pts, want, tol = 0.04) => want.every(([x, y], i) => Math.hypot(pts[i][0] - x, pts[i][1] - y) < tol);
const previewInfo = () => page.evaluate(async () => {
  const img = document.querySelector(".pe-box img"); await img.decode();
  const c = document.createElement("canvas"); c.width = img.naturalWidth; c.height = img.naturalHeight;
  const g = c.getContext("2d"); g.drawImage(img, 0, 0);
  const at = (fx, fy) => { const d = g.getImageData(Math.round(fx * c.width), Math.round(fy * c.height), 1, 1).data; return (d[0] + d[1] + d[2]) / 3; };
  return { ratio: c.width / c.height, corners: [at(0.03, 0.03), at(0.97, 0.03), at(0.97, 0.97), at(0.03, 0.97)] };
});

for (const [w, h, tag] of [[1366, 900, "desktop"], [375, 812, "phone"]]) {
  await page.setViewportSize({ width: w, height: h });
  await page.goto(base + "/print");
  await page.getByText("Add your files").waitFor();
  await page.locator('input[type=file][multiple]').setInputFiles(fx + "doc-photo.jpg");
  await page.waitForFunction(() => document.querySelectorAll(".pr-files li").length === 1, null, { timeout: 15000 });
  await page.getByRole("button", { name: "Edit" }).click();
  await page.getByRole("dialog", { name: "Edit photo" }).waitFor();
  await page.waitForTimeout(300);
  const before = await previewInfo();
  t(`${tag}: photo corners are the dark table before`, before.corners.every((v) => v < 110), before.corners.map(Math.round).join(","));
  await page.getByRole("button", { name: /Straighten document/ }).click();
  await page.locator(".pe-pt").first().waitFor();
  await page.waitForTimeout(300);
  t(`${tag}: says it found the page`, /Found the page/.test(await page.locator(".pe-note").textContent()));
  const pts = await dots();
  t(`${tag}: 4 dots on the paper's corners`, pts.length === 4 && near(pts, QUAD), pts.map((p) => p.map((v) => v.toFixed(2)).join("/")).join(" "));
  t(`${tag}: Done is paused while placing corners`, await page.getByRole("button", { name: "Done" }).isDisabled());
  if (tag === "phone") await page.screenshot({ path: "test-results/screens/straighten-corners.png" });

  // drag one dot and back (checks dragging works)
  const d0 = await page.locator(".pe-pt").nth(0).boundingBox();
  await page.mouse.move(d0.x + d0.width / 2, d0.y + d0.height / 2); await page.mouse.down();
  await page.mouse.move(d0.x + d0.width / 2 + 30, d0.y + d0.height / 2 + 20, { steps: 5 }); await page.mouse.up();
  const moved = await dots();
  t(`${tag}: a dot can be dragged`, Math.hypot(moved[0][0] - pts[0][0], moved[0][1] - pts[0][1]) > 0.02);
  await page.mouse.move(d0.x + d0.width / 2 + 30, d0.y + d0.height / 2 + 20); await page.mouse.down();
  await page.mouse.move(d0.x + d0.width / 2, d0.y + d0.height / 2, { steps: 5 }); await page.mouse.up();

  await page.getByRole("button", { name: /Straighten page/ }).click();
  await page.waitForFunction(() => !document.querySelector(".pe-pt"), null, { timeout: 5000 });
  await page.waitForTimeout(500);
  const after = await previewInfo();
  t(`${tag}: page fills the picture after straightening (corners are paper)`, after.corners.every((v) => v > 170), after.corners.map(Math.round).join(","));
  t(`${tag}: flattened page has the paper's shape`, Math.abs(after.ratio - 850 / 845) < 0.06, after.ratio.toFixed(3));
  t(`${tag}: 'Undo page fix' offered`, await page.getByRole("button", { name: "Undo page fix" }).isVisible());
  await page.getByRole("button", { name: "Make it look scanned" }).click();
  t(`${tag}: one tap to scan look`, (await page.getByRole("radio", { name: /Scan/ }).getAttribute("aria-checked")) === "true");
  if (tag === "phone") { await page.waitForTimeout(400); await page.screenshot({ path: "test-results/screens/straighten-done.png" }); }

  // Turning keeps the page fix; the corners show turned too
  await page.getByRole("button", { name: "Turn right" }).click();
  await page.waitForTimeout(400);
  const turned = await previewInfo();
  t(`${tag}: still straight after turning`, turned.corners.every((v) => v > 170) && Math.abs(turned.ratio - 845 / 850) < 0.06, turned.ratio.toFixed(3));
  await page.getByRole("button", { name: /Adjust page corners/ }).click();
  await page.locator(".pe-pt").first().waitFor(); await page.waitForTimeout(300);
  const rot = QUAD.map(([x, y]) => [1 - y, x]);
  const tp = await dots();
  t(`${tag}: corners shown on the turned photo`, near(tp, rot), tp.map((p) => p.map((v) => v.toFixed(2)).join("/")).join(" "));
  await page.locator(".pe-page-tools").getByRole("button", { name: "Cancel" }).click();
  await page.getByRole("button", { name: "Turn left" }).click();

  await page.getByRole("button", { name: "Done" }).click();
  await page.waitForFunction(() => document.querySelectorAll(".pr-previews img").length === 1, null, { timeout: 15000 });
  await page.waitForTimeout(600);
  const pdfShape = await page.evaluate(async () => { const i = document.querySelector(".pr-previews img"); await i.decode(); return i.naturalWidth / i.naturalHeight; });
  t(`${tag}: print preview ready (A4, sideways for a square page)`, Math.abs(pdfShape - 297 / 210) < 0.03, pdfShape.toFixed(3));
  if (tag === "desktop") {
    const job = await sendJob("Straight Test");
    const pages = await measure(M.files.get(`jobs/${job.id}/print.pdf`));
    t("desktop: job sent with the straightened photo", job.uploaded && pages.length === 1, JSON.stringify(pages));
  }
  if (tag === "phone") t("phone: no sideways scroll", await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
}

// Undo returns the full photo
await page.getByRole("button", { name: "Edit" }).click();
await page.getByRole("dialog", { name: "Edit photo" }).waitFor();
await page.getByRole("button", { name: "Undo page fix" }).click();
await page.waitForTimeout(500);
const undone = await previewInfo();
t("Undo page fix brings back the whole photo", Math.abs(undone.ratio - 4 / 3) < 0.03 && undone.corners[0] < 110, undone.ratio.toFixed(3));
t("No JavaScript errors", errors.length === 0, errors.slice(0, 2).join(" | "));
