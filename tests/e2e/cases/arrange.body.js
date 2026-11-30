const box = async (sel) => page.locator(sel).boundingBox();
const items = () => page.locator(".fa-item");
const sizeLabel = () => page.locator(".fa-label b").textContent();

await page.setViewportSize({ width: 1366, height: 900 });
await page.goto(base + "/print");
await page.getByText("Add your files").waitFor();
await page.locator('input[type=file][multiple]').setInputFiles([fx + "id-front.jpg", fx + "photo.jpg"]);
await page.waitForFunction(() => document.querySelectorAll(".pr-files li").length === 2, null, { timeout: 15000 });
await page.getByRole("radio", { name: /Arrange yourself/ }).click();
await page.getByRole("dialog", { name: "Arrange photos on the sheet" }).waitFor({ timeout: 5000 });
t("Choosing 'Arrange yourself' opens the sheet", true);
await page.waitForTimeout(300);
t("Both photos already placed on sheet 1", (await items().count()) === 2);
const sheet = await box(".fa-sheet");
t("Sheet is A4 shape (upright)", Math.abs(sheet.height / sheet.width - 297 / 210) < 0.02, `${Math.round(sheet.width)}×${Math.round(sheet.height)}`);

// move by dragging
const b0 = await items().nth(0).boundingBox();
await page.mouse.move(b0.x + b0.width / 2, b0.y + b0.height / 2); await page.mouse.down();
await page.mouse.move(b0.x + b0.width / 2 + 60, b0.y + b0.height / 2 + 90, { steps: 8 }); await page.mouse.up();
const movedItem = page.locator(".fa-item.is-on");
const b1 = await movedItem.boundingBox();
t("Dragging a photo moves it", Math.abs(b1.x - b0.x - 60) < 3 && Math.abs(b1.y - b0.y - 90) < 3, `moved ${Math.round(b1.x - b0.x)}, ${Math.round(b1.y - b0.y)}`);
// resize from the bottom-right corner
const ratioBefore = b1.width / b1.height;
const br = await movedItem.locator(".fa-br").boundingBox();
await page.mouse.move(br.x + br.width / 2, br.y + br.height / 2); await page.mouse.down();
await page.mouse.move(br.x + br.width / 2 + 70, br.y + br.height / 2 + 10, { steps: 8 }); await page.mouse.up();
const b2 = await movedItem.boundingBox();
t("Dragging a corner makes it bigger", b2.width > b1.width + 50);
t("Resizing keeps the photo's shape", Math.abs(b2.width / b2.height - ratioBefore) < 0.03);
// shrink from top-left
const tl = await movedItem.locator(".fa-tl").boundingBox();
await page.mouse.move(tl.x + tl.width / 2, tl.y + tl.height / 2); await page.mouse.down();
await page.mouse.move(tl.x + tl.width / 2 + 40, tl.y + tl.height / 2 + 40, { steps: 8 }); await page.mouse.up();
const b3 = await movedItem.boundingBox();
t("Top-left corner shrinks it, bottom-right stays put", b3.width < b2.width && Math.abs((b3.x + b3.width) - (b2.x + b2.width)) < 3 && Math.abs((b3.y + b3.height) - (b2.y + b2.height)) < 3);
// can't drag off the sheet
await page.mouse.move(b3.x + 10, b3.y + 10); await page.mouse.down(); await page.mouse.move(b3.x - 900, b3.y - 900, { steps: 6 }); await page.mouse.up();
const b4 = await movedItem.boundingBox();
const s2 = await box(".fa-sheet");
t("Photos can't be dragged off the sheet", Math.abs(b4.x - s2.x) < 2 && Math.abs(b4.y - s2.y) < 2);
// size presets
await page.getByRole("button", { name: /^ID card/ }).click();
t("'ID card' size = 8.6 cm wide", (await sizeLabel()).startsWith("8.6 ×"), await sizeLabel());
// arrow key nudge 1 mm
const before = await movedItem.boundingBox();
await page.keyboard.press("ArrowRight"); await page.keyboard.press("ArrowRight");
const after = await movedItem.boundingBox();
const mmPx = (await box(".fa-sheet")).width / 210;
t("Arrow keys nudge by 1 mm", Math.abs(after.x - before.x - 2 * mmPx) < 1.5, `${(after.x - before.x).toFixed(1)}px for 2 mm (${(2 * mmPx).toFixed(1)}px)`);
// add from tray, copy, remove
await page.getByRole("button", { name: /Add photo\.jpg to sheet 1/ }).click();
t("Tapping a photo below adds it again", (await items().count()) === 3);
await page.getByRole("button", { name: "+ Copy" }).click();
t("+ Copy duplicates the selected photo", (await items().count()) === 4);
await page.getByRole("button", { name: "Remove from sheet" }).click();
t("Remove takes it off the sheet", (await items().count()) === 3);
await page.screenshot({ path: "test-results/screens/arrange-desktop.png" });
// second sheet + sideways
await page.getByRole("button", { name: "+ Sheet" }).click();
t("+ Sheet adds an empty sheet 2", (await items().count()) === 0 && (await page.getByRole("tab", { name: /Sheet 2/ }).getAttribute("aria-selected")) === "true");
await page.getByRole("button", { name: /Add id-front\.jpg to sheet 2/ }).click();
await page.getByRole("radio", { name: /Sideways/ }).click();
const s3 = await box(".fa-sheet");
t("Sideways turns the sheet landscape", Math.abs(s3.width / s3.height - 297 / 210) < 0.02);
await page.getByRole("button", { name: "Done" }).click();
await page.waitForFunction(() => document.querySelectorAll(".pr-previews img").length === 2, null, { timeout: 15000 });
t("Preview shows 2 sheets", (await page.locator(".pr-previews img").count()) === 2);
t("Price follows the sheets (2 × ₹3)", (await page.locator(".pr-total strong").textContent()) === "₹6");
await page.screenshot({ path: "test-results/screens/arrange-preview.png", fullPage: true });

const job = await sendJob("Arrange Test");
const bytes = M.files.get(`jobs/${job.id}/print.pdf`);
t("PDF: 2 landscape A4 sheets", JSON.stringify(await measure(bytes)) === "[[842,595],[842,595]]", JSON.stringify(await measure(bytes)));
const draws = await page.evaluate(new Function("b64", `return (async () => { ${pdfLib}
  const doc = await lib.PDFDocument.load(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)));
  return doc.getPages().map((pg) => { const c = pg.node.Contents(); const refs = c.asArray ? c.asArray() : [c];
    let text = ""; for (const r of refs) { const s = doc.context.lookup(r); text += new TextDecoder().decode(lib.decodePDFRawStream(s).decode()); }
    return [...text.matchAll(/([\\d.]+) 0 0 ([\\d.]+) [\\d.-]+ [\\d.-]+ cm/g)].map((m) => [Math.round(+m[1]), Math.round(+m[2])]); }); })();`), Buffer.from(bytes).toString("base64"));
t("Sheet 1 has 3 photos, sheet 2 has 1", draws[0].length === 3 && draws[1].length === 1, JSON.stringify(draws));
t("ID-card-sized photo printed 85.6 mm wide (243 pt)", draws[0].some(([w]) => Math.abs(w - 243) <= 2));
t("Job saved with layout 'free', 2 pages", job.layout === "free" && job.pages === 2);

// PDF-only can't use it
await page.getByRole("button", { name: "Print something else" }).click();
await page.locator('input[type=file][multiple]').setInputFiles(fx + "sample.pdf");
await page.waitForFunction(() => document.querySelectorAll(".pr-files li").length === 1, null, { timeout: 15000 });
t("'Arrange yourself' off when there are no photos", await page.getByRole("radio", { name: /Arrange yourself/ }).isDisabled());

// phone
await page.setViewportSize({ width: 375, height: 812 });
await page.goto(base + "/print");
await page.locator('input[type=file][multiple]').setInputFiles([fx + "id-front.jpg", fx + "id-back.jpg"]);
await page.waitForFunction(() => document.querySelectorAll(".pr-files li").length === 2, null, { timeout: 15000 });
await page.getByRole("radio", { name: /Arrange yourself/ }).click();
await page.getByRole("dialog", { name: "Arrange photos on the sheet" }).waitFor();
await page.waitForTimeout(300);
const ps = await box(".fa-sheet");
t("Phone: whole sheet visible above the tools", ps.y >= 0 && ps.y + ps.height <= (await box(".fa-tools")).y + 1, `sheet ${Math.round(ps.width)}×${Math.round(ps.height)}`);
const pb = await items().nth(1).boundingBox();
await page.mouse.move(pb.x + pb.width / 2, pb.y + pb.height / 2); await page.mouse.down(); await page.mouse.move(pb.x + pb.width / 2 - 30, pb.y + pb.height / 2 + 40, { steps: 6 }); await page.mouse.up();
const handlesOk = await page.evaluate(() => ["tl", "tr", "bl", "br"].every((k) => { const el = document.querySelector(`.fa-item.is-on .fa-${k}`); if (!el) return false; const r = el.getBoundingClientRect(); const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return top === el; }));
t("Phone: all 4 resize handles can be grabbed", handlesOk);
t("Phone: no sideways scroll", await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
await page.screenshot({ path: "test-results/screens/arrange-phone.png" });
t("No JavaScript errors", errors.length === 0, errors.slice(0, 2).join(" | "));
