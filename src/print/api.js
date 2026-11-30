import { SUPABASE_KEY, SUPABASE_URL, supabase } from "../lib/supabase";
import { DEFAULT_PRICES } from "./prices";
import { SITE } from "../data/site";
import { DOCX_TYPE } from "./word";

// Database calls for QR printing (tables and rules: supabase/print.sql).

export async function loadPrices() {
  if (!supabase) return DEFAULT_PRICES;
  const { data } = await supabase.from("shop_settings").select("value").eq("key", "prices").maybeSingle();
  return { ...DEFAULT_PRICES, ...(data?.value ?? {}) };
}

// fileType: "pdf" (made on the phone) or "docx" (a Word file sent as it is).
export const jobFilePath = (id, fileType = "pdf") => `jobs/${id}/print.${fileType === "docx" ? "docx" : "pdf"}`;
const CONTENT_TYPE = { pdf: "application/pdf", docx: DOCX_TYPE };

// Uploads a file straight to the private file store, reporting progress as it
// goes (the database client's own upload can't). Same address, keys and
// security rules as the client uses.
function uploadWithProgress(path, blob, contentType, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${SUPABASE_URL}/storage/v1/object/print-files/${path}`);
    xhr.setRequestHeader("apikey", SUPABASE_KEY);
    xhr.setRequestHeader("Authorization", `Bearer ${SUPABASE_KEY}`);
    xhr.setRequestHeader("Content-Type", contentType);
    xhr.setRequestHeader("x-upsert", "false");
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress?.(e.loaded, e.total); };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) { onProgress?.(blob.size, blob.size); resolve(); return; }
      let message = `error ${xhr.status}`;
      try { message = JSON.parse(xhr.responseText).message || message; } catch { /* not JSON */ }
      reject(new Error(message));
    };
    xhr.onerror = () => reject(new Error("the internet connection dropped"));
    xhr.ontimeout = () => reject(new Error("it took too long"));
    xhr.timeout = 10 * 60 * 1000;
    xhr.send(blob);
  });
}

// Creates the job, uploads its file, then confirms the upload.
// on({ stage, loaded, total }) reports each step: "register" → "upload" → "confirm".
// progress = { created } remembers how far it got, so "Try again" after a
// dropped connection re-uploads the same job instead of making a second one.
// Throws an Error with a customer-friendly message when something fails.
export async function submitJob(job, fileBytes, on = () => {}, progress = {}) {
  if (!supabase) throw new Error("Printing isn't switched on yet. Please send the file on WhatsApp or bring it to the counter.");
  const fileType = job.file_type === "docx" ? "docx" : "pdf";
  if (!progress.created) {
    on({ stage: "register" });
    let { error: insertError } = await supabase.from("print_jobs").insert(job);
    // Database not updated yet (supabase/print.sql not re-run): leave out the
    // newer columns and tell the shop in the note instead.
    if (insertError && /blank_pages|order_id/.test(insertError.message)) {
      const { blank_pages: n, order_id: order, ...rest } = job;
      const tell = [
        order ? "[One file of a bigger order: same name and number]" : "",
        n ? `[${n} blank back page${n === 1 ? "" : "s"} added for double-sided: keep ${n === 1 ? "it" : "them"}]` : "",
      ].filter(Boolean).join(" ");
      ({ error: insertError } = await supabase.from("print_jobs").insert({ ...rest, note: `${tell} ${rest.note || ""}`.trim().slice(0, 300) }));
    }
    if (insertError) {
      if (insertError.code === "42501") {
        throw new Error("We can't take print jobs right now. The shop may be closed, or this number has sent 5 jobs in the last hour. Please ask at the counter.");
      }
      if (/file_type/.test(insertError.message)) {
        throw new Error("Word files can't be sent yet. In Word, choose File → Save as → PDF, and send the PDF instead.");
      }
      throw new Error(`Couldn't send the job (${insertError.message}). Please try again.`);
    }
    progress.created = true;
  }
  const blob = new Blob([fileBytes], { type: CONTENT_TYPE[fileType] });
  on({ stage: "upload", loaded: 0, total: blob.size });
  try {
    await uploadWithProgress(jobFilePath(job.id, fileType), blob, CONTENT_TYPE[fileType], (loaded, total) => on({ stage: "upload", loaded, total }));
  } catch (err) {
    // Already there from an earlier try: carry on to the confirm step.
    if (!/exists|duplicate/i.test(err.message)) throw new Error(`The file didn't upload: ${err.message}. Check your internet and tap Try again.`);
  }
  on({ stage: "confirm" });
  const { data: ok, error: markError } = await supabase.rpc("mark_uploaded", { p_id: job.id });
  if (markError || ok !== true) throw new Error("The file uploaded but couldn't be confirmed. Please show your name at the counter.");
}

// The shop's UPI details, or null when switched off. Admin → Prices can change
// them; until it has been saved there, the shop's own UPI ID (SITE.upi) is used.
export async function loadPayment() {
  if (!supabase) return null;
  const { data } = await supabase.from("shop_settings").select("value").eq("key", "payment").maybeSingle();
  if (!data) return SITE.upi?.upi_id ? SITE.upi : null;
  return data.value?.upi_id ? data.value : null;
}

// A UPI payment link: opens the customer's UPI app (GPay, PhonePe, Paytm…) with
// the shop, amount and note filled in. The customer still approves it there.
export const upiLink = ({ upi_id, payee }, amount, note) =>
  `upi://pay?pa=${encodeURIComponent(upi_id)}&pn=${encodeURIComponent(payee || "Sri Palaniyandavar Xerox")}&am=${Number(amount).toFixed(2)}&cu=INR&tn=${encodeURIComponent(note)}`;

// Customer: "I have paid" (staff confirm it before marking Paid).
export async function sayPaid(id, ref) {
  const { data, error } = await supabase.rpc("customer_says_paid", { p_id: id, p_ref: ref || "" });
  if (error || data !== true) throw new Error("Couldn't tell the shop. Please show your payment at the counter.");
}

export async function jobStatus(id) {
  if (!supabase) return null;
  const { data, error } = await supabase.rpc("job_status", { p_id: id });
  if (error) throw error;
  return Array.isArray(data) ? data[0] ?? null : data;
}

// The customer's recent jobs on this phone, so the status page can be reopened.
const RECENT = "print-jobs";
export const recentJobs = () => {
  try { return JSON.parse(localStorage.getItem(RECENT) || "[]"); } catch { return []; }
};
export const forgetRecentJobs = () => { try { localStorage.removeItem(RECENT); } catch { /* storage blocked */ } };
export const jobLabel = (id) => recentJobs().find((j) => j.id === id)?.label || "";
// label: the file's name when the job is one file of an order (shown on the status page).
export const rememberJob = (id, label = "") => {
  try {
    const list = [{ id, at: Date.now(), ...(label ? { label } : {}) }, ...recentJobs().filter((j) => j.id !== id)].slice(0, 20);
    localStorage.setItem(RECENT, JSON.stringify(list));
  } catch { /* storage blocked */ }
};
