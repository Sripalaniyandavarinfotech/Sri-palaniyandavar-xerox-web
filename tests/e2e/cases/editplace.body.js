for (const [w, h, tag] of [[1366, 900, "desktop"], [375, 812, "phone"]]) {
  await page.setViewportSize({ width: w, height: h });
  await page.goto(base + "/print");
  await page.getByText("Add your files").waitFor();
  await page.locator('input[type=file][multiple]').setInputFiles([fx + "id-front.jpg", fx + "photo.jpg"]);
  await page.waitForFunction(() => document.querySelectorAll(".pr-files li").length === 2, null, { timeout: 15000 });
  t(`${tag}: starts on 'One per sheet'`, (await page.getByRole("radio", { name: /One per sheet/ }).getAttribute("aria-checked")) === "true");
  await page.getByRole("button", { name: "Edit" }).first().click();
  await page.getByRole("dialog", { name: "Edit photo" }).waitFor();
  await page.waitForTimeout(400);
  const place = page.getByRole("button", { name: /Place on sheet/ });
  t(`${tag}: 'Place on sheet' button in the photo editor`, await place.isVisible());
  // crop to roughly a square first, so we can check the edit carries over
  const br = await page.locator(".pe-br").boundingBox();
  const cropBox = await page.locator(".pe-crop").boundingBox();
  await page.mouse.move(br.x + br.width / 2, br.y + br.height / 2); await page.mouse.down();
  await page.mouse.move(cropBox.x + cropBox.height, br.y + br.height / 2, { steps: 6 }); await page.mouse.up();
  await place.click();
  await page.getByRole("dialog", { name: "Arrange photos on the sheet" }).waitFor({ timeout: 5000 });
  await page.waitForTimeout(300);
  t(`${tag}: opens the sheet arranger`, true);
  t(`${tag}: both photos on the sheet`, (await page.locator(".fa-item").count()) === 2);
  const first = await page.locator(".fa-item").first().boundingBox();
  t(`${tag}: the edited (cropped) photo keeps its new shape`, Math.abs(first.width / first.height - 1) < 0.25, (first.width / first.height).toFixed(2));
  await page.getByRole("button", { name: "Done" }).click();
  await page.waitForFunction(() => document.querySelectorAll(".pr-previews img").length >= 1, null, { timeout: 15000 });
  t(`${tag}: layout switched to 'Arrange yourself'`, (await page.getByRole("radio", { name: /Arrange yourself/ }).getAttribute("aria-checked")) === "true");
  t(`${tag}: preview ready`, (await page.locator(".pr-previews img").count()) === 1);
  if (tag === "phone") {
    await page.getByRole("button", { name: "Edit" }).first().click();
    await page.getByRole("dialog", { name: "Edit photo" }).waitFor();
    await page.waitForTimeout(400);
    await page.screenshot({ path: "test-results/screens/editor-place-button.png" });
    t("phone: no sideways scroll in editor", await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
  }
}
t("No JavaScript errors", errors.length === 0, errors.slice(0, 2).join(" | "));
