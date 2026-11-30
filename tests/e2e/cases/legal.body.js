// ---- Terms & Privacy pages ----
await page.setViewportSize({ width: 1366, height: 900 });
for (const [path, heading, ta] of [["/terms", "Terms & Conditions", "விதிமுறைகள்"], ["/privacy", "Privacy Policy", "தனியுரிமைக் கொள்கை"]]) {
  await page.goto(base + path);
  await page.locator(".doc-title").waitFor();
  const h = await page.locator(".doc-title").textContent();
  t(`${path}: heading in English + Tamil`, h.includes(heading) && h.includes(ta));
  t(`${path}: Tamil summary at the top`, (await page.locator(".legal-summary li").count()) >= 4);
  t(`${path}: last-updated date shown`, (await page.locator(".legal-date").textContent()).includes("2026"));
  t(`${path}: page title for the browser tab`, (await page.title()).includes(heading.replace(" & Conditions", "")));
  t(`${path}: no sideways scroll (desktop)`, await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
}
const privacy = await page.locator("main").innerText();
t("Privacy: says files deleted 2 hours after printing", privacy.includes("deleted automatically 2 hours after it is printed"));
t("Privacy: says records kept 90 days", privacy.includes("90 days"));
t("Privacy: names DPDP Act and Data Protection Board", privacy.includes("Digital Personal Data Protection Act, 2023") && privacy.includes("Data Protection Board of India"));
t("Privacy: lists Supabase, Vercel, Google, FormSubmit", ["Supabase", "Vercel", "Google Fonts", "Google Maps", "FormSubmit"].every((w) => privacy.includes(w)));
t("Privacy: grievance contact (email + phone)", privacy.includes("vijayxerox02@gmail.com") && privacy.includes("72002 59009"));
await page.getByRole("link", { name: "Terms & Conditions" }).last().click();
await page.waitForURL("**/terms");
t("Privacy → Terms link works", page.url().endsWith("/terms"));
const terms = await page.locator("main").innerText();
t("Terms: prices per side, pay at the counter", terms.includes("per printed side") && terms.includes("pay at the counter"));
t("Terms: hours and 5 jobs/hour limit", terms.includes("10 am – 8 pm") && terms.includes("5 jobs an hour"));

// footer links on every page
await page.goto(base + "/");
const footLinks = await page.locator(".receipt-legal a").evaluateAll((as) => as.map((a) => a.getAttribute("href")));
t("Footer links: Terms, Privacy, Print", JSON.stringify(footLinks) === JSON.stringify(["/terms", "/privacy", "/print"]));

// phone size
await page.setViewportSize({ width: 360, height: 740 });
await page.goto(base + "/privacy");
await page.locator(".doc-title").waitFor();
t("Privacy on a 360px phone: no sideways scroll", await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
await page.screenshot({ path: "test-results/screens/privacy-phone.png" });

// ---- 'I agree' gates sending ----
await page.setViewportSize({ width: 390, height: 844 });
await page.goto(base + "/print");
await page.getByText("Add your files").waitFor();
await page.locator('input[type=file][multiple]').setInputFiles(fx + "sample.pdf");
await page.waitForFunction(() => document.querySelectorAll(".pr-previews img").length === 3, null, { timeout: 15000 });
await page.getByLabel(/Name/).fill("Consent Test"); await page.getByLabel(/Mobile/).fill("9876543210");
t("Send stays off until 'I agree' is ticked", await page.locator(".pr-send").isDisabled());
t("Agree box links to Terms and Privacy", JSON.stringify(await page.locator(".pr-consent a").evaluateAll((as) => as.map((a) => a.getAttribute("href")))) === JSON.stringify(["/terms", "/privacy"]));
await page.locator(".pr-consent input").check();
t("Ticking 'I agree' turns Send on", !(await page.locator(".pr-send").isDisabled()));
await page.locator(".pr-consent").screenshot({ path: "test-results/screens/consent.png" });
await page.locator(".pr-send").click();
await page.locator(".pr-token").waitFor({ timeout: 10000 });
t("Job sends after agreeing", M.jobs.length === 1);

// ---- 90-day clean-up of job records ----
const old = new Date(Date.parse("2026-11-30T05:30:00Z") - 100 * 864e5).toISOString();
M.jobs.push({ ...M.jobs[0], id: "22222222-2222-4222-8222-222222222222", token: "A9", name: "Old Customer", created_at: old, uploaded: true, file_deleted: true });
M.jobs.push({ ...M.jobs[0], id: "33333333-3333-4333-8333-333333333333", token: "A8", name: "Recent Customer", created_at: new Date(Date.parse("2026-11-30T05:30:00Z") - 30 * 864e5).toISOString(), uploaded: true, file_deleted: true });
await page.setViewportSize({ width: 1366, height: 900 });
await page.goto(base + "/admin");
await page.getByRole("heading", { name: "Staff sign in" }).waitFor();
await page.fill("input[name=email]", "staff@test.local"); await page.fill("input[name=password]", "staff-pass-123");
await page.getByRole("button", { name: "Sign in" }).click();
await page.locator(".pq-summary").waitFor({ timeout: 8000 });
await page.waitForTimeout(2000);
t("Records older than 90 days deleted", !M.jobs.some((j) => j.name === "Old Customer"));
t("Records younger than 90 days kept", M.jobs.some((j) => j.name === "Recent Customer") && M.jobs.some((j) => j.name === "Consent Test"));
t("No JavaScript errors", errors.length === 0, errors.slice(0, 2).join(" | "));
