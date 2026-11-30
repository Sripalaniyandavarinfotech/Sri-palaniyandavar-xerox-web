import { useEffect, useMemo, useRef, useState } from "react";
import { SITE } from "../data/site";
import { HOURS, openStatus } from "../data/hours";
import { holidayMap, useLive } from "../data/live";
import { supabase } from "../lib/supabase";
import { DEFAULT_EDITS, jpegUpright, loadBitmap, printPixelsWide, renderEdited } from "./imaging";
import { MAX_PAGES, MIN_DPI, deepScanPdf, looksBlank, ok, printDpi, scanDocx, sniff, verifyPrintFile, warn } from "./fileCheck";
import { buildPrintPdf } from "./buildPdf";
import { openPdf, pageImage, pdfThumbnails } from "./pdfView";
import { PAPERS, priceFor, rupees, sheetsFor } from "./prices";
import { forgetRecentJobs, jobStatus, loadPrices, recentJobs, rememberJob, submitJob } from "./api";
import UploadPanel from "./UploadPanel";
import { forgetLastOrder, loadLastOrder, saveLastOrder } from "./lastOrder";
import { hidePageLoader } from "../pageLoader";
import ImageEditor from "./ImageEditor";
import PdfPages from "./PdfPages";
import JobStatus from "./JobStatus";
import FreeArrange from "./FreeArrange";
import { isDocx, isOldWord, readDocx } from "./word";
import { EMPTY_FREE, backBlanks, groupKeyOf, layoutFile, placeNew, sourcesOf, tidyFree, unplaced } from "./arrange";

// /print: the page customers open by scanning the QR code at the counter.
// Upload PDFs or photos → place them on A4 sheets (photos open the sheet
// editor straight away) → B&W or colour → name and mobile → send. The PDF is built here on the phone, so the preview is exactly
// what the shop prints. A Word file is sent as it is (alone, as its own job)
// and printed from Word at the shop. /print?job=<id> shows that job's token and status.

const MAX_FILE_MB = 25;
const PHONE_RE = /^[0-9+ -]{10,15}$/;
const CUSTOMER_KEY = "print-customer";
let nextId = 1;

// A random job id (UUID v4). crypto.randomUUID only exists on https and
// localhost, so phones opening the site over plain http on the shop network
// use getRandomValues instead (available everywhere).
function newJobId() {
  if (crypto.randomUUID) return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

const readCustomer = () => {
  try { return JSON.parse(localStorage.getItem(CUSTOMER_KEY) || "{}"); } catch { return {}; }
};

function useShopOpen() {
  const live = useLive();
  const [status, setStatus] = useState(() => openStatus(HOURS.main));
  useEffect(() => {
    const calc = () => setStatus(openStatus(HOURS.main, new Date(), holidayMap(live.holidays, "main")));
    calc();
    const t = setInterval(calc, 60_000);
    return () => clearInterval(t);
  }, [live.holidays]);
  return status;
}

function PrintBuilder({ onSent }) {
  const [items, setItems] = useState([]);
  const [adding, setAdding] = useState(false);
  const [free, setFree] = useState(EMPTY_FREE);
  const [arranging, setArranging] = useState(false);
  const [autoOpen, setAutoOpen] = useState(false);
  const [paper, setPaper] = useState("a4");
  const [color, setColor] = useState(false);
  const [copies, setCopies] = useState(1);
  const [duplex, setDuplex] = useState(false);
  const [between, setBetween] = useState(true); // double-sided: start each file on a new sheet
  const [laminate, setLaminate] = useState(false);
  // More than one file: "Same settings for all files" (on), or each file's own
  // layout and options (off). Each file is then sent as its own job, in one order.
  const [same, setSame] = useState(true);
  const [fileOpts, setFileOpts] = useState({}); // group key → { color, copies, duplex, laminate, layout }
  const pendingOpts = useRef(null); // "Print again": each file's own settings, set once the files are back
  const [note, setNote] = useState("");
  const saved = useMemo(readCustomer, []);
  const [name, setName] = useState(saved.name || "");
  const [phone, setPhone] = useState(saved.phone || "");
  const [prices, setPrices] = useState(null);
  const [built, setBuilt] = useState(null); // { parts: [{ key, name, opts, bytes, pageCount, blankPages, previews }] }
  const [building, setBuilding] = useState(false);
  const [buildError, setBuildError] = useState("");
  const [fileError, setFileError] = useState("");
  const [sendError, setSendError] = useState("");
  const [sending, setSending] = useState(false);
  const [upload, setUpload] = useState(null); // the sending panel's state
  // Step by step on one address (/print): 1 file, 2 layout, 3 options, 4 check, 5 send.
  // Each step is a history entry, so the phone's back button goes to the previous step.
  const [step, setStep] = useState(1);
  // "Print again": the last order kept on this phone (see lastOrder.js).
  const [lastOrder, setLastOrder] = useState(null);
  const [repeating, setRepeating] = useState(false);
  useEffect(() => { loadLastOrder().then(setLastOrder); }, []);
  useEffect(() => {
    history.replaceState({ ...(history.state || {}), wz: 1 }, "");
    const onPop = (e) => { if (e.state?.wz) setStep(e.state.wz); };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  const goStep = (n) => {
    if (n === step) return;
    setStep(n);
    history.pushState({ wz: n }, "");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const attempt = useRef(null); // { id, job, bytes, progress } kept for "Try again"
  const [editing, setEditing] = useState(null);
  const [touched, setTouched] = useState({});
  const [agreed, setAgreed] = useState(false);
  const fileRef = useRef(null);
  const camRef = useRef(null);
  const photoRef = useRef(null);
  const [photoOpen, setPhotoOpen] = useState(false); // photos are an option, opened on request
  const shop = useShopOpen();
  const shopOpen = !shop || shop.state === "open" || shop.state === "closing";
  const branch = new URLSearchParams(window.location.search).get("b") === "thoppampatti" ? "thoppampatti" : "main";

  useEffect(() => { loadPrices().then(setPrices).catch(() => setPrices(null)); }, []);

  const word = items.find((i) => i.kind === "word");
  const photoPaper = !word && paper === "photo_4x6";
  const paperKey = word && paper === "photo_4x6" ? "a4" : paper;
  const paperInfo = PAPERS[paperKey];
  const colorNow = photoPaper ? true : color;
  const duplexNow = duplex && !colorNow && paperInfo.duplex;

  // Everything (photos and PDF pages) lives on sheets. New pieces are placed
  // automatically; removed ones are dropped; pieces stay on their sheet.
  const sources = useMemo(() => sourcesOf(items), [items]);
  useEffect(() => {
    if (word) return;
    setFree((f) => tidyFree(placeNew(f, sources, paperKey), sources, paperKey));
  }, [sources, paperKey, word]);
  // Photos open the A4 sheet editor straight away.
  useEffect(() => {
    if (!autoOpen) return;
    setAutoOpen(false);
    if (sources.some((src) => src.kind === "image")) setArranging(true);
  }, [autoOpen, sources]);
  const missing = word ? [] : unplaced(free, sources);
  const hasPhotos = sources.some((src) => src.kind === "image");
  // The files as print sets: each PDF on its own, all photos together.
  const groups = useMemo(() => {
    if (word) return [];
    const out = [];
    for (const it of items) {
      const key = groupKeyOf(it);
      let g = out.find((x) => x.key === key);
      if (!g) { g = { key, name: it.kind === "image" ? "Photos" : it.name, kind: it.kind, items: [] }; out.push(g); }
      g.items.push(it);
    }
    return out;
  }, [items, word]);
  const multi = groups.length > 1;
  const perFile = multi && !same;
  const rawOpts = (key) => ({ color, copies, duplex, laminate, layout: 1, ...(perFile ? fileOpts[key] : null) });
  // A file's settings as they will print (photo paper is colour; double-sided is B&W only).
  const optsFor = (key) => {
    const o = rawOpts(key);
    const c = photoPaper ? true : o.color;
    return { ...o, color: c, duplex: o.duplex && !c && paperInfo.duplex, laminate: o.laminate && paperInfo.lamination };
  };
  const setOpt = (key, patch) => setFileOpts((m) => ({ ...m, [key]: { color, copies, duplex, laminate, layout: 1, ...m[key], ...patch } }));
  const chooseSame = (on) => {
    if (!on) setFileOpts((m) => Object.fromEntries(groups.map((g) => [g.key, { color, copies, duplex, laminate, layout: 1, ...m[g.key] }])));
    setSame(on);
  };
  const blankPlan = duplexNow && !word && !perFile ? backBlanks(free, sources, { between, copies }) : null;
  const showPhotos = photoOpen || hasPhotos;
  // Photos placed bigger than their pixels allow print blurry.
  const blurry = useMemo(() => {
    if (word) return [];
    const byKey = new Map(sources.map((src) => [src.key, src]));
    const worst = new Map();
    for (const sh of free.sheets) for (const pl of sh.placements) {
      const src = byKey.get(pl.src);
      if (src?.kind !== "image") continue;
      const dpi = printDpi(printPixelsWide(src.item.bitmap, src.item.edits) / ((pl.r ?? 0) % 180 ? src.aspect : 1), pl.w);
      if (dpi < MIN_DPI && dpi < (worst.get(src.key)?.dpi ?? Infinity)) worst.set(src.key, { name: src.name, dpi: Math.round(dpi) });
    }
    return [...worst.values()];
  }, [free, sources, word]);
  const allChecks = items.flatMap((i) => i.checks ?? []);

  // Colour can't go on A3 (the A3 printer is black & white).
  useEffect(() => { if (color && paper === "a3") setPaper("a4"); }, [color, paper]);

  // Add files. Each file is checked first (see fileCheck.js): what it really
  // is, anything risky inside it, and print quality. A scanning card shows each
  // real step as it happens; files that fail aren't added.
  const [scans, setScans] = useState([]);
  // Drag and drop: drop PDF, Word or photo files anywhere on the page (computers).
  const [dropping, setDropping] = useState(false);
  const addRef = useRef(null);
  addRef.current = (files) => addFiles(files);
  useEffect(() => {
    let depth = 0;
    const hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes("Files");
    const enter = (e) => { if (!hasFiles(e)) return; e.preventDefault(); depth++; setDropping(true); };
    const over = (e) => { if (hasFiles(e)) e.preventDefault(); };
    const leave = (e) => { if (!hasFiles(e)) return; depth = Math.max(0, depth - 1); if (!depth) setDropping(false); };
    const drop = (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth = 0;
      setDropping(false);
      if (e.dataTransfer.files.length) addRef.current(e.dataTransfer.files);
    };
    window.addEventListener("dragenter", enter);
    window.addEventListener("dragover", over);
    window.addEventListener("dragleave", leave);
    window.addEventListener("drop", drop);
    return () => {
      window.removeEventListener("dragenter", enter);
      window.removeEventListener("dragover", over);
      window.removeEventListener("dragleave", leave);
      window.removeEventListener("drop", drop);
    };
  }, []);
  const addFiles = async (fileList) => {
    setFileError("");
    setAdding(true);
    const added = [];
    const problems = [];
    for (const file of [...fileList]) {
      const scanId = `s${nextId++}`;
      const started = Date.now();
      let stepStart = Date.now();
      setScans((list) => [...list, { id: scanId, name: file.name || "File", thumb: "", status: "run", note: "", steps: { type: "run", safety: "wait", pages: "wait", quality: "wait" } }]);
      const patch = (p) => setScans((list) => list.map((c) => (c.id === scanId ? { ...c, ...p, steps: { ...c.steps, ...(p.steps || {}) } } : c)));
      // Each step shows for a moment so people can follow it (real work, short minimum).
      const step = async (done, next, state = "ok") => {
        const wait = 160 - (Date.now() - stepStart);
        if (wait > 0) await new Promise((r) => setTimeout(r, wait));
        stepStart = Date.now();
        patch({ steps: { [done]: state, ...(next ? { [next]: "run" } : {}) } });
      };
      const refuse = async (at, text) => {
        await step(at, null, "fail");
        patch({ status: "fail", note: text });
        problems.push(text);
        setTimeout(() => setScans((list) => list.filter((c) => c.id !== scanId)), 4500);
      };
      const accept = async (item, warned) => {
        await step("quality", null, warned ? "warn" : "ok");
        const wait = 650 - (Date.now() - started);
        if (wait > 0) await new Promise((r) => setTimeout(r, wait));
        patch({ status: warned ? "warn" : "ok", note: warned ? "Added, with notes" : "Safe to print" });
        added.push(item);
        setItems((list) => [...list, item]);
        setTimeout(() => setScans((list) => list.filter((c) => c.id !== scanId)), 900);
      };

      if (file.size > MAX_FILE_MB * 1024 * 1024) { await refuse("type", `"${file.name}" is bigger than ${MAX_FILE_MB} MB. Please send a smaller file.`); continue; }
      const kind = await sniff(file);
      const namedAs = /\.pdf$/i.test(file.name) ? "a PDF" : /\.(jpe?g|png|webp|heic|heif)$/i.test(file.name) ? "a photo" : /\.docx$/i.test(file.name) ? "a Word file" : "";
      const others = items.length + added.length;
      const hasWord = items.some((i) => i.kind === "word") || added.some((i) => i.kind === "word");
      if (kind === "program") { await refuse("type", `"${file.name}" is a program, not a document. It was not added.`); continue; }
      if (kind === "ole" || kind === "rtf" || isOldWord(file)) { await refuse("type", `"${file.name}" is an older Word file. Open it in Word and save it as .docx or PDF, then send that.`); continue; }
      const isWordFile = kind === "zip" && isDocx(file);
      if (kind === "zip" && !isWordFile) { await refuse("type", `"${file.name}" is a ZIP or other packed file. Send PDF, Word (.docx) or photo files.`); continue; }
      if (!["pdf", "jpeg", "png", "webp", "heic", "gif"].includes(kind) && !isWordFile) {
        await refuse("type", namedAs
          ? `"${file.name}" is named like ${namedAs}, but it isn't one inside. It may be damaged. Please send the original file.`
          : `"${file.name}" isn't a PDF, Word file or photo. Send PDF, DOCX, JPG or PNG files.`);
        continue;
      }
      if (isWordFile ? others > 0 : hasWord) {
        await refuse("type", "A Word file is sent on its own. Send it first, then send your other files as a second job (or remove the other files).");
        continue;
      }
      patch({ kind: isWordFile ? "word" : kind === "pdf" ? "pdf" : "image" });
      await step("type", "safety");
      try {
        if (isWordFile) {
          const bytes = new Uint8Array(await file.arrayBuffer());
          const checks = await scanDocx(bytes);
          const bad = checks.filter((c) => c.level === "block");
          if (bad.length) { await refuse("safety", `"${file.name}" wasn't added: ${bad.map((c) => c.text).join(" ")}`); continue; }
          await step("safety", "pages");
          const { pages: count } = await readDocx(bytes);
          await step("pages", "quality");
          await accept({ id: nextId++, kind: "word", name: file.name, bytes, pages: count, pagesFromFile: count != null, checks }, false);
        } else if (kind === "pdf") {
          const bytes = new Uint8Array(await file.arrayBuffer());
          const risks = await deepScanPdf(bytes);
          await step("safety", "pages", risks.length ? "warn" : "ok");
          const thumbs = await pdfThumbnails(bytes, 160, 60, looksBlank);
          if (thumbs[0]) patch({ thumb: thumbs[0] });
          const pdf = await openPdf(bytes);
          const count = pdf.numPages;
          if (count > MAX_PAGES) { await pdf.destroy(); await refuse("pages", `"${file.name}" has ${count} pages. A job can have up to ${MAX_PAGES}; please split it or ask at the counter.`); continue; }
          const sizes = [];
          for (let n = 1; n <= count; n++) {
            const pg = await pdf.getPage(n);
            const v = pg.getViewport({ scale: 1, rotation: pg.rotate });
            sizes.push({ w: v.width, h: v.height });
          }
          await pdf.destroy();
          patch({ pagesText: `${count} page${count === 1 ? "" : "s"}` });
          await step("pages", "quality");
          const checks = [ok(`Real PDF · ${count} page${count === 1 ? "" : "s"}`)];
          if (risks.length) checks.push(warn(`It had ${risks.join(", ")}. Only the pages are printed; these are left out.`));
          const blank = thumbs.flagged ?? [];
          if (blank.length) checks.push(warn(`Page${blank.length === 1 ? "" : "s"} ${blank.map((n) => n + 1).join(", ")} look${blank.length === 1 ? "s" : ""} blank. Switch ${blank.length === 1 ? "it" : "them"} off in "Pages" if not needed.`));
          await accept({ id: nextId++, kind: "pdf", name: file.name, bytes, thumbs, sizes, checks, pages: Array.from({ length: count }, (_, index) => ({ index, include: true, rotate: 0 })) }, checks.some((c) => c.level === "warn"));
        } else {
          await step("safety", "pages");
          const bitmap = await loadBitmap(file);
          // The original file, kept so an unedited photo prints at full quality.
          const original = kind === "jpeg" || kind === "png" ? new Uint8Array(await file.arrayBuffer()) : null;
          const raw = original && (kind === "png" || jpegUpright(original)) ? { bytes: original, type: kind } : null;
          const edits = { ...DEFAULT_EDITS };
          const thumb = renderEdited(bitmap, edits, { maxSide: 320 }).toDataURL("image/jpeg", 0.8);
          patch({ thumb });
          await step("pages", "quality");
          const w = bitmap.width ?? bitmap.naturalWidth, h = bitmap.height ?? bitmap.naturalHeight;
          const checks = [ok(`Real photo · ${w} × ${h} pixels`)];
          if (Math.min(w, h) < 600) checks.push(warn("Small photo: it will only print sharply at a small size (like passport or ID card)."));
          await accept({ id: nextId++, kind: "image", name: file.name || "Photo", bitmap, edits, checks, thumb, raw }, checks.length > 1);
        }
      } catch (err) {
        if (isWordFile) { await refuse("pages", `Couldn't read "${file.name}" as a Word file. In Word, save it as PDF and send the PDF.`); continue; }
        const locked = /password/i.test(String(err?.name) + String(err?.message));
        await refuse("pages", locked
          ? `"${file.name}" is password-protected. Remove the password, or ask at the counter.`
          : kind === "heic"
            ? `Couldn't open "${file.name}" (iPhone HEIC photo). Choose "Most compatible" in camera settings, or send a screenshot.`
            : `"${file.name}" looks damaged and couldn't be opened. Please send the original file.`);
      }
    }
    setFileError(problems.join("\n"));
    if (added.some((i) => i.kind === "image")) setAutoOpen(true);
    setAdding(false);
  };

  // What to build: one print file for everything, or one for each file.
  const specs = word || !items.length ? [] : perFile
    ? groups.map((g) => ({ key: g.key, name: g.name, items: g.items, opts: optsFor(g.key), between: false }))
    : [{ key: "all", name: "", items, opts: optsFor("all"), between }];
  // Only what changes the file itself rebuilds it (colour and copies only change the price,
  // except copies when double-sided, for the blank back page).
  const specKey = JSON.stringify(specs.map((sp) => [sp.key, sp.items.map((i) => i.id), sp.opts.duplex, sp.opts.duplex ? sp.opts.copies : 1, sp.between]));

  // Rebuild the print PDF (and its preview) shortly after any change.
  useEffect(() => {
    if (!items.length || items.some((i) => i.kind === "word")) { setBuilt(null); setBuildError(""); setBuilding(false); return undefined; }
    let cancelled = false;
    const t = setTimeout(async () => {
      setBuilding(true);
      setBuildError("");
      try {
        const parts = [];
        for (const sp of specs) {
          const o = sp.opts;
          let out;
          try {
            out = await buildPrintPdf(sp.items, { paper: paperKey, free, duplex: o.duplex, between: sp.between, copies: o.duplex ? o.copies : 1 });
          } catch (err) {
            if (specs.length > 1 && /Nothing on the sheets/.test(err?.message)) continue; // this file has nothing placed
            throw err;
          }
          const pdf = await openPdf(out.bytes);
          const previews = [];
          for (let n = 1; n <= Math.min(pdf.numPages, specs.length > 1 ? 8 : 12); n++) previews.push(await pageImage(pdf, n, 300));
          await pdf.destroy();
          parts.push({ key: sp.key, name: sp.name, opts: o, ...out, previews });
        }
        if (!parts.length) throw new Error("Nothing on the sheets yet. Open the A4 sheet editor and tap a photo or page to place it.");
        if (!cancelled) setBuilt({ parts });
      } catch (err) {
        if (!cancelled) { setBuilt(null); setBuildError(err?.message || "Couldn't prepare the pages."); }
      } finally {
        if (!cancelled) setBuilding(false);
      }
    }, 350);
    return () => { cancelled = true; clearTimeout(t); };
  }, [items, paperKey, free, specKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // Price and pages of each print set. Blank back pages are in the file but not charged.
  const partsInfo = (built?.parts ?? []).map((built1) => {
    const p = { ...built1, opts: optsFor(perFile ? built1.key : "all") }; // settings as chosen now
    const blanks = p.blankPages.length;
    const pg = p.pageCount - blanks;
    const lam = p.opts.laminate ? sheetsFor({ pages: p.pageCount, copies: p.opts.copies, duplex: p.opts.duplex }) : 0;
    return { ...p, blanks, pages: pg, lam, price: prices && pg ? priceFor({ color: p.opts.color, paper: paperKey, pages: pg, copies: p.opts.copies, lamination: lam, duplex: p.opts.duplex, blanks }, prices) : null };
  });
  const sum = (f) => partsInfo.reduce((n, p) => n + f(p), 0);
  const blanks = word ? 0 : sum((p) => p.blanks);
  const pages = word ? word.pages || 0 : sum((p) => p.pages);
  const lamination = word ? (laminate && paperInfo.lamination ? sheetsFor({ pages, copies, duplex: duplexNow }) : 0) : sum((p) => p.lam);
  const price = word
    ? (prices && pages ? priceFor({ color: colorNow, paper: paperKey, pages, copies, lamination, duplex: duplexNow }, prices) : null)
    : partsInfo.length && partsInfo.every((p) => p.price != null) ? sum((p) => p.price) : null;
  const colorAny = perFile ? groups.some((g) => optsFor(g.key).color) : colorNow;

  const move = (i, by) => setItems((list) => {
    const next = [...list];
    const [it] = next.splice(i, 1);
    next.splice(Math.min(Math.max(i + by, 0), next.length), 0, it);
    return next;
  });
  const remove = (i) => setItems((list) => list.filter((_, j) => j !== i));
  const finishEdit = (patch) => {
    setItems((list) => list.map((it) => {
      if (it.id !== editing.id) return it;
      if (it.kind === "image") return { ...it, edits: patch, thumb: renderEdited(it.bitmap, patch, { maxSide: 320 }).toDataURL("image/jpeg", 0.8) };
      return { ...it, pages: patch };
    }));
    setEditing(null);
  };

  const nameOk = name.trim().length > 0;
  const phoneOk = PHONE_RE.test(phone.trim());
  const fileReady = word ? word.pages > 0 : partsInfo.length > 0 && !building;
  const canSend = shopOpen && fileReady && nameOk && phoneOk && agreed && !sending && supabase;
  const setWordPages = (n) => setItems((list) => list.map((it) => (it.kind === "word" ? { ...it, pages: n } : it)));

  // Warn before leaving while a job is being sent.
  useEffect(() => {
    if (!sending) return undefined;
    const stay = (e) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", stay);
    return () => window.removeEventListener("beforeunload", stay);
  }, [sending]);

  // Sends (or, after "Try again", carries on sending) the prepared jobs: one,
  // or one per file in an order. Jobs already sent are skipped on "Try again".
  const runUpload = async () => {
    const a = attempt.current;
    const n = a.jobs.length;
    setSending(true);
    let stage = "check";
    let tag = "";
    const on = (u) => { stage = u.stage; setUpload({ ...u, part: tag }); };
    try {
      for (const [i, part] of a.jobs.entries()) {
        if (part.progress.done) continue;
        tag = n > 1 ? `File ${i + 1} of ${n} · ${part.label}` : "";
        on({ stage: "check" });
        if (!word) {
          const problem = await verifyPrintFile(part.bytes, part.job.pages + (part.job.blank_pages ?? 0));
          if (problem) throw new Error(problem);
        }
        await submitJob(part.job, part.bytes, on, part.progress);
        part.progress.done = true;
        rememberJob(part.job.id, n > 1 ? part.label : "");
      }
      try { localStorage.setItem(CUSTOMER_KEY, JSON.stringify({ name: name.trim(), phone: phone.trim() })); } catch { /* storage blocked */ }
      const sentName = word ? word.name : items.map((i) => i.name).join(", ");
      saveLastOrder({
        files: a.jobs.map((part) => ({
          name: word ? word.name : `${part.label.replace(/\.[^.]+$/, "")} (as printed).pdf`,
          type: word ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document" : "application/pdf",
          bytes: part.bytes,
          opts: { color: part.job.color, copies: part.job.copies, duplex: part.job.duplex, laminate: part.job.lamination > 0 },
        })),
        options: { paper: paperKey === "photo_4x6" ? "photo_4x6" : paper, color: colorNow, copies, duplex: duplexNow, between, laminate: !!lamination, note: note.trim(), wordPages: word?.pages ?? null, same: n === 1 },
        summary: `${sentName} · ${pages} page${pages === 1 ? "" : "s"} · ${n > 1 ? `${n} files, own settings` : `${colorNow ? "colour" : "black & white"} · ${copies} cop${copies === 1 ? "y" : "ies"}`}`,
      });
      tag = "";
      const tokens = [];
      for (const part of a.jobs) tokens.push((await jobStatus(part.job.id).catch(() => null))?.token);
      setUpload({ stage: "done", token: tokens.filter(Boolean).join(" · #"), count: n });
      setSending(false);
      setTimeout(() => onSent(a.jobs.map((part) => part.job.id).join(",")), 1800);
    } catch (err) {
      setUpload({ stage: "error", failedAt: stage, error: err.message, part: tag });
      setSending(false);
    }
  };

  const send = async () => {
    setTouched({ name: true, phone: true });
    if (!nameOk || !phoneOk || !fileReady) return;
    if (missing.length && !window.confirm(`${missing.length} of your photos or pages ${missing.length === 1 ? "is" : "are"} not on any sheet and won't print. Send anyway?`)) return;
    setSendError("");
    const common = { branch, name: name.trim(), phone: phone.trim(), note: note.trim() };
    const order = !word && partsInfo.length > 1 ? newJobId() : null;
    const jobs = word
      ? [{ job: { ...common, id: newJobId(), color: colorNow, copies, duplex: duplexNow, lamination, paper: paperKey, pages: word.pages, layout: "word", file_type: "docx" }, bytes: word.bytes, progress: {}, label: word.name }]
      : partsInfo.map((p) => ({
        job: {
          ...common, id: newJobId(), color: p.opts.color, copies: p.opts.copies, duplex: p.opts.duplex, lamination: p.lam,
          paper: p.paper, pages: p.pages, layout: "free",
          ...(p.blanks ? { blank_pages: p.blanks } : {}), ...(order ? { order_id: order } : {}),
        },
        bytes: p.bytes, progress: {}, label: p.name || items.map((i) => i.name).join(", "),
      }));
    attempt.current = { jobs };
    await runUpload();
  };

  const sheetCount = free.sheets.filter((sh) => sh.placements.length).length;
  // Worked out from the sheets straight away (the preview takes a moment to build).
  const sheetPrice = prices && sheetCount && !perFile ? priceFor({ color: colorNow, paper: paperKey, pages: sheetCount, copies, duplex: duplexNow, blanks: blankPlan?.blanks ?? 0, lamination: laminate && paperInfo.lamination ? sheetsFor({ pages: sheetCount + (blankPlan?.blanks ?? 0), copies, duplex: duplexNow }) : 0 }, prices) : null;
  const summary = `${sheetCount} page${sheetCount === 1 ? "" : "s"} to print${perFile ? "" : ` · ${sheetPrice != null ? rupees(sheetPrice) : colorNow ? "colour price at counter" : "—"}`}`;

  // "Forget me on this phone": removes everything this page keeps on the phone
  // (name and number, the last order for "Print again", recent job links, shared files).
  const [forgotten, setForgotten] = useState(false);
  const hasSaved = !!(lastOrder || saved.name || saved.phone || name || phone || recentJobs().length);
  const forgetMe = async () => {
    if (!window.confirm("Remove your name, number, last order and recent jobs from this phone? Jobs already sent to the shop are not affected.")) return;
    await forgetLastOrder();
    try { localStorage.removeItem(CUSTOMER_KEY); } catch { /* storage blocked */ }
    forgetRecentJobs();
    try { await caches?.delete("shared-files"); } catch { /* no cache storage */ }
    setLastOrder(null);
    setName("");
    setPhone("");
    setForgotten(true);
  };

  const printAgain = async () => {
    const o = lastOrder;
    if (!o) return;
    setRepeating(true);
    setPaper(o.options.paper || "a4");
    setColor(!!o.options.color);
    setCopies(o.options.copies || 1);
    setDuplex(!!o.options.duplex);
    setBetween(o.options.between ?? true);
    pendingOpts.current = o.options.same === false && o.files.length > 1 ? o.files.map((f) => f.opts) : null;
    setSame(!pendingOpts.current);
    setLaminate(!!o.options.laminate);
    setNote(o.options.note || "");
    await addFiles(o.files.map((f) => new File([f.bytes], f.name, { type: f.type })));
    if (o.options.wordPages) setItems((list) => list.map((it) => (it.kind === "word" ? { ...it, pages: it.pages || o.options.wordPages } : it)));
  };
  // Files shared to the installed app from WhatsApp or another app (public/sw.js
  // keeps them in the "shared-files" store): add them like chosen files.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("shared") !== "1" || !("caches" in window)) return;
    history.replaceState(history.state, "", "/print");
    (async () => {
      const cache = await caches.open("shared-files");
      const keys = await cache.keys();
      const files = [];
      for (const k of keys) {
        const res = await cache.match(k);
        files.push(new File([await res.blob()], decodeURIComponent(res.headers.get("x-file-name") || "shared file"), { type: res.headers.get("content-type") || "" }));
        await cache.delete(k);
      }
      if (files.length) addFiles(files);
      else setFileError("The shared file didn't arrive. Please choose it with the button below.");
    })().catch(() => setFileError("The shared file couldn't be opened. Please choose it with the button below."));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // After "Print again" has checked the file, go straight to the Check step.
  useEffect(() => {
    if (!repeating || !items.length || adding) return;
    setRepeating(false);
    if (pendingOpts.current) {
      const list = pendingOpts.current;
      pendingOpts.current = null;
      setFileOpts(Object.fromEntries(items.map((it, i) => [groupKeyOf(it), { color, copies, duplex, laminate, ...list[i], layout: 1 }])));
    }
    goStep(4);
  }, [repeating, items.length, adding]); // eslint-disable-line react-hooks/exhaustive-deps

  const STEPS = [
    { en: "Choose file", ta: "கோப்பு" },
    { en: "Layout", ta: "அமைப்பு" },
    { en: "Options", ta: "விருப்பம்" },
    { en: "Check", ta: "சரிபார்" },
    { en: "Send", ta: "அனுப்பு" },
  ];
  const scanning = adding || scans.some((c) => c.status === "run");
  const canGo = (n) => n === 1 || (items.length > 0 && !scanning);
  const nextBlocked = step === 1 ? (!items.length ? "Add a file to continue" : scanning ? "Checking your file…" : "") : step === 4 && word && !word.pages ? "Type the number of pages" : "";
  const priceShort = !pages ? "" : price == null ? (colorAny ? "Colour: price at counter" : "Price at counter") : rupees(price);

  const sameSwitch = multi && (
    <label className="pr-toggle pr-same">
      <input type="checkbox" checked={same} onChange={(e) => chooseSame(e.target.checked)} />
      <span>Same settings for all files<small>{same ? `Turn off to choose the layout and options for each of your ${groups.length} files` : "Each file has its own settings below, and is sent as its own job"}</small></span>
    </label>
  );
  const fileHead = (g, extra) => {
    const first = g.items[0];
    const thumb = g.kind === "image" ? first.thumb : first.thumbs?.[0];
    const count = g.kind === "image" ? `${g.items.length} photo${g.items.length === 1 ? "" : "s"}` : `${first.pages.filter((pg) => pg.include).length} page${first.pages.filter((pg) => pg.include).length === 1 ? "" : "s"}`;
    return (
      <div className="pr-fs-head">
        {thumb ? <img src={thumb} alt="" /> : <span className="pr-word-icon" aria-hidden="true">📄</span>}
        <div><strong>{g.name}</strong><small>{count}{extra ? ` · ${extra}` : ""}</small></div>
      </div>
    );
  };
  const previewRow = (p) => (
    <div className={`pr-previews ${p.opts.color ? "" : "is-bw"} ${building ? "is-busy" : ""}`} aria-busy={building}>
      {p.previews.map((src, i) => (p.blankPages.includes(i + 1)
        ? <span key={`${i}-blank`} className="pr-blank-page" style={{ "--i": Math.min(i, 6) }}><img src={src} alt={`Page ${i + 1}: back left blank`} /><small>Back left blank</small></span>
        : <img key={`${i}-${src.length}`} src={src} alt={`Page ${i + 1} preview`} style={{ "--i": Math.min(i, 6) }} />))}
      {p.pageCount > p.previews.length && <span className="pr-more">+{p.pageCount - p.previews.length} more</span>}
    </div>
  );
  const optsLine = (o) => `${o.color ? "colour" : "black & white"} · ${o.copies} cop${o.copies === 1 ? "y" : "ies"}${o.duplex ? " · double-sided" : ""}${o.laminate ? " · lamination" : ""}`;

  return (
    <div className={`pr-builder is-wizard at-step-${step}`}>
      <nav className="wz-head" aria-label="Steps">
        <p className="wz-now">Step {step} of 5 · <b>{STEPS[step - 1].en}</b> <span lang="ta">{STEPS[step - 1].ta}</span></p>
        <ol className="wz-tabs">
          {STEPS.map((st, i) => (
            <li key={st.en}>
              <button type="button" className={`wz-tab ${i + 1 === step ? "is-now" : i + 1 < step ? "is-done" : ""}`} data-step={i + 1}
                aria-current={i + 1 === step ? "step" : undefined} disabled={!canGo(i + 1)} onClick={() => goStep(i + 1)}>
                <span className="wz-dot">{i + 1 < step ? "✓" : i + 1}</span><span className="wz-label">{st.en}</span>
              </button>
            </li>
          ))}
        </ol>
        <span className="wz-bar" aria-hidden="true"><i style={{ width: `${((step - 1) / 4) * 100}%` }} /></span>
      </nav>

      {!shopOpen && (
        <p className="pr-closed" role="status">
          <strong>{shop.ta}</strong> {shop.en}. You can prepare your file now and send it when we're open.
        </p>
      )}
      {!supabase && <p className="pr-closed">Printing from phone isn't switched on yet. Please send your file on WhatsApp.</p>}

      {/* 1. Files */}
      <section className="pr-card" hidden={step !== 1}>
        <h2><span className="pr-num">1</span> Choose your PDF <small lang="ta">PDF கோப்பைத் தேர்வு செய்யவும்</small></h2>
        {lastOrder && !items.length && (
          <div className="pr-again">
            <span className="pr-again-icon" aria-hidden="true">🔁</span>
            <div>
              <strong>Print your last order again?</strong>
              <small>{lastOrder.summary} · {new Date(lastOrder.savedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</small>
            </div>
            <button type="button" className="btn btn-primary btn-sm" onClick={printAgain} disabled={adding}>Print again</button>
            <button type="button" className="pr-link" onClick={() => { forgetLastOrder(); setLastOrder(null); }}>Forget</button>
          </div>
        )}
        <button type="button" className="btn btn-primary pr-pdf-btn" onClick={() => fileRef.current.click()} disabled={adding}>
          {adding ? "Opening…" : <>📄 Choose PDF file<small>PDF கோப்பு · Word (.docx) also works</small></>}
        </button>
        <input ref={fileRef} type="file" hidden multiple accept="application/pdf,.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document" onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
        <p className="pr-muted">Up to {MAX_FILE_MB} MB each. You can choose more than one<span className="pr-drop-hint">, or drag files onto this page</span>.</p>
        {!showPhotos ? (
          <button type="button" className="pr-photo-toggle" onClick={() => setPhotoOpen(true)}>
            <span aria-hidden="true">📷</span>
            <span>Need to print a <b>photo, ID card copy or passport photo</b>? <u>Tap here</u><small lang="ta">புகைப்படம் / அடையாள அட்டை / பாஸ்போர்ட் போட்டோ</small></span>
          </button>
        ) : (
          <div className="pr-photo-box">
            <p><b>📷 Photos</b> · <span lang="ta">புகைப்படங்கள்</span><small>ID card copy, passport photos or any picture. They open on an A4 sheet to arrange.</small></p>
            <div className="pr-add">
              <button type="button" className="btn btn-outline" onClick={() => photoRef.current.click()} disabled={adding}>🖼 Choose photos</button>
              <button type="button" className="btn btn-outline" onClick={() => camRef.current.click()} disabled={adding}>📷 Take a photo</button>
            </div>
            {!hasPhotos && <button type="button" className="pr-link" onClick={() => setPhotoOpen(false)}>Hide photo options</button>}
          </div>
        )}
        <input ref={photoRef} type="file" hidden multiple accept="image/*" onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
        <input ref={camRef} type="file" hidden accept="image/*" capture="environment" onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
        {fileError && <p className="pr-error pr-file-error" role="alert">{fileError}</p>}
        {scans.length > 0 && (
          <ul className="pr-scanning" aria-live="polite" aria-label="Checking your files">
            {scans.map((c) => (
              <li key={c.id} className={`sc sc-${c.status}`}>
                <span className={`sc-thumb ${c.status === "run" ? "is-scanning" : ""}`} aria-hidden="true">
                  {c.thumb ? <img src={c.thumb} alt="" /> : <span className="sc-icon">{c.kind === "word" ? "W" : c.kind === "image" ? "🖼" : "📄"}</span>}
                  <i className="sc-beam" />
                </span>
                <div className="sc-body">
                  <strong>{c.name}</strong>
                  <ol className="sc-steps">
                    {[["type", "File type", "வகை"], ["safety", "Safety scan", "பாதுகாப்பு"], ["pages", c.kind === "image" ? "Reading photo" : c.pagesText ? `Pages · ${c.pagesText}` : "Reading pages", "பக்கங்கள்"], ["quality", "Print quality", "தரம்"]].map(([k, en, ta]) => (
                      <li key={k} className={`is-${c.steps[k]}`}>
                        <span aria-hidden="true">{{ ok: "✓", warn: "⚠", fail: "✕", run: "", wait: "" }[c.steps[k]]}</span>{en}<small lang="ta"> · {ta}</small>
                      </li>
                    ))}
                  </ol>
                  {c.status !== "run" && <p className="sc-result">{c.status === "ok" ? "✓ " : c.status === "warn" ? "⚠ " : "✕ Not added: "}{c.note}</p>}
                </div>
              </li>
            ))}
          </ul>
        )}
        {(hasSaved || forgotten) && !items.length && (
          <p className="pr-forget">
            {forgotten
              ? <span role="status">✓ Done. Nothing about you is kept on this phone now.</span>
              : <button type="button" className="pr-link" onClick={forgetMe}>🧹 Forget me on this phone</button>}
          </p>
        )}
        {items.length > 0 && (
          <p className={`pr-scan ${allChecks.some((c) => c.level === "warn") ? "has-warn" : ""}`} role="status">
            🛡 <b>File check done</b> · {items.length} file{items.length === 1 ? "" : "s"} checked for type, safety and print quality
            {allChecks.some((c) => c.level === "warn") ? " · see notes below" : " · all good"}
          </p>
        )}
        {items.length > 0 && (
          <ul className="pr-files">
            {items.map((it, i) => (
              <li key={it.id}>
                {it.kind === "word" ? <span className="pr-word-icon" aria-hidden="true">W</span> : <img src={it.kind === "image" ? it.thumb : it.thumbs[0]} alt="" />}
                <div className="pr-file-info">
                  <strong>{it.name}</strong>
                  <span className="pr-muted">{it.kind === "pdf" ? `${it.pages.filter((p) => p.include).length} of ${it.pages.length} pages` : it.kind === "word" ? `Word file${it.pages ? ` · ${it.pages} page${it.pages === 1 ? "" : "s"}` : ""}` : "Photo"}</span>
                </div>
                <div className="pr-file-actions">
                  {it.kind !== "word" && <button type="button" className="btn btn-outline btn-sm" onClick={() => setEditing(it)}>{it.kind === "pdf" ? "Pages" : "Edit"}</button>}
                  <button type="button" className="pr-icon" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Move ${it.name} up`}>↑</button>
                  <button type="button" className="pr-icon" onClick={() => move(i, 1)} disabled={i === items.length - 1} aria-label={`Move ${it.name} down`}>↓</button>
                  <button type="button" className="pr-icon pr-remove" onClick={() => remove(i)} aria-label={`Remove ${it.name}`}>×</button>
                </div>
                {it.checks?.length > 0 && (
                  <span className="pr-checks" aria-label={`File check for ${it.name}`}>
                    {it.checks.map((c, k) => <span key={k} className={`is-${c.level}`}>{c.level === "ok" ? "✓" : c.level === "warn" ? "⚠" : "✕"} {c.text}</span>)}
                  </span>
                  )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* 2. Sheets */}
      <section className="pr-card" hidden={step !== 2}>
        <h2><span className="pr-num">2</span> {word ? "Paper" : "Layout"} <small lang="ta">{word ? "காகிதம்" : "அமைப்பு"}</small></h2>
        {!word && sameSwitch}
        {word ? (
          <p className="pr-muted pr-word-note">Word files print exactly as you made them, one page per side. Choose the paper your document is set to.</p>
        ) : perFile ? (
          <ul className="pr-filesets" aria-label="Layout for each file">
            {groups.map((g) => {
              const o = optsFor(g.key);
              return (
                <li key={g.key} className="pr-fileset">
                  {fileHead(g)}
                  {g.kind === "pdf" ? (
                    <>
                      <div className="pr-seg" role="radiogroup" aria-label={`Pages per sheet for ${g.name}`}>
                        <span className="pr-seg-label">Pages per sheet</span>
                        {[1, 2, 4].map((n) => (
                          <button key={n} type="button" role="radio" aria-checked={o.layout === n} className={o.layout === n ? "is-on" : ""}
                            onClick={() => { setFree((f) => layoutFile(f, sources, g.key, n, paperKey)); setOpt(g.key, { layout: n }); }}>{n}</button>
                        ))}
                      </div>
                      <div className="pr-fs-actions">
                        <button type="button" className="btn btn-outline btn-sm" onClick={() => setEditing(g.items[0])}>Choose pages</button>
                        <button type="button" className="pr-link" onClick={() => setArranging(true)}>Arrange by hand</button>
                      </div>
                    </>
                  ) : (
                    <button type="button" className="btn btn-outline btn-sm" onClick={() => setArranging(true)}>✋ Open A4 sheet editor</button>
                  )}
                </li>
              );
            })}
          </ul>
        ) : !hasPhotos ? (
          <div className="pr-pdf-layout">
            <p>✓ Each page prints on its own sheet, <b>exactly like your PDF</b>. <small lang="ta">ஒவ்வொரு பக்கமும் தனித் தாளில்.</small></p>
            <button type="button" className="btn btn-outline btn-sm" disabled={!sources.length} onClick={() => setArranging(true)}>More layouts: 2 or 4 pages on one sheet</button>
          </div>
        ) : (
          <div className="pr-arrange">
            <button type="button" className="btn btn-primary" disabled={!sources.length} onClick={() => setArranging(true)}>✋ Open A4 sheet editor</button>
            <span className="pr-muted">
              {sources.length
                ? `${sources.length} photo${sources.length === 1 ? "" : "s"}/page${sources.length === 1 ? "" : "s"} on ${sheetCount} sheet${sheetCount === 1 ? "" : "s"} · move, resize, 2 or 4 per sheet, ID card`
                : "Add a file first"}
            </span>
          </div>
        )}
        {blurry.map((b) => (
          <p key={b.name} className="pr-warn" role="status">
            ⚠ <b>{b.name}</b> will print at about {b.dpi} dpi and may look blurry. Make it smaller on the sheet, or send a clearer photo.
          </p>
        ))}
        {missing.length > 0 && (
          <p className="pr-error pr-missing" role="alert">
            {missing.length} photo{missing.length === 1 ? "" : "s"}/page{missing.length === 1 ? "" : "s"} not on any sheet, so {missing.length === 1 ? "it" : "they"} won't print.{" "}
            <button type="button" className="pr-link" onClick={() => setArranging(true)}>Place {missing.length === 1 ? "it" : "them"}</button>
          </p>
        )}
        <div className="pr-seg" role="radiogroup" aria-label="Paper size">
          <span className="pr-seg-label">Paper</span>
          {(hasPhotos ? ["a4", "legal", "a3", "photo_4x6"] : ["a4", "legal", "a3"]).map((p) => (
            <button key={p} type="button" role="radio" aria-checked={paperKey === p} className={paperKey === p ? "is-on" : ""}
              disabled={p === "a3" && color} onClick={() => setPaper(p)}>{PAPERS[p].label}</button>
          ))}
        </div>
        {photoPaper && <p className="pr-muted">Photo paper prints in colour. For passport photos: open the sheet editor, tap the photo, choose <b>Passport</b>, then <b>Fill sheet with copies</b>.</p>}
      </section>

      {/* 3. Print options */}
      <section className="pr-card" hidden={step !== 3}>
        <h2><span className="pr-num">3</span> Print options <small lang="ta">பிரிண்ட் விருப்பங்கள்</small></h2>
        {sameSwitch}
        {perFile ? (
          <ul className="pr-filesets" aria-label="Options for each file">
            {groups.map((g) => {
              const o = optsFor(g.key);
              const pi = partsInfo.find((p) => p.key === g.key);
              return (
                <li key={g.key} className="pr-fileset">
                  {fileHead(g, pi ? (pi.price != null ? rupees(pi.price) : o.color ? "colour price at counter" : "price at counter") : "")}
                  <div className="pr-seg" role="radiogroup" aria-label={`Colour for ${g.name}`}>
                    <button type="button" role="radio" aria-checked={!o.color} className={!o.color ? "is-on" : ""} disabled={photoPaper} onClick={() => setOpt(g.key, { color: false })}>⚫ Black & white</button>
                    <button type="button" role="radio" aria-checked={o.color} className={o.color ? "is-on" : ""} disabled={paperKey === "a3"} onClick={() => setOpt(g.key, { color: true })}>🎨 Colour</button>
                  </div>
                  <div className="pr-opts">
                    <div className="pr-copies">
                      <span>Copies</span>
                      <div>
                        <button type="button" className="pr-icon" onClick={() => setOpt(g.key, { copies: Math.max(1, o.copies - 1) })} aria-label={`Fewer copies of ${g.name}`}>−</button>
                        <output aria-live="polite">{o.copies}</output>
                        <button type="button" className="pr-icon" onClick={() => setOpt(g.key, { copies: Math.min(50, o.copies + 1) })} aria-label={`More copies of ${g.name}`}>+</button>
                      </div>
                    </div>
                    <label className={`pr-toggle ${o.color || !paperInfo.duplex ? "is-disabled" : ""}`}>
                      <input type="checkbox" checked={o.duplex} disabled={o.color || !paperInfo.duplex} onChange={(e) => setOpt(g.key, { duplex: e.target.checked })} aria-label={`Double-sided for ${g.name}`} />
                      <span>Double-sided<small>{o.color ? "Black & white only" : pi?.blanks ? "Odd number of pages: the last page's back is left blank (free), so each copy starts on a new sheet" : "Prints on both sides of the paper"}</small></span>
                    </label>
                    <label className={`pr-toggle ${!paperInfo.lamination ? "is-disabled" : ""}`}>
                      <input type="checkbox" checked={o.laminate} disabled={!paperInfo.lamination} onChange={(e) => setOpt(g.key, { laminate: e.target.checked })} aria-label={`Lamination for ${g.name}`} />
                      <span>Lamination<small>{paperInfo.lamination ? `${rupees(prices?.[`lam_${paperKey}`])} per sheet` : "For A4 and Legal only"}</small></span>
                    </label>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (<>
        <div className="pr-seg" role="radiogroup" aria-label="Colour">
          <button type="button" role="radio" aria-checked={!colorNow} className={!colorNow ? "is-on" : ""} disabled={photoPaper} onClick={() => setColor(false)}>⚫ Black & white</button>
          <button type="button" role="radio" aria-checked={colorNow} className={colorNow ? "is-on" : ""} onClick={() => setColor(true)}>🎨 Colour</button>
        </div>
        <div className="pr-opts">
          <div className="pr-copies">
            <span>Copies · நகல்கள்</span>
            <div>
              <button type="button" className="pr-icon" onClick={() => setCopies((c) => Math.max(1, c - 1))} aria-label="Fewer copies">−</button>
              <output aria-live="polite">{copies}</output>
              <button type="button" className="pr-icon" onClick={() => setCopies((c) => Math.min(50, c + 1))} aria-label="More copies">+</button>
            </div>
          </div>
          <label className={`pr-toggle ${colorNow || !paperInfo.duplex ? "is-disabled" : ""}`}>
            <input type="checkbox" checked={duplexNow} disabled={colorNow || !paperInfo.duplex} onChange={(e) => setDuplex(e.target.checked)} />
            <span>Double-sided · இருபுறம்<small>{colorNow ? "Black & white only" : "Prints on both sides of the paper"}</small></span>
          </label>
          {blankPlan?.breaks > 0 && (
            <label className="pr-toggle pr-sub-toggle">
              <input type="checkbox" checked={between} onChange={(e) => setBetween(e.target.checked)} />
              <span>Start each file on a new sheet<small>{between
                ? `Adds a blank back page after ${blankPlan.breaks === 1 ? "a file" : "files"} with an odd number of pages, so the next file doesn't print on its back. Blank pages are free.`
                : "Off: the next file starts on the back of the last page."}</small></span>
            </label>
          )}
          <label className={`pr-toggle ${!paperInfo.lamination ? "is-disabled" : ""}`}>
            <input type="checkbox" checked={laminate && paperInfo.lamination} disabled={!paperInfo.lamination} onChange={(e) => setLaminate(e.target.checked)} />
            <span>Lamination · லேமினேஷன்<small>{paperInfo.lamination ? `Each sheet laminated (${rupees(prices?.[`lam_${paperKey}`])} per sheet)` : "For A4 and Legal only"}</small></span>
          </label>
        </div>
        </>)}
        <label className="pr-field"><span>Note for the shop <small>(optional)</small></span>
          <input value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Please staple, or spiral binding" /></label>
      </section>

      {/* Preview */}
      <section className="pr-card" hidden={step !== 4}>
        <h2><span className="pr-num">4</span> Check the preview <small lang="ta">சரிபார்க்கவும்</small></h2>
        {!items.length ? (
          <p className="pr-muted">Add a file above to see how it will print.</p>
        ) : word ? (
          <div className="pr-word">
            <p><strong>No preview for Word files.</strong> The shop opens your file in Microsoft Word and prints it as it is. <span lang="ta">கடையில் Word-ல் திறந்து அப்படியே பிரிண்ட் செய்யப்படும்.</span></p>
            <label className="pr-field pr-word-pages"><span>Pages in your file · பக்கங்கள்</span>
              <input type="number" min="1" max="200" inputMode="numeric" value={word.pages ?? ""} placeholder="e.g. 3"
                onChange={(e) => setWordPages(e.target.value === "" ? null : Math.min(200, Math.max(1, Math.round(Number(e.target.value)) || 1)))} aria-invalid={!word.pages} />
              <small>{word.pagesFromFile ? "Read from your file. The shop checks it when printing." : "Your file doesn't say how many pages it has. Please type it; the shop checks it when printing."}</small>
            </label>
            <p className="pr-muted">Want to see exactly how it prints? In Word choose <b>File → Save as → PDF</b> and send the PDF instead.</p>
          </div>
        ) : buildError ? (
          <p className="pr-error" role="alert">{buildError}</p>
        ) : (
          <>
            <p className="pr-muted" aria-live="polite">{building && !partsInfo.length ? "Preparing pages… · பக்கங்கள் தயாராகின்றன" : `${pages} page${pages === 1 ? "" : "s"}${blanks ? ` + ${blanks} blank back page${blanks === 1 ? "" : "s"} (free)` : ""} · ${paperInfo.label}${perFile ? ` · ${partsInfo.length} files, each sent as its own job` : colorNow ? " · colour" : " · black & white"}`}</p>
            {!partsInfo.length ? (
              <div className="pr-previews" aria-busy="true">
                {Array.from({ length: Math.min(Math.max(sheetCount, 1), 4) }, (_, i) => (
                  <span key={`skel${i}`} className={`pr-skel ${(free.sheets.filter((sh) => sh.placements.length)[i]?.orientation === "landscape") ? "is-wide" : ""}`} aria-hidden="true"><i /><i /><i /></span>
                ))}
              </div>
            ) : perFile ? partsInfo.map((p) => (
              <div key={p.key} className="pr-part">
                <p className="pr-part-head"><strong>{p.name}</strong><span>{p.pages} page{p.pages === 1 ? "" : "s"}{p.blanks ? ` + ${p.blanks} blank` : ""} · {optsLine(p.opts)} · <b>{p.price != null ? rupees(p.price) : "price at counter"}</b></span></p>
                {previewRow(p)}
              </div>
            )) : previewRow(partsInfo[0])}
          </>
        )}
        {items.length > 0 && (
          <dl className="pr-summary-list" aria-label="Your print job">
            <div><dt>Files · கோப்புகள்</dt><dd>{items.map((i) => i.name).join(", ")}</dd><button type="button" className="pr-link" onClick={() => goStep(1)}>Change</button></div>
            <div><dt>Layout · அமைப்பு</dt><dd>{word ? "As in your Word file" : hasPhotos ? `${sheetCount} sheet${sheetCount === 1 ? "" : "s"} arranged` : "One page per sheet"} · {paperInfo.label}</dd><button type="button" className="pr-link" onClick={() => goStep(2)}>Change</button></div>
            <div><dt>Print · பிரிண்ட்</dt><dd>{perFile ? "Own settings for each file" : <>{colorNow ? "Colour" : "Black & white"} · {copies} cop{copies === 1 ? "y" : "ies"}{duplexNow ? " · double-sided" : ""}{blanks ? " · each file on a new sheet" : ""}{lamination ? " · lamination" : ""}</>}</dd><button type="button" className="pr-link" onClick={() => goStep(3)}>Change</button></div>
            <div className="is-total"><dt>Total · மொத்தம்</dt><dd>{!pages ? "—" : price == null ? (colorAny ? "Colour price at counter" : "Price at counter") : rupees(price)}</dd></div>
          </dl>
        )}
      </section>

      {/* Details + send */}
      <section className="pr-card" hidden={step !== 5}>
        <h2><span className="pr-num">5</span> Your details <small lang="ta">உங்கள் விவரம்</small></h2>
        <div className="pr-two">
          <label className="pr-field"><span>Name · பெயர்</span>
            <input value={name} maxLength={60} autoComplete="name" onChange={(e) => setName(e.target.value)} onBlur={() => setTouched((t) => ({ ...t, name: true }))} aria-invalid={touched.name && !nameOk} />
            {touched.name && !nameOk && <small className="pr-error">Enter your name so we can call it out.</small>}
          </label>
          <label className="pr-field"><span>Mobile · மொபைல்</span>
            <input value={phone} type="tel" inputMode="tel" autoComplete="tel" placeholder="10-digit mobile number" onChange={(e) => setPhone(e.target.value)} onBlur={() => setTouched((t) => ({ ...t, phone: true }))} aria-invalid={touched.phone && !phoneOk} />
            {touched.phone && !phoneOk && <small className="pr-error">Enter a 10-digit mobile number.</small>}
          </label>
        </div>
        <div className="pr-total">
          <span>Total · மொத்தம்</span>
          <strong key={`${pages}-${price}-${colorAny}`} className="pr-total-num">{!pages ? "—" : price == null ? (colorAny ? "Colour price at counter" : "Price at counter") : rupees(price)}</strong>
          <small>{pages && perFile ? `${partsInfo.length} files · ${pages} page${pages === 1 ? "" : "s"} · each file is its own job · pay at the counter` : pages ? `${pages} page${pages === 1 ? "" : "s"}${duplexNow && !word ? ` on ${sheetsFor({ pages: pages + blanks, copies: 1, duplex: true })} sheet${sheetsFor({ pages: pages + blanks, copies: 1, duplex: true }) === 1 ? "" : "s"} (both sides)` : ""} × ${copies} cop${copies === 1 ? "y" : "ies"}${lamination ? ` + lamination × ${lamination}` : ""} · pay at the counter` : word ? "Type the number of pages to see the price" : "Add a file to see the price"}</small>
        </div>
        <label className="pr-consent">
          <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
          <span>
            <span>
              I agree to the <a href="/terms" target="_blank" rel="noopener">Terms</a> and <a href="/privacy" target="_blank" rel="noopener">Privacy Policy</a>.
              My file is deleted 2 hours after printing; my name and number are kept 90 days.
            </span>
            <small lang="ta">விதிமுறைகளை ஏற்கிறேன். பிரிண்ட் செய்த 2 மணி நேரத்தில் கோப்பு நீக்கப்படும்.</small>
          </span>
        </label>
        {sendError && <p className="pr-error" role="alert">{sendError}</p>}
        <button type="button" className="btn btn-marigold pr-send" disabled={!canSend} onClick={send}>
          {sending ? "Sending…" : !shopOpen ? "Shop is closed now" : "Send to print"}
        </button>
      </section>

      <div className="wz-nav">
        {step > 1 ? <button type="button" className="btn btn-outline wz-back" onClick={() => history.back()}>‹ Back</button> : <span />}
        {priceShort && step > 1 && <span className="wz-price">{priceShort}<small>{pages} page{pages === 1 ? "" : "s"}</small></span>}
        {step < 5 && (
          <button type="button" className="btn btn-primary wz-next" disabled={!!nextBlocked} onClick={() => goStep(step + 1)}>
            {nextBlocked || <>Next: {STEPS[step].en} ›<small lang="ta">{STEPS[step].ta}</small></>}
          </button>
        )}
      </div>

      {arranging && !word && (
        <FreeArrange sources={sources} paper={paperKey} free={free} onChange={setFree} summary={summary}
          onClose={() => setArranging(false)} onEditPhoto={(item) => setEditing(item)} />
      )}
      {editing?.kind === "image" && (
        <ImageEditor item={editing} onCancel={() => setEditing(null)} onDone={finishEdit}
          onPlaceOnSheet={arranging ? undefined : (edits) => { finishEdit(edits); setArranging(true); }} />
      )}
      {dropping && (
        <div className="pr-drop" aria-hidden="true">
          <div><span>📄</span><strong>Drop your files here</strong><small lang="ta">கோப்புகளை இங்கே விடுங்கள்</small><small>PDF, Word or photos</small></div>
        </div>
      )}
      {upload && (
        <UploadPanel state={upload} onRetry={runUpload}
          onClose={() => { setUpload(null); setSendError(upload.error || ""); }} />
      )}
      {editing?.kind === "pdf" && <PdfPages item={editing} onCancel={() => setEditing(null)} onDone={finishEdit} />}
    </div>
  );
}

export default function PrintPage() {
  const [jobId, setJobId] = useState(() => new URLSearchParams(window.location.search).get("job"));

  useEffect(() => {
    document.title = `Print from your phone – ${SITE.name}`;
    hidePageLoader();
    const m = document.createElement("meta");
    m.name = "robots";
    m.content = "noindex";
    document.head.append(m);
    const onPop = () => setJobId(new URLSearchParams(window.location.search).get("job"));
    window.addEventListener("popstate", onPop);
    return () => { m.remove(); window.removeEventListener("popstate", onPop); };
  }, []);

  const go = (id) => {
    const url = id ? `/print?job=${id}` : "/print";
    history.pushState(null, "", url);
    setJobId(id);
    window.scrollTo(0, 0);
  };

  return (
    <div className="pr">
      <header className="pr-head">
        <a href="/" className="pr-brand">
          <img src="/logo-128.webp" alt="" width="40" height="40" />
          <span><strong>{SITE.name}</strong><small lang="ta">போனிலிருந்து பிரிண்ட் · Print from your phone</small></span>
        </a>
      </header>
      <main className="pr-main">
        {jobId ? <JobStatus id={jobId} onNew={() => go(null)} /> : <PrintBuilder onSent={go} />}
      </main>
    </div>
  );
}
