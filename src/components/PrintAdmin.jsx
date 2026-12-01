import { useCallback, useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { supabase } from "../lib/supabase";
import { SITE } from "../data/site";
import { DEFAULT_PRICES, PAPERS, PRICE_LABELS, rupees } from "../print/prices";
import { jobFilePath, loadPayment, loadPrices } from "../print/api";
import { shopCheck } from "../print/fileCheck";

// Admin tabs for QR printing: the live print queue, the price list, and the
// counter QR sticker. Tables and rules: supabase/print.sql.

const KEEP_AFTER_PRINT_MS = 2 * 60 * 60 * 1000; // files deleted 2 hours after printing
const startOfTodayIndia = () => new Date(`${new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date())}T00:00:00+05:30`);
const timeAgo = (iso) => {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  return m < 1 ? "just now" : m < 60 ? `${m} min ago` : `${Math.floor(m / 60)} h ${m % 60} min ago`;
};
const clock = (iso) => new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

function ding() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.value = 660;
    g.gain.setValueAtTime(0.3, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.5);
    o.connect(g).connect(ctx.destination);
    o.start();
    o.stop(ctx.currentTime + 0.5);
  } catch { /* sound blocked until the page is clicked once */ }
}

// Deletes files that are no longer needed: 2 hours after printing, cancelled
// jobs, and anything never printed from before today; then job records older
// than 90 days. Runs while /admin is open.
async function cleanUp() {
  await deleteOldRecords().catch(() => {});
  const { data } = await supabase.from("print_jobs").select("*").eq("file_deleted", false).eq("uploaded", true);
  if (!data?.length) return;
  const today = startOfTodayIndia();
  const old = data.filter((j) =>
    (j.printed_at && Date.now() - new Date(j.printed_at).getTime() > KEEP_AFTER_PRINT_MS) ||
    j.status === "cancelled" ||
    (!j.printed_at && new Date(j.created_at) < today));
  if (!old.length) return;
  const { error } = await supabase.storage.from("print-files").remove(old.map((j) => jobFilePath(j.id, j.file_type)));
  if (error) return;
  const ids = old.map((j) => j.id);
  await supabase.from("print_jobs").update({ file_deleted: true, updated_at: new Date().toISOString() }).in("id", ids);
  const stale = old.filter((j) => !j.printed_at && j.status === "waiting").map((j) => j.id);
  if (stale.length) await supabase.from("print_jobs").update({ status: "cancelled", cancel_reason: "Not printed before closing time" }).in("id", stale);
}

// Job records (name, mobile, job details) are kept 90 days, as the Privacy Policy says.
const KEEP_RECORDS_DAYS = 90;
async function deleteOldRecords() {
  const cutoff = new Date(Date.now() - KEEP_RECORDS_DAYS * 864e5).toISOString();
  const { data } = await supabase.from("print_jobs").select("*").lt("created_at", cutoff).limit(500);
  if (!data?.length) return;
  const withFiles = data.filter((j) => !j.file_deleted).map((j) => jobFilePath(j.id, j.file_type));
  if (withFiles.length) await supabase.storage.from("print-files").remove(withFiles);
  await supabase.from("print_jobs").delete().in("id", data.map((j) => j.id));
}

// Every file is downloaded and checked (fileCheck.js → shopCheck) before it's
// opened, so a file that didn't come from our print page never reaches the
// shop computer's PDF viewer or Word.
class UnsafeFile extends Error {}
async function fetchChecked(job) {
  const { data, error } = await supabase.storage.from("print-files").download(jobFilePath(job.id, job.file_type));
  if (error) throw new Error(error.message);
  const bytes = new Uint8Array(await data.arrayBuffer());
  const problem = await shopCheck(bytes, job.file_type);
  if (problem) throw new UnsafeFile(problem);
  return data;
}

// Printing for now goes through the browser's print box: the PDF opens in a
// hidden frame and the print box appears. Pick the Kyocera for B&W and the Epson for colour.
async function printPdf(job) {
  const data = await fetchChecked(job);
  const url = URL.createObjectURL(new Blob([data], { type: "application/pdf" }));
  const frame = document.createElement("iframe");
  frame.style.cssText = "position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0";
  frame.src = url;
  document.body.append(frame);
  await new Promise((resolve) => { frame.onload = resolve; setTimeout(resolve, 4000); });
  try {
    frame.contentWindow.focus();
    frame.contentWindow.print();
  } catch {
    window.open(url, "_blank", "noopener");
  }
  setTimeout(() => { frame.remove(); URL.revokeObjectURL(url); }, 60_000);
}

// Word files: download with a clear name, then open in Word and print (Ctrl+P).
async function downloadWord(job) {
  const data = await fetchChecked(job);
  const url = URL.createObjectURL(data);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${job.token} ${job.name}.docx`.replace(/[\\/:*?"<>|]/g, "");
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

async function previewPdf(job) {
  const tab = window.open("", "_blank"); // opened now, while the click still counts
  try {
    const data = await fetchChecked(job);
    const url = URL.createObjectURL(new Blob([data], { type: "application/pdf" }));
    if (tab) tab.location.href = url; else window.open(url, "_blank");
    setTimeout(() => URL.revokeObjectURL(url), 10 * 60_000);
  } catch (err) {
    tab?.close();
    throw err;
  }
}

const STATUS = {
  waiting: { en: "Waiting", cls: "st-wait" },
  printing: { en: "Printing", cls: "st-print" },
  ready: { en: "Ready", cls: "st-ready" },
  collected: { en: "Collected", cls: "st-done" },
  cancelled: { en: "Cancelled", cls: "st-cancel" },
};

export function PrintQueue() {
  const [jobs, setJobs] = useState([]);
  const [view, setView] = useState("active");
  const [msg, setMsg] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [fresh, setFresh] = useState(() => new Set()); // jobs that arrived while the page was open
  const seen = useRef(null);

  const load = useCallback(async () => {
    const { data, error } = await supabase.from("print_jobs").select("*")
      .eq("uploaded", true).gte("created_at", startOfTodayIndia().toISOString()).order("created_at", { ascending: true });
    if (error) { setMsg({ type: "error", text: `Couldn't load the queue: ${error.message}` }); return; }
    setJobs(data);
    const ids = new Set(data.map((j) => j.id));
    if (seen.current) {
      const arrived = data.filter((j) => !seen.current.has(j.id)).map((j) => j.id);
      if (arrived.length) { ding(); setFresh((f) => new Set([...f, ...arrived])); }
    }
    seen.current = ids;
  }, []);

  useEffect(() => {
    load();
    cleanUp().catch(() => {});
    const channel = supabase.channel("print-queue")
      .on("postgres_changes", { event: "*", schema: "public", table: "print_jobs" }, () => load())
      .subscribe();
    const poll = setInterval(load, 15000);
    const sweep = setInterval(() => cleanUp().catch(() => {}), 5 * 60 * 1000);
    return () => { supabase.removeChannel(channel); clearInterval(poll); clearInterval(sweep); };
  }, [load]);

  const update = async (job, patch, okText) => {
    setBusyId(job.id);
    const { error } = await supabase.from("print_jobs").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", job.id);
    setBusyId(null);
    if (error) setMsg({ type: "error", text: `Couldn't update #${job.token}: ${error.message}` });
    else { setMsg(okText ? { type: "ok", text: okText } : null); load(); }
  };

  const doPrint = async (job) => {
    setBusyId(job.id);
    try {
      const printer = job.color ? "Epson (colour)" : "Kyocera (B&W)";
      if (job.file_type === "docx") await downloadWord(job);
      else await printPdf(job);
      if (job.status === "waiting") await update(job, { status: "printing" });
      setMsg({ type: "ok", text: job.file_type === "docx"
        ? `#${job.token}: Word file downloaded. Open it from Downloads, press Ctrl+P, choose the ${printer}, check it's ${job.pages} page(s), then press "Printed".`
        : `#${job.token}: print box opened. Choose the ${printer}, then press "Printed".` });
    } catch (err) {
      setMsg({ type: "error", text: err instanceof UnsafeFile
        ? `⛔ #${job.token} failed the safety check and was NOT opened: ${err.message} Cancel this job and ask the customer to send it again from the print page.`
        : `Couldn't open #${job.token} for printing: ${err.message}. The file may already be deleted.` });
    } finally {
      setBusyId(null);
    }
  };

  const cancel = async (job) => {
    const reason = window.prompt(`Cancel #${job.token} (${job.name})? The customer will see this reason:`, "Please ask at the counter");
    if (reason === null) return;
    await update(job, { status: "cancelled", cancel_reason: reason.trim() || "Cancelled by the shop" }, `#${job.token} cancelled.`);
    supabase.storage.from("print-files").remove([jobFilePath(job.id, job.file_type)]).then(({ error }) => {
      if (!error) supabase.from("print_jobs").update({ file_deleted: true }).eq("id", job.id);
    });
  };

  const active = jobs.filter((j) => ["waiting", "printing", "ready"].includes(j.status));
  const finished = jobs.filter((j) => !["waiting", "printing", "ready"].includes(j.status)).reverse();
  const shown = view === "active" ? active : finished;
  // Files of one order (each its own job, with its own settings): their tokens.
  const orders = new Map();
  for (const j of jobs) if (j.order_id) orders.set(j.order_id, [...(orders.get(j.order_id) ?? []), j]);
  const done = jobs.filter((j) => j.printed_at);
  const sides = (color) => done.filter((j) => j.color === color).reduce((n, j) => n + j.pages * j.copies, 0);
  const paidTotal = jobs.filter((j) => j.paid).reduce((n, j) => n + Number(j.price || 0), 0);

  return (
    <div className="pq">
      <div className="pq-summary">
        <div><strong>{jobs.length}</strong><span>jobs today</span></div>
        <div><strong>{active.length}</strong><span>waiting / ready</span></div>
        <div><strong>{sides(false)}</strong><span>B&W pages printed</span></div>
        <div><strong>{sides(true)}</strong><span>colour pages printed</span></div>
        <div><strong>{rupees(paidTotal)}</strong><span>marked paid</span></div>
      </div>

      <div className="pq-bar">
        <div className="admin-tabs pq-views" role="tablist">
          <button role="tab" aria-selected={view === "active"} className={view === "active" ? "is-active" : ""} onClick={() => setView("active")}>To do ({active.length})</button>
          <button role="tab" aria-selected={view === "done"} className={view === "done" ? "is-active" : ""} onClick={() => setView("done")}>Done today ({finished.length})</button>
        </div>
        <button className="btn btn-outline btn-sm" onClick={load}>Refresh</button>
      </div>
      {msg && <p key={msg.text} className={msg.type === "error" ? "admin-error" : "admin-ok"} role="status">{msg.text}</p>}

      {shown.length === 0 ? (
        <div className="admin-card pq-empty">
          <p>{view === "active" ? "No print jobs waiting. New jobs appear here by themselves, with a ding." : "Nothing finished yet today."}</p>
        </div>
      ) : (
        <ul key={view} className="pq-list">
          {shown.map((j) => (
            <li key={j.id} className={`pq-job ${j.color ? "is-color" : ""} ${fresh.has(j.id) ? "is-new" : ""}`}
              onAnimationEnd={(e) => { if (e.animationName === "pq-new") setFresh((f) => { const n = new Set(f); n.delete(j.id); return n; }); }}>
              <div className="pq-token">#{j.token}<small>{clock(j.created_at)}</small></div>
              <div className="pq-info">
                <p className="pq-who"><strong>{j.name}</strong> <a href={`tel:${j.phone}`}>{j.phone}</a> {j.branch !== "main" && <span className="pq-tag">Thoppampatti</span>}</p>
                <p className="pq-what">
                  <span className={`pq-tag ${j.color ? "is-color" : "is-bw"}`}>{j.color ? "COLOUR → Epson" : "B&W → Kyocera"}</span>
                  {j.file_type === "docx" && <span className="pq-tag is-word">WORD</span>}
                  {j.pages} page{j.pages > 1 ? "s" : ""} × {j.copies} · {PAPERS[j.paper]?.label}{j.duplex ? " · double-sided" : ""}{j.lamination ? ` · lamination × ${j.lamination}` : ""}{j.file_type === "docx" ? "" : ` · ${j.layout}`}
                </p>
                {j.order_id && orders.get(j.order_id)?.length > 1 && (() => {
                  const all = orders.get(j.order_id);
                  return <p className="pq-order">📦 Order of {all.length} files · this is file {all.indexOf(j) + 1}: {all.map((o) => (o.id === j.id ? <b key={o.id}>#{o.token}</b> : <span key={o.id}>#{o.token}</span>)).reduce((acc, el, i) => (i ? [...acc, " + ", el] : [el]), [])} · give them together</p>;
                })()}
                {j.blank_pages > 0 && <p className="pq-blank">📄 Includes {j.blank_pages} blank back page{j.blank_pages > 1 ? "s" : ""} so each file starts on a new sheet. Print as it is, double-sided: don't remove {j.blank_pages > 1 ? "them" : "it"}.</p>}
                {j.note && <p className="pq-note">📝 {j.note}</p>}
                <p className="pq-meta">
                  <span key={j.status} className={`pq-status ${STATUS[j.status].cls}`}>{STATUS[j.status].en}</span>
                  {j.price == null ? "Price at counter" : rupees(j.price)} · {j.paid ? "✅ paid" : "not paid"} · {timeAgo(j.created_at)}
                  {j.status === "cancelled" && j.cancel_reason ? ` · ${j.cancel_reason}` : ""}
                  {j.paid_claim_at && !j.paid && <span className="pq-claim"> · 💸 Customer says paid by UPI{j.paid_ref ? ` (ref ${j.paid_ref})` : ""}. Check your UPI app, then press ₹ Paid.</span>}
                </p>
              </div>
              <div className="pq-actions">
                {!j.file_deleted && j.status !== "cancelled" && (
                  <>
                    <button className="btn btn-primary btn-sm" disabled={busyId === j.id} onClick={() => doPrint(j)}>{j.file_type === "docx" ? "⬇ Open in Word" : "🖨 Print"}</button>
                    {j.file_type !== "docx" && <button className="btn btn-outline btn-sm" onClick={() => previewPdf(j).catch((e) => setMsg({ type: "error", text: e instanceof UnsafeFile ? `⛔ #${j.token} failed the safety check and was NOT opened: ${e.message}` : e.message }))}>Preview</button>}
                  </>
                )}
                {["waiting", "printing"].includes(j.status) && (
                  <button className="btn btn-outline btn-sm" disabled={busyId === j.id} onClick={() => update(j, { status: "ready", printed_at: new Date().toISOString() }, `#${j.token} marked printed. The customer's phone now says "Ready".`)}>✓ Printed</button>
                )}
                {j.status === "ready" && <button className="btn btn-outline btn-sm" onClick={() => update(j, { status: "collected" })}>Collected</button>}
                {j.status !== "cancelled" && (
                  <button className="btn btn-outline btn-sm" onClick={() => update(j, { paid: !j.paid })}>{j.paid ? "Mark unpaid" : "₹ Paid"}</button>
                )}
                {["waiting", "printing"].includes(j.status) && <button className="btn btn-outline btn-sm admin-danger" onClick={() => cancel(j)}>Cancel</button>}
              </div>
            </li>
          ))}
        </ul>
      )}
      <p className="pq-help muted">Print opens the print box: choose <strong>Kyocera</strong> for B&W or <strong>Epson</strong> for colour, and set copies and double-sided as shown. Word files download instead: open them in Word and press Ctrl+P. Every file is safety-checked before it opens. Files are deleted 2 hours after "Printed".</p>
    </div>
  );
}

export function PriceList() {
  const [prices, setPrices] = useState(DEFAULT_PRICES);
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { loadPrices().then(setPrices).catch(() => {}); }, []);

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    const { error } = await supabase.from("shop_settings").upsert({ key: "prices", value: prices, updated_at: new Date().toISOString() });
    setBusy(false);
    setMsg(error ? { type: "error", text: `Couldn't save prices: ${error.message}` } : { type: "ok", text: "Prices saved. New print jobs use them straight away." });
  };

  return (
    <form className="admin-card pl" onSubmit={save}>
      <h2>Print prices</h2>
      <p className="muted">In rupees. Leave a box empty to say "price told at the counter" (for example colour, until you decide).</p>
      <div className="pl-grid">
        {Object.keys(DEFAULT_PRICES).map((k) => (
          <label key={k}><span>{PRICE_LABELS[k]}</span>
            <input type="number" min="0" step="0.5" inputMode="decimal" value={prices[k] ?? ""} placeholder="At counter"
              onChange={(e) => setPrices((p) => ({ ...p, [k]: e.target.value === "" ? null : Number(e.target.value) }))} />
          </label>
        ))}
      </div>
      {msg && <p key={msg.text} className={msg.type === "error" ? "admin-error" : "admin-ok"} role="status">{msg.text}</p>}
      <div className="admin-actions"><button className="btn btn-primary" disabled={busy}>{busy ? "Saving…" : "Save prices"}</button></div>
    </form>
  );
}

// The shop's UPI ID, so customers can pay from their token page (optional).
const UPI_RE = /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z]{2,64}$/;
export function PaymentSettings() {
  const [pay, setPay] = useState({ upi_id: "", payee: SITE.name });
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { loadPayment().then((p) => p && setPay(p)).catch(() => {}); }, []);
  const ok = pay.upi_id === "" || UPI_RE.test(pay.upi_id.trim());
  const save = async (e) => {
    e.preventDefault();
    if (!ok) return;
    setBusy(true);
    const value = { upi_id: pay.upi_id.trim(), payee: pay.payee.trim() || SITE.name };
    const { error } = await supabase.from("shop_settings").upsert({ key: "payment", value, updated_at: new Date().toISOString() });
    setBusy(false);
    setMsg(error ? { type: "error", text: `Couldn't save: ${error.message}` } : { type: "ok", text: value.upi_id ? "Saved. Customers now see \"Pay by UPI\" on their token page." : "Saved. UPI payment is switched off." });
  };
  return (
    <form className="admin-card pl" onSubmit={save}>
      <h2>UPI payment</h2>
      <p className="muted">Customers can pay from their phone after sending a job. Always check the money arrived in your UPI app before pressing "₹ Paid". Leave the UPI ID empty to switch this off.</p>
      <div className="admin-row">
        <label><span>Shop UPI ID</span>
          <input value={pay.upi_id} onChange={(e) => setPay((p) => ({ ...p, upi_id: e.target.value }))} placeholder="e.g. shopname@okaxis" aria-invalid={!ok} />
          {!ok && <small className="admin-error">That doesn't look like a UPI ID (name@bank).</small>}
        </label>
        <label><span>Name customers see</span>
          <input value={pay.payee} maxLength={60} onChange={(e) => setPay((p) => ({ ...p, payee: e.target.value }))} /></label>
      </div>
      {msg && <p key={msg.text} className={msg.type === "error" ? "admin-error" : "admin-ok"} role="status">{msg.text}</p>}
      <div className="admin-actions"><button className="btn btn-primary" disabled={busy || !ok}>{busy ? "Saving…" : "Save UPI"}</button></div>
    </form>
  );
}

export function QrSticker() {
  const [branch, setBranch] = useState("main");
  const [qr, setQr] = useState("");
  const [prices, setPrices] = useState(DEFAULT_PRICES);
  useEffect(() => { loadPrices().then(setPrices).catch(() => {}); }, []);
  const url = `${SITE.url}/print${branch === "thoppampatti" ? "?b=thoppampatti" : ""}`;
  // A4 wall poster (see print/qrPoster.js), made here for the chosen branch.
  const [posterBusy, setPosterBusy] = useState(false);
  const [posterErr, setPosterErr] = useState("");
  const downloadPoster = async () => {
    setPosterBusy(true); setPosterErr("");
    try {
      const { makeQrPoster } = await import("../print/qrPoster");
      const bytes = await makeQrPoster({
        url,
        branch: branch === "thoppampatti" ? "Thoppampatti" : "Palani",
        phone: SITE.phones[0].label,
        address: branch === "thoppampatti" ? ["1/55, Palani Road,", "Opposite Union Office, Thoppampatti"] : SITE.addressLines,
        bwPrice: prices.bw_a4,
      });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
      a.download = `QR poster - ${branch === "thoppampatti" ? "Thoppampatti" : "Palani"}.pdf`;
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
    } catch {
      setPosterErr("Couldn't make the poster. Please try again.");
    }
    setPosterBusy(false);
  };
  useEffect(() => {
    QRCode.toDataURL(url, { width: 640, margin: 1, errorCorrectionLevel: "M", color: { dark: "#073f45", light: "#ffffff" } }).then(setQr);
  }, [url]);

  return (
    <div className="qs">
      <div className="admin-card qs-controls">
        <h2>Counter QR sticker</h2>
        <p className="muted">Print this and stick it at the counter. Customers scan it to send files to print.</p>
        <div className="admin-row">
          <label><span>Branch</span>
            <select value={branch} onChange={(e) => setBranch(e.target.value)}>
              <option value="main">Palani (main)</option>
              <option value="thoppampatti">Thoppampatti</option>
            </select>
          </label>
          <label><span>Link in the QR</span><input readOnly value={url} /></label>
        </div>
        <div className="admin-actions">
          <button type="button" className="btn btn-primary" onClick={() => window.print()}>🖨 Print sticker</button>
          <button type="button" className="btn btn-marigold" onClick={downloadPoster} disabled={posterBusy}>{posterBusy ? "Making poster…" : "⬇ Download A4 poster (PDF)"}</button>
        </div>
        <p className="muted qs-poster-note">The A4 poster is for the wall: big QR, 3 easy steps, your number and address. Print it in colour.</p>
        {posterErr && <p className="admin-error" role="alert">{posterErr}</p>}
      </div>
      <div className="qs-sticker" aria-label="Sticker preview">
        <p className="qs-name" lang="ta">ஸ்ரீ பழனியாண்டவர் ஜெராக்ஸ்</p>
        <p className="qs-first">★ First in Palani · பழனியில் முதல் முறையாக</p>
        <p className="qs-title">Print from your phone<span lang="ta">உங்கள் போனிலிருந்து பிரிண்ட் செய்யுங்கள்</span></p>
        {qr && <img src={qr} alt={`QR code for ${url}`} width="320" height="320" />}
        <ol className="qs-steps">
          <li><span><b>Scan</b> this code<small lang="ta">ஸ்கேன் செய்யவும்</small></span></li>
          <li><span><b>Upload</b> your PDF (or a photo), choose B&W or colour<small lang="ta">கோப்பை அனுப்பவும்</small></span></li>
          <li><span><b>Get a token</b> and pay at the counter<small lang="ta">டோக்கன் பெற்று கவுண்டரில் பணம் செலுத்தவும்</small></span></li>
        </ol>
        <p className="qs-tip">📲 Tip: add us to your phone, then share PDFs straight from WhatsApp</p>
        <p className="qs-ac">❄️ AC shop with seating: relax while we print</p>
        <p className="qs-foot">{prices.bw_a4 != null && <>B&W A4 {rupees(prices.bw_a4)} per sheet · </>}Mon–Sat 10 am – 8 pm</p>
      </div>
    </div>
  );
}
