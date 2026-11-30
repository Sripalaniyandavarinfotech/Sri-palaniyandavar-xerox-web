// Word files
const addFile = async (f) => page.locator('input[type=file][multiple]').setInputFiles(fx + f);
await page.setViewportSize({ width: 390, height: 844 });
await page.goto(base + "/print");
await page.getByText("Add your files").waitFor();
t("File chooser takes .docx", /\.docx/.test(await page.locator('input[type=file][multiple]').getAttribute("accept")));
await addFile("old.doc");
await page.locator(".pr-error").waitFor();
t("Old .doc gets a 'save as .docx or PDF' message", /older Word file/.test(await page.locator(".pr-error").textContent()));
await addFile("letter.docx");
await page.waitForFunction(() => document.querySelectorAll(".pr-files li").length === 1, null, { timeout: 10000 });
t("Word file listed with its page count", /Word file · 4 pages/.test(await page.locator(".pr-files li").textContent()));
t("Layout choices replaced by a Word note", (await page.getByRole("radio", { name: /One per sheet/ }).count()) === 0 && await page.locator(".pr-word-note").isVisible());
t("Pages box filled from the file", (await page.getByLabel(/Pages in your file/).inputValue()) === "4");
t("Price: 4 pages × ₹3 = ₹12", /₹\s?12\b/.test(await page.locator(".pr-total strong").textContent()), await page.locator(".pr-total strong").textContent());
await page.getByRole("button", { name: "More copies" }).click();
t("2 copies = ₹24", /₹\s?24\b/.test(await page.locator(".pr-total strong").textContent()));
await addFile("photo.jpg");
await page.waitForTimeout(400);
t("Can't mix a photo into a Word job", /sent on its own/.test(await page.locator(".pr-error").textContent()) && (await page.locator(".pr-files li").count()) === 1);
await page.screenshot({ path: "test-results/screens/word-phone.png", fullPage: true });
const job = await sendJob("Word Test");
t("Job saved as a Word job", job.file_type === "docx" && job.layout === "word" && job.pages === 4 && job.copies === 2, JSON.stringify({ f: job.file_type, l: job.layout, p: job.pages }));
t("File stored as print.docx and confirmed", M.files.has(`jobs/${job.id}/print.docx`) && job.uploaded);
const stored = M.files.get(`jobs/${job.id}/print.docx`);
t("Stored upload contains the Word file (a .docx zip)", stored && stored.includes(Buffer.from("word/document.xml")));

// A Word file that doesn't say its pages
await page.getByRole("button", { name: "Print something else" }).click();
await addFile("nopages.docx");
await page.waitForFunction(() => document.querySelectorAll(".pr-files li").length === 1, null, { timeout: 10000 });
await page.getByLabel(/Name/).fill("No Pages"); await page.getByLabel(/Mobile/).fill("9876543210");
await page.locator(".pr-consent input").check();
t("Pages box empty when the file doesn't say", (await page.getByLabel(/Pages in your file/).inputValue()) === "");
t("Can't send until pages are typed", await page.locator(".pr-send").isDisabled());
await page.getByLabel(/Pages in your file/).fill("2");
t("After typing 2 pages: ₹6 and send allowed", /₹\s?6\b/.test(await page.locator(".pr-total strong").textContent()) && !(await page.locator(".pr-send").isDisabled()));
// Removing the Word file brings back layouts
await page.getByRole("button", { name: /Remove nopages/ }).click();
t("Layouts come back after removing the Word file", (await page.getByRole("radio", { name: /One per sheet/ }).count()) === 1);

// Staff side
await page.setViewportSize({ width: 1366, height: 900 });
await page.goto(base + "/admin");
await page.getByRole("heading", { name: "Staff sign in" }).waitFor();
await page.fill("input[name=email]", "staff@test.local"); await page.fill("input[name=password]", "staff-pass-123");
await page.getByRole("button", { name: "Sign in" }).click();
const row = page.locator(".pq-job", { hasText: "Word Test" });
await row.waitFor({ timeout: 10000 });
t("Queue shows a WORD tag", (await row.locator(".pq-tag.is-word").count()) === 1);
t("Word job has 'Open in Word', no Preview", (await row.getByRole("button", { name: /Open in Word/ }).count()) === 1 && (await row.getByRole("button", { name: "Preview" }).count()) === 0);
const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 10000 }), row.getByRole("button", { name: /Open in Word/ }).click()]);
t("Downloads with token and name", dl.suggestedFilename() === `${job.token} Word Test.docx`, dl.suggestedFilename());
await page.locator(".admin-ok").waitFor();
t("Tells staff to open in Word and press Ctrl+P", /Ctrl\+P/.test(await page.locator(".admin-ok").textContent()));
await page.waitForTimeout(500);
t("Status moves to Printing", M.jobs.find((j) => j.id === job.id).status === "printing");
await page.evaluate(() => { window.prompt = () => "test"; });
await row.getByRole("button", { name: "Cancel" }).click();
await page.waitForTimeout(800);
t("Cancel deletes the .docx file", !M.files.has(`jobs/${job.id}/print.docx`));
await page.screenshot({ path: "test-results/screens/word-admin.png" });
t("No JavaScript errors", errors.length === 0, errors.slice(0, 2).join(" | "));
