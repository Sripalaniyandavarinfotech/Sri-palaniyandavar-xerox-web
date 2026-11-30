await page.goto(base + "/print");
await page.getByText("Add your files").waitFor();

// ---- Photo editor ----
await page.locator('input[type=file][multiple]').setInputFiles(fx + "photo.jpg");
await page.waitForFunction(() => document.querySelectorAll(".pr-previews img").length === 1, null, { timeout: 15000 });
t("Photo added with preview", (await page.locator(".pr-files li").count()) === 1);
const thumbBefore = await page.locator(".pr-files img").getAttribute("src");
await page.getByRole("button", { name: "Edit" }).click();
await page.getByRole("dialog", { name: "Edit photo" }).waitFor();
await page.waitForTimeout(400);
const br = await page.locator(".pe-br").boundingBox();
await page.mouse.move(br.x + 10, br.y + 10); await page.mouse.down(); await page.mouse.move(br.x - 80, br.y - 120, { steps: 6 }); await page.mouse.up();
const crop = await page.locator(".pe-crop").evaluate((el) => [el.style.width, el.style.height]);
t("Dragging the corner crops", parseFloat(crop[0]) < 100 && parseFloat(crop[1]) < 100, crop.join(" × "));
await page.getByRole("button", { name: "Turn right" }).click();
await page.getByRole("radio", { name: /Scan/ }).click();
await page.locator(".pe-slider", { hasText: "Straighten" }).locator("input").fill("5");
await page.waitForTimeout(500);
await page.screenshot({ path: "test-results/screens/photo-editor.png" });
await page.getByRole("button", { name: "Done" }).click();
await page.waitForTimeout(900);
t("Edits applied (thumbnail changed)", (await page.locator(".pr-files img").getAttribute("src")) !== thumbBefore);
const ed = await sendJob("Photo Test");
const edPages = await measure(M.files.get(`jobs/${ed.id}/print.pdf`));
t("Edited photo prints on A4 (portrait or turned)", ["[[595,842]]", "[[842,595]]"].includes(JSON.stringify(edPages)), JSON.stringify(edPages));

// ---- ID card copy ----
await page.getByRole("button", { name: "Print something else" }).click();
await page.getByText("Add your files").waitFor();
await page.locator('input[type=file][multiple]').setInputFiles([fx + "id-front.jpg", fx + "id-back.jpg"]);
await page.waitForFunction(() => document.querySelectorAll(".pr-files li").length === 2, null, { timeout: 15000 });
await page.getByRole("radio", { name: /ID card copy/ }).click();
await page.waitForFunction(() => document.querySelectorAll(".pr-previews img").length === 1, null, { timeout: 10000 });
t("ID card: front + back on ONE sheet", (await page.locator(".pr-previews img").count()) === 1);
await page.screenshot({ path: "test-results/screens/idcard-preview.png", fullPage: true });
const idJob = await sendJob();
const idBytes = M.files.get(`jobs/${idJob.id}/print.pdf`);
t("ID card PDF is A4 (595 × 842 pt)", JSON.stringify(await measure(idBytes)) === "[[595,842]]");
t("ID card job: 1 page, ₹3", idJob.layout === "idcard" && idJob.pages === 1 && idJob.price === 3);
const cards = await page.evaluate(new Function("b64", `return (async () => { ${pdfLib}
  const doc = await lib.PDFDocument.load(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)));
  const pg = doc.getPages()[0]; const c = pg.node.Contents(); const refs = c.asArray ? c.asArray() : [c];
  let text = ""; for (const r of refs) { const s = doc.context.lookup(r); text += new TextDecoder().decode(lib.decodePDFRawStream(s).decode()); }
  return [...text.matchAll(/([\\d.]+) 0 0 ([\\d.]+) [\\d.-]+ [\\d.-]+ cm/g)].map((m) => [Math.round(+m[1]), Math.round(+m[2])]); })();`), Buffer.from(idBytes).toString("base64"));
t("Each card at real size ≈ 243 × 153 pt (85.6 × 54 mm)", cards.filter(([w, h]) => Math.abs(w - 243) <= 2 && Math.abs(h - 153) <= 2).length === 2, JSON.stringify(cards));

// ---- Passport photos ----
await page.getByRole("button", { name: "Print something else" }).click();
await page.getByText("Add your files").waitFor();
await page.locator('input[type=file][multiple]').setInputFiles(fx + "photo.jpg");
await page.waitForFunction(() => document.querySelectorAll(".pr-files li").length === 1, null, { timeout: 15000 });
await page.getByRole("radio", { name: /Passport photos × 8/ }).click();
await page.waitForTimeout(1500);
t("Passport forces colour", await page.getByRole("radio", { name: /Black & white/ }).isDisabled());
t("Passport price 'at counter' (no price set yet)", (await page.locator(".pr-total strong").textContent()).includes("at counter"));
await page.screenshot({ path: "test-results/screens/passport-preview.png", fullPage: true });
const pj = await sendJob("Passport Test");
const pBytes = M.files.get(`jobs/${pj.id}/print.pdf`);
t("Passport × 8: one 6×4 inch sheet (432 × 288 pt)", JSON.stringify(await measure(pBytes)) === "[[432,288]]");
const photos = await page.evaluate(new Function("b64", `return (async () => { ${pdfLib}
  const doc = await lib.PDFDocument.load(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)));
  const pg = doc.getPages()[0]; const c = pg.node.Contents(); const refs = c.asArray ? c.asArray() : [c];
  let text = ""; for (const r of refs) { const s = doc.context.lookup(r); text += new TextDecoder().decode(lib.decodePDFRawStream(s).decode()); }
  return [...text.matchAll(/([\\d.]+) 0 0 ([\\d.]+) [\\d.-]+ [\\d.-]+ cm/g)].map((m) => [Math.round(+m[1]), Math.round(+m[2])]); })();`), Buffer.from(pBytes).toString("base64"));
t("8 photos, each 35 × 45 mm (99 × 128 pt)", photos.filter(([w, h]) => Math.abs(w - 99) <= 1 && Math.abs(h - 128) <= 1).length === 8, `${photos.length} drawn`);
t("Passport job: photo_4x6 + colour", pj.paper === "photo_4x6" && pj.color === true);

// ---- PDF only: no passport; wrong file type ----
await page.getByRole("button", { name: "Print something else" }).click();
await page.getByText("Add your files").waitFor();
await page.locator('input[type=file][multiple]').setInputFiles(fx + "sample.pdf");
await page.waitForFunction(() => document.querySelectorAll(".pr-files li").length === 1, null, { timeout: 15000 });
t("Passport layouts off with only a PDF", await page.getByRole("radio", { name: /Passport photos × 6/ }).isDisabled());
await page.locator('input[type=file][multiple]').setInputFiles({ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("hello") });
await page.waitForTimeout(300);
t("Wrong file type: clear message", ((await page.locator(".pr-error").first().textContent()) || "").includes("isn't a PDF, Word file or photo"));

// ---- Sunday: closed ----
await page.clock.setFixedTime(new Date("2026-12-06T12:00:00+05:30"));
await page.goto(base + "/print");
await page.getByText("Add your files").waitFor();
t("Sunday: closed message", ((await page.locator(".pr-closed").first().textContent()) || "").includes("Closed"));
t("Sunday: button says shop closed", (await page.locator(".pr-send").textContent()) === "Shop is closed now");
await page.clock.setFixedTime(new Date("2026-11-30T11:00:00+05:30"));
await page.setViewportSize({ width: 360, height: 740 });
await page.goto(base + "/print");
await page.getByText("Add your files").waitFor();
t("360px phone: no sideways scroll", await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
t("No JavaScript errors", errors.length === 0, errors.slice(0, 2).join(" | "));
