// Pretend Supabase for tests: in-memory tables + file store, same rules as supabase/print.sql.
const DB = "https://mock-db.supabase.test";
const base = "http://localhost:5176";
const fx = "tests/e2e/fixtures/";
const R = [];
const t = (name, ok, info = "") => R.push(`${ok ? "PASS" : "FAIL"}  ${name}${info ? "  (" + info + ")" : ""}`);
const errors = [];
const ctx = page.context();
await ctx.unrouteAll({ behavior: "ignoreErrors" });
page.on("pageerror", (e) => errors.push(String(e)));
// The page clock is fixed to Monday 30 Nov, 11:00 IST; the pretend database uses the same clock.
const T0 = Date.now();
const NOW = () => new Date(Date.parse("2026-11-30T05:30:00Z") + (Date.now() - T0));
const M = { jobs: [], files: new Map(), settings: { prices: { bw_a4: 3, bw_legal: 5, bw_a3: 10, color_a4: null, color_legal: null, photo_4x6: null, lam_a4: 40, lam_legal: 50 } } };
const staff = { email: "staff@test.local", pw: "staff-pass-123", token: "staff-token" };
const price = (j) => {
  const pr = M.settings.prices;
  const rate = j.paper === "photo_4x6" ? pr.photo_4x6 : pr[`${j.color ? "color" : "bw"}_${j.paper}`];
  if (rate == null) return null;
  let lam = 0;
  if (j.lamination > 0) { lam = pr[`lam_${j.paper}`]; if (lam == null) return null; }
  return rate * j.pages * j.copies + lam * j.lamination;
};
const json = (route, status, body) => route.fulfill({ status, headers: { "content-type": "application/json" }, body: body === undefined ? "" : JSON.stringify(body) });
const match = (row, params) => {
  for (const [k, v] of params) {
    if (["select", "order", "limit", "columns", "on_conflict"].includes(k)) continue;
    const i = v.indexOf("."); const op = v.slice(0, i), val = v.slice(i + 1);
    const cell = String(row[k]);
    if (op === "eq" && cell !== val) return false;
    if (op === "gte" && !(cell >= val)) return false;
    if (op === "lte" && !(cell <= val)) return false;
    if (op === "lt" && !(cell < val)) return false;
    if (op === "in" && !val.replace(/^\(|\)$/g, "").split(",").includes(cell)) return false;
  }
  return true;
};
await ctx.route(`${DB}/**`, async (route) => {
  const req = route.request(); const url = new URL(req.url()); const path = url.pathname; const m = req.method();
  const isStaff = req.headers()["authorization"] === `Bearer ${staff.token}`;
  if (path === "/auth/v1/token") {
    const { email, password } = req.postDataJSON();
    if (email !== staff.email || password !== staff.pw) return json(route, 400, { error: "invalid_grant", error_description: "Invalid login credentials" });
    return json(route, 200, { access_token: staff.token, token_type: "bearer", expires_in: 3600, expires_at: Math.floor(NOW().getTime() / 1000) + 3600, refresh_token: "r", user: { id: "u1", aud: "authenticated", role: "authenticated", email, app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" } });
  }
  if (path.startsWith("/auth/v1/")) return json(route, 200, {});
  if (path === "/rest/v1/rpc/is_admin") return json(route, 200, isStaff);
  if (path === "/rest/v1/rpc/mark_uploaded") {
    const { p_id } = req.postDataJSON(); const j = M.jobs.find((x) => x.id === p_id);
    const ok = !!j && M.files.has(`jobs/${p_id}/print.${j.file_type || "pdf"}`) && !j.uploaded; if (ok) j.uploaded = true; return json(route, 200, ok);
  }
  if (path === "/rest/v1/rpc/job_status") {
    const { p_id } = req.postDataJSON(); const j = M.jobs.find((x) => x.id === p_id);
    return json(route, 200, j ? [{ token: j.token, status: j.status, price: j.price, color: j.color, paper: j.paper, pages: j.pages, copies: j.copies, duplex: j.duplex, lamination: j.lamination, cancel_reason: j.cancel_reason, created_at: j.created_at }] : []);
  }
  if (path === "/rest/v1/notices" || path === "/rest/v1/holidays") return json(route, 200, []);
  if (path === "/rest/v1/shop_settings") {
    if (m === "GET") {
      const rows = Object.entries(M.settings).map(([key, value]) => ({ key, value })).filter((r) => match(r, [...url.searchParams]));
      if ((req.headers()["accept"] || "").includes("vnd.pgrst.object")) return rows[0] ? json(route, 200, rows[0]) : json(route, 406, { code: "PGRST116", message: "no rows" });
      return json(route, 200, rows);
    }
    if (!isStaff) return json(route, 401, { code: "42501", message: "permission denied" });
    for (const r of [].concat(req.postDataJSON())) M.settings[r.key] = r.value;
    return json(route, 201);
  }
  if (path === "/rest/v1/print_jobs") {
    if (m === "POST") {
      for (const b of [].concat(req.postDataJSON())) {
        const j = { ...b, token: "A" + (M.jobs.length + 1), status: "waiting", paid: false, uploaded: false, file_deleted: false, cancel_reason: "", created_at: NOW().toISOString(), printed_at: null };
        if (j.paper !== "a4" && j.paper !== "legal") j.lamination = 0;
        j.price = price(j);
        M.jobs.push(j);
      }
      return json(route, 201);
    }
    if (!isStaff) return json(route, 401, { code: "42501", message: "permission denied" });
    const params = [...url.searchParams];
    if (m === "GET") return json(route, 200, M.jobs.filter((j) => match(j, params)).sort((a, b) => (a.created_at < b.created_at ? -1 : 1)));
    if (m === "PATCH") { const b = req.postDataJSON(); M.jobs.filter((j) => match(j, params)).forEach((j) => Object.assign(j, b)); return json(route, 204); }
    if (m === "DELETE") { M.jobs = M.jobs.filter((j) => !match(j, params)); return json(route, 204); }
  }
  if (path.startsWith("/storage/v1/object/sign/print-files/")) {
    const key = decodeURIComponent(path.replace("/storage/v1/object/sign/print-files/", ""));
    if (m === "POST") return isStaff ? json(route, 200, { signedURL: `/object/sign/print-files/${key}?token=signed` }) : json(route, 400, { error: "not allowed" });
    return route.fulfill({ status: 200, headers: { "content-type": "application/pdf" }, body: M.files.get(key) });
  }
  if (path.startsWith("/storage/v1/object/print-files")) {
    const key = decodeURIComponent(path.replace(/^\/storage\/v1\/object\/print-files\/?/, ""));
    if (m === "POST") {
      const id = key.split("/")[1]; const j = M.jobs.find((x) => x.id === id);
      if (!/^jobs\/[0-9a-f-]{36}\/print\.(pdf|docx)$/.test(key) || !j || j.uploaded || key !== `jobs/${id}/print.${j.file_type || "pdf"}`) return json(route, 403, { statusCode: "403", error: "Unauthorized", message: "new row violates row-level security policy" });
      M.files.set(key, req.postDataBuffer());
      return json(route, 200, { Key: `print-files/${key}`, Id: "x" });
    }
    if (m === "GET") return isStaff && M.files.has(key) ? route.fulfill({ status: 200, headers: { "content-type": "application/pdf" }, body: M.files.get(key) }) : json(route, 400, { error: "not found" });
    if (m === "DELETE") { if (!isStaff) return json(route, 403, {}); const { prefixes } = req.postDataJSON(); prefixes.forEach((p) => M.files.delete(p)); return json(route, 200, prefixes.map((name) => ({ name }))); }
  }
  return json(route, 404, { message: "not mocked: " + path });
});
// Helpers
const pdfLib = `const src = await (await fetch("/src/print/buildPdf.js")).text(); const dep = src.match(/from\\s+"([^"]*pdf-lib[^"]*)"/)[1]; const lib = await import(dep);`;
const measure = async (bytes) => page.evaluate(new Function("b64", `return (async () => { ${pdfLib} const doc = await lib.PDFDocument.load(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))); return doc.getPages().map((p) => { const s = p.getSize(); return [Math.round(s.width), Math.round(s.height)]; }); })();`), Buffer.from(bytes).toString("base64"));
const sendJob = async (name = "Card Test") => {
  await page.getByLabel(/Name/).fill(name); await page.getByLabel(/Mobile/).fill("9876543210");
  await page.locator(".pr-consent input").check();
  await page.locator(".pr-send").click();
  await page.locator(".pr-token").waitFor({ timeout: 10000 });
  return M.jobs[M.jobs.length - 1];
};
await page.clock.setFixedTime(new Date("2026-11-30T11:00:00+05:30"));
await page.setViewportSize({ width: 390, height: 844 });
await page.goto(base + "/print");
await page.evaluate(() => { localStorage.clear(); sessionStorage.setItem("loader-seen", "1"); });
