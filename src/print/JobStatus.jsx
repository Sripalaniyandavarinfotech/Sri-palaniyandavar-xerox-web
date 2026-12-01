import InstallApp from "../components/InstallApp";
import { PaperJam } from "../components/ErrorPage";
import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { jobLabel, jobStatus, loadPayment, sayPaid, upiLink } from "./api";
import { PAPERS, rupees } from "./prices";

// The customer's token and live status. Checks every 4 seconds; when the job
// is ready the phone beeps and vibrates once.
const STEPS = [
  { id: "waiting", en: "Waiting in queue", ta: "வரிசையில் காத்திருக்கிறது" },
  { id: "printing", en: "Printing now", ta: "பிரிண்ட் ஆகிறது" },
  { id: "ready", en: "Ready at the counter", ta: "கவுண்டரில் தயார்" },
];

function beep() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    [0, 0.25].forEach((t) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = 880;
      g.gain.setValueAtTime(0.25, ctx.currentTime + t);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + t + 0.2);
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + t);
      o.stop(ctx.currentTime + t + 0.2);
    });
  } catch { /* sound blocked */ }
  navigator.vibrate?.([200, 100, 200]);
}

// Pay by UPI (optional): opens the customer's UPI app with the amount filled in,
// or a QR code to scan. "I have paid" tells the shop; staff confirm it.
// jobs: [{ id, …status }], one job, or every file of an order (one total).
function UpiPay({ jobs }) {
  const [pay, setPay] = useState(null);
  const [qr, setQr] = useState("");
  const [asking, setAsking] = useState(false);
  const [ref, setRef] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  useEffect(() => { loadPayment().then(setPay).catch(() => setPay(null)); }, []);
  const live = jobs.filter((j) => j.status !== "cancelled");
  const total = live.length && live.every((j) => j.price != null) ? live.reduce((n, j) => n + Number(j.price), 0) : null;
  const link = pay && total != null ? upiLink(pay, total, `Print ${live.map((j) => `#${j.token}`).join(" ")}`) : "";
  useEffect(() => { if (link) QRCode.toDataURL(link, { width: 360, margin: 1 }).then(setQr).catch(() => {}); }, [link]);
  if (!link) return null;
  if (live.every((j) => j.paid)) return <div className="pr-card pr-paid" role="status">✅ <strong>Paid</strong> · {rupees(total)}. Thank you!</div>;
  if (live.every((j) => j.paid || j.paid_claim_at)) return <div className="pr-card pr-paid is-claimed" role="status">✓ <strong>Thanks!</strong> You said you paid {rupees(total)} by UPI. The shop will check it.</div>;

  const confirm = async () => {
    setBusy(true); setErr("");
    try { for (const j of live) if (!j.paid && !j.paid_claim_at) await sayPaid(j.id, ref.trim()); } catch (e) { setErr(e.message); }
    setBusy(false);
  };
  return (
    <div className="pr-card pr-upi">
      <h2>Pay now by UPI <small>(optional, or pay cash at the counter)</small></h2>
      <a className="btn btn-marigold pr-wide" href={link}>Pay {rupees(total)} with a UPI app</a>
      <p className="pr-muted">Opens GPay, PhonePe, Paytm or any UPI app with the amount filled in{live.length > 1 ? ` (all ${live.length} files together)` : ""}. You confirm it there.</p>
      {qr && (
        <details className="pr-upi-qr">
          <summary>Show QR code to scan</summary>
          <img src={qr} alt={`UPI QR code to pay ${rupees(total)} to ${pay.payee || "the shop"}`} width="180" height="180" />
          <small>{pay.upi_id}</small>
        </details>
      )}
      {!asking ? (
        <button type="button" className="btn btn-outline" onClick={() => setAsking(true)}>I have paid</button>
      ) : (
        <div className="pr-upi-done">
          <label className="pr-field"><span>UPI reference number <small>(optional, helps the shop find it)</small></span>
            <input value={ref} maxLength={40} inputMode="numeric" onChange={(e) => setRef(e.target.value)} placeholder="e.g. last 4 digits" /></label>
          <button type="button" className="btn btn-primary" disabled={busy} onClick={confirm}>{busy ? "Sending…" : "Tell the shop I paid"}</button>
          {err && <p className="pr-error">{err}</p>}
        </div>
      )}
    </div>
  );
}

const STATUS_TEXT = { waiting: "Waiting in queue", printing: "Printing now", ready: "Ready at the counter", collected: "Collected", cancelled: "Cancelled" };
const jobLine = (job) => `${job.pages} page${job.pages > 1 ? "s" : ""} × ${job.copies} · ${job.color ? "Colour" : "Black & white"} · ${PAPERS[job.paper]?.label}${job.duplex ? " · double-sided" : ""}${job.lamination ? ` · lamination × ${job.lamination}` : ""}`;

// An order: several files, each its own job (own settings, own token). One page
// shows them all, with one total to pay.
function OrderStatus({ ids, onNew }) {
  const [jobs, setJobs] = useState(undefined);
  const [error, setError] = useState("");
  const told = useRef(false);
  useEffect(() => {
    let on = true;
    const check = () =>
      Promise.all(ids.map((id) => jobStatus(id).then((j) => (j ? { ...j, id } : null))))
        .then((list) => {
          if (!on) return;
          setJobs(list);
          setError("");
          const live = list.filter((j) => j && j.status !== "cancelled");
          if (live.length && live.every((j) => j.status === "ready" || j.status === "collected") && live.some((j) => j.status === "ready") && !told.current) { told.current = true; beep(); }
        })
        .catch(() => on && setError("Can't reach the shop right now. This page will keep trying."));
    check();
    const t = setInterval(check, 4000);
    return () => { on = false; clearInterval(t); };
  }, [ids.join(",")]); // eslint-disable-line react-hooks/exhaustive-deps

  if (jobs === undefined) return <p className="pr-muted pr-center">Loading your print order…</p>;
  const found = jobs.filter(Boolean);
  if (!found.length) {
    return (
      <div className="pr-card pr-center pr-notfound">
        <PaperJam />
        <h1>Order not found</h1>
        <p>These print jobs don't exist or were removed. Files are deleted 2 hours after printing.</p>
        <button type="button" className="btn btn-primary" onClick={onNew}>Print something</button>
      </div>
    );
  }
  const live = found.filter((j) => j.status !== "cancelled");
  const total = live.length && live.every((j) => j.price != null) ? live.reduce((n, j) => n + Number(j.price), 0) : null;
  const allReady = live.length > 0 && live.every((j) => j.status === "ready" || j.status === "collected");
  return (
    <div className="pr-status">
      <div className="pr-card pr-token-card">
        <p className="pr-muted">Your order · {found.length} files · உங்கள் டோக்கன்கள்</p>
        <p className="pr-token pr-tokens">{found.map((j) => `#${j.token}`).join("  ")}</p>
        <p className="pr-muted">{allReady ? "All ready at the counter" : "Show these at the counter"}</p>
      </div>
      <ul className="pr-order" role="status" aria-live="polite">
        {jobs.map((j, i) => j && (
          <li key={j.id} className={`pr-card pr-order-job is-${j.status}`}>
            <span className="pr-order-token">#{j.token}</span>
            <div>
              <strong>{jobLabel(j.id) || `File ${i + 1}`}</strong>
              <small>{jobLine(j)}</small>
              <small>{j.price == null ? "Price told at the counter" : rupees(j.price)}{j.status === "cancelled" && j.cancel_reason ? ` · ${j.cancel_reason}` : ""}</small>
            </div>
            <span className="pr-order-state">{STATUS_TEXT[j.status] ?? j.status}</span>
          </li>
        ))}
      </ul>
      <div className="pr-card pr-summary">
        <p className="pr-price">{total == null ? "Price told at the counter" : <>Pay at the counter: <strong>{rupees(total)}</strong></>}</p>
      </div>
      <UpiPay jobs={found} />
      {error && <p className="pr-error">{error}</p>}
      <p className="pr-muted pr-center">Keep this page open, or come back to it: it updates by itself.</p>
      <p className="pr-ac-note">❄️ Sit and relax in our AC shop, or come back when your token is ready. <span lang="ta">AC கடையில் அமர்ந்து காத்திருக்கலாம்.</span></p>
      <button type="button" className="btn btn-outline pr-wide" onClick={onNew}>Print something else</button>
    </div>
  );
}

export default function JobStatus({ id: idParam, onNew }) {
  const ids = String(idParam).split(",").filter(Boolean);
  if (ids.length > 1) return <OrderStatus ids={ids} onNew={onNew} />;
  return <OneJob id={ids[0]} onNew={onNew} />;
}

function OneJob({ id, onNew }) {
  const [job, setJob] = useState(undefined);
  const [error, setError] = useState("");
  const told = useRef(false);

  useEffect(() => {
    let on = true;
    const check = () =>
      jobStatus(id)
        .then((j) => {
          if (!on) return;
          setJob(j);
          setError("");
          if (j?.status === "ready" && !told.current) { told.current = true; beep(); }
        })
        .catch(() => on && setError("Can't reach the shop right now. This page will keep trying."));
    check();
    const t = setInterval(check, 4000);
    return () => { on = false; clearInterval(t); };
  }, [id]);

  if (job === undefined) return <p className="pr-muted pr-center">Loading your print job…</p>;
  if (job === null) {
    return (
      <div className="pr-card pr-center pr-notfound">
        <PaperJam />
        <h1>Job not found</h1>
        <p>This print job doesn't exist or was removed. Files are deleted 2 hours after printing.</p>
        <button type="button" className="btn btn-primary" onClick={onNew}>Print something</button>
      </div>
    );
  }

  const step = STEPS.findIndex((s) => s.id === job.status);
  const done = job.status === "collected";
  const cancelled = job.status === "cancelled";

  return (
    <div className="pr-status">
      <div className="pr-card pr-token-card">
        <p className="pr-muted">Your token · உங்கள் டோக்கன்</p>
        <p className="pr-token">#{job.token}</p>
        <p className="pr-muted">Show this at the counter</p>
      </div>

      {cancelled ? (
        <div className="pr-card pr-cancelled" role="status">
          <h2>Cancelled · ரத்து செய்யப்பட்டது</h2>
          <p>{job.cancel_reason || "The shop cancelled this job."} Please ask at the counter.</p>
        </div>
      ) : done ? (
        <div className="pr-card" role="status"><h2>Collected. Thank you! · நன்றி!</h2></div>
      ) : (
        <ol className="pr-steps" role="status" aria-live="polite">
          {STEPS.map((s, i) => (
            <li key={s.id} className={i < step ? "is-done" : i === step ? "is-now" : ""}>
              <span key={i < step ? "done" : i === step ? "now" : "next"} className="pr-step-dot" aria-hidden="true">{i < step ? "✓" : i + 1}</span>
              <span>{s.en}<small lang="ta">{s.ta}</small></span>
            </li>
          ))}
        </ol>
      )}

      <div className="pr-card pr-summary">
        <p><strong>{job.pages} page{job.pages > 1 ? "s" : ""} × {job.copies}</strong> · {job.color ? "Colour" : "Black & white"} · {PAPERS[job.paper]?.label}{job.duplex ? " · double-sided" : ""}{job.lamination ? ` · lamination × ${job.lamination}` : ""}</p>
        <p className="pr-price">{job.price == null ? "Price told at the counter" : <>Pay at the counter: <strong>{rupees(job.price)}</strong></>}</p>
      </div>
      <UpiPay jobs={[{ ...job, id }]} />
      {error && <p className="pr-error">{error}</p>}
      <p className="pr-muted pr-center">Keep this page open, or come back to it: it updates by itself.</p>
      <p className="pr-ac-note">❄️ Sit and relax in our AC shop, or come back when your token is ready. <span lang="ta">AC கடையில் அமர்ந்து காத்திருக்கலாம்.</span></p>
      <button type="button" className="btn btn-outline pr-wide" onClick={onNew}>Print something else</button>
      {!window.matchMedia("(display-mode: standalone)").matches && /android/i.test(navigator.userAgent) && (
        <div className="pr-card pr-app-tip">
          <p><strong>📲 Next time, print straight from WhatsApp</strong></p>
          <p className="pr-muted">Add SP Xerox to your phone once. Then in WhatsApp open any PDF or photo, tap <b>Share</b> and pick <b>SP Xerox</b>.</p>
          <InstallApp />
        </div>
      )}
    </div>
  );
}
