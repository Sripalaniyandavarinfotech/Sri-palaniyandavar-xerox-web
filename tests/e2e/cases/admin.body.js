// two customer jobs
await page.goto(base + "/print");
await page.getByText("Add your files").waitFor();
await page.locator('input[type=file][multiple]').setInputFiles(fx + "sample.pdf");
await page.waitForFunction(() => document.querySelectorAll(".pr-previews img").length === 3, null, { timeout: 15000 });
await page.getByLabel(/Note/).fill("Please staple");
const j1 = await sendJob("Ravi Test");
const statusUrl = page.url();
await page.getByRole("button", { name: "Print something else" }).click();
await page.locator('input[type=file][multiple]').setInputFiles(fx + "photo.jpg");
await page.waitForFunction(() => document.querySelectorAll(".pr-files li").length === 1, null, { timeout: 15000 });
await page.getByRole("radio", { name: /Colour/ }).click();
const j2 = await sendJob("Meena Test");

// staff signs in (Print queue is the first tab)
await page.context().addInitScript(() => { window.prompt = () => "Photo too dark, please resend"; window.confirm = () => true; });
await page.setViewportSize({ width: 1366, height: 900 });
await page.goto(base + "/admin");
await page.getByRole("heading", { name: "Staff sign in" }).waitFor();
await page.fill("input[name=email]", "staff@test.local"); await page.fill("input[name=password]", "staff-pass-123");
await page.getByRole("button", { name: "Sign in" }).click();
await page.locator(".pq-job").first().waitFor({ timeout: 8000 });
t("Print queue opens first after sign-in", (await page.getByRole("tab", { name: "Print queue" }).getAttribute("aria-selected")) === "true");
t("Both jobs listed", (await page.locator(".pq-job").count()) === 2);
const row1 = page.locator(".pq-job", { hasText: "#A1" });
const r1 = await row1.textContent();
t("Job shows name, phone, pages, price, note", r1.includes("Ravi Test") && r1.includes("9876543210") && r1.includes("3 pages × 1") && r1.includes("₹9") && r1.includes("Please staple"));
t("B&W job routed to Kyocera", r1.includes("B&W → Kyocera"));
t("Colour job routed to Epson", (await page.locator(".pq-job", { hasText: "#A2" }).textContent()).includes("COLOUR → Epson"));
t("Tap-to-call phone link", (await row1.locator("a[href^='tel:']").getAttribute("href")) === "tel:9876543210");
await page.screenshot({ path: "test-results/screens/admin-print-queue.png", fullPage: true });

const [popup] = await Promise.all([page.waitForEvent("popup"), row1.getByRole("button", { name: "Preview" }).click()]);
t("Preview opens the PDF via a private, expiring link", popup.url().includes("/object/sign/print-files/") && popup.url().includes("token="));
await popup.close();

await row1.getByRole("button", { name: "🖨 Print", exact: true }).click();
await page.getByText("print box opened").waitFor({ timeout: 8000 });
t("Print: opens print box, job → Printing", M.jobs[0].status === "printing" && (await page.locator(".admin-ok").textContent()).includes("Kyocera"));
// In the shop, staff close Chrome's print box after printing; in this test, a reload does that.
await page.waitForTimeout(1500);
await page.reload();
await page.locator(".pq-job").first().waitFor({ timeout: 8000 });
await row1.getByRole("button", { name: "✓ Printed", exact: true }).click();
await page.getByText("marked printed").waitFor({ timeout: 5000 });
t("Printed: job → Ready with time stamp", M.jobs[0].status === "ready" && !!M.jobs[0].printed_at);
await row1.getByRole("button", { name: /Paid/ }).click();
await page.waitForTimeout(500);
t("₹ Paid marks it paid", M.jobs[0].paid === true);
t("Today's summary counts paid money", (await page.locator(".pq-summary").textContent()).includes("₹9"));

const cust = await page.context().newPage();
await cust.goto(statusUrl);
await cust.locator(".pr-steps .is-now").waitFor();
t("Customer's phone now says Ready at the counter", (await cust.locator(".pr-steps .is-now").textContent()).includes("Ready"));
await cust.close();

await page.locator(".pq-job", { hasText: "#A2" }).getByRole("button", { name: "Cancel" }).click();
await page.getByText("#A2 cancelled").waitFor({ timeout: 5000 });
t("Cancel with a reason the customer sees", M.jobs[1].status === "cancelled" && M.jobs[1].cancel_reason === "Photo too dark, please resend");
await page.waitForTimeout(500);
t("Cancelled job's file deleted straight away", !M.files.has(`jobs/${j2.id}/print.pdf`));
await row1.getByRole("button", { name: "Collected" }).click();
await page.waitForTimeout(500);
t("Collected moves it to 'Done today'", (await page.locator(".pq-job").count()) === 0 && (await page.getByRole("tab", { name: /Done today \(2\)/ }).count()) === 1);

// new job appears by itself
M.jobs.push({ ...M.jobs[0], id: "11111111-1111-4111-8111-111111111111", token: "A3", name: "Live Test", status: "waiting", paid: false, uploaded: true, printed_at: null, created_at: NOW().toISOString() });
await page.locator(".pq-job", { hasText: "Live Test" }).waitFor({ timeout: 17000 }).catch(() => {});
t("New jobs appear without reloading", (await page.locator(".pq-job", { hasText: "Live Test" }).count()) === 1);

// auto-delete 2 hours after printing
M.jobs[0].printed_at = new Date(Date.parse("2026-11-30T05:30:00Z") - 3 * 3600e3).toISOString();
await page.reload();
await page.locator(".pq-summary").waitFor({ timeout: 8000 });
await page.waitForTimeout(1500);
t("File deleted 2 hours after printing", !M.files.has(`jobs/${j1.id}/print.pdf`) && M.jobs[0].file_deleted === true);

// prices
await page.getByRole("tab", { name: "Prices" }).click();
const colourBox = page.locator("label", { hasText: "Colour A4" }).locator("input");
t("Prices tab shows your prices (B&W A4 ₹3)", (await page.locator("label", { hasText: "B&W A4" }).locator("input").inputValue()) === "3");
await colourBox.fill("10");
await page.getByRole("button", { name: "Save prices" }).click();
await page.getByText("Prices saved").waitFor({ timeout: 5000 });
t("Saving a colour price stores it", M.settings.prices.color_a4 === 10);
const c2 = await page.context().newPage();
await c2.clock.setFixedTime(new Date("2026-11-30T11:00:00+05:30"));
await c2.goto(base + "/print");
await c2.locator('input[type=file][multiple]').setInputFiles(fx + "sample.pdf");
await c2.waitForFunction(() => document.querySelectorAll(".pr-previews img").length === 3, null, { timeout: 15000 });
await c2.getByRole("radio", { name: /Colour/ }).click();
t("Customer page now prices colour (3 × ₹10 = ₹30)", (await c2.locator(".pr-total strong").textContent()) === "₹30");
await c2.close();

// QR sticker
await page.getByRole("tab", { name: "QR sticker" }).click();
await page.locator(".qs-sticker img").waitFor();
t("QR sticker points to /print", (await page.locator(".qs-controls input").inputValue()) === "https://sri-palaniyandavar-xerox.vercel.app/print");
t("QR image generated", (await page.locator(".qs-sticker img").getAttribute("src")).startsWith("data:image/png"));
await page.locator(".qs-controls select").selectOption("thoppampatti");
t("Thoppampatti sticker gets its own link", (await page.locator(".qs-controls input").inputValue()).endsWith("/print?b=thoppampatti"));
await page.locator(".qs-controls select").selectOption("main");
await page.screenshot({ path: "test-results/screens/admin-qr.png" });
await page.setViewportSize({ width: 375, height: 812 });
await page.getByRole("tab", { name: "Print queue" }).click();
await page.waitForTimeout(600);
t("Admin print queue on a phone: no sideways scroll", await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
t("No JavaScript errors", errors.length === 0, errors.slice(0, 2).join(" | "));
