import { useRef, useState } from "react";
import { ENQUIRY_ENDPOINT, SITE } from "../data/site";
import { GROUPS, SERVICES } from "../data/services";
import { BRANCHES, NEEDED, neededPath } from "../data/needed";
import Logo from "./Logo";

// "Tell us before you come": the customer says who they are, what they need,
// which branch and which day, so the counter can be ready. Sent by email
// (FormSubmit, as before) or by WhatsApp with the message typed out.
// No file uploads on purpose: Aadhaar copies and certificates never go online.

// Certificates first (each has a checklist page), then the other services by group.
const CERTS = NEEDED.filter((n) => n.kind !== "services");
const serviceLabel = (value) => {
  const [kind, id] = value.split(":");
  if (kind === "doc") { const n = NEEDED.find((x) => x.slug === id); return n ? `${n.en} (${n.ta})` : value; }
  const s = SERVICES.find((x) => x.id === id);
  return s ? `${s.title} (${s.ta})` : value;
};

const today = () => new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10); // date in India

function readForm(form) {
  const f = new FormData(form);
  return {
    name: f.get("name")?.toString().trim(),
    phone: f.get("phone")?.toString().trim(),
    service: f.get("service")?.toString(),
    branch: f.get("branch")?.toString(),
    day: f.get("day")?.toString(),
    note: f.get("note")?.toString().trim(),
  };
}

function whatsappLink(v) {
  const lines = [
    "*Visit request · வருகை தகவல்*",
    `Name: ${v.name}`,
    `Phone: ${v.phone}`,
    `Service: ${serviceLabel(v.service)}`,
    `Branch: ${v.branch}`,
    v.day ? `Coming on: ${v.day}` : "",
    v.note ? `Note: ${v.note}` : "",
  ].filter(Boolean);
  return `${SITE.whatsapp}?text=${encodeURIComponent(lines.join("\n"))}`;
}

export default function Enquiry() {
  const formRef = useRef(null);
  // idle | sending | sent | error
  const [status, setStatus] = useState("idle");
  const [errorText, setErrorText] = useState("");
  const [sentService, setSentService] = useState("");

  const onSubmit = async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const v = readForm(form);
    setStatus("sending");
    setErrorText("");
    try {
      const body = new FormData();
      body.append("_subject", `Visit request: ${serviceLabel(v.service)} – ${v.name}`);
      body.append("_template", "table");
      body.append("_honey", new FormData(form).get("_honey") || "");
      body.append("Name", v.name);
      body.append("Phone", v.phone);
      body.append("Service", serviceLabel(v.service));
      body.append("Branch", v.branch);
      body.append("Coming on", v.day || "Not decided");
      body.append("Note", v.note || "-");
      const res = await fetch(ENQUIRY_ENDPOINT, { method: "POST", headers: { Accept: "application/json" }, body });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || String(data.success) === "false") throw new Error(data.message);
      setSentService(v.service);
      form.reset();
      setStatus("sent");
    } catch (err) {
      setErrorText(err?.message || "");
      setStatus("error");
    }
  };

  const sendOnWhatsApp = () => {
    const form = formRef.current;
    if (!form.reportValidity()) return;
    window.open(whatsappLink(readForm(form)), "_blank", "noopener");
  };

  const docSlug = sentService.startsWith("doc:") ? sentService.slice(4) : null;

  return (
    <section className="section tint enquiry" id="enquiry">
      <div className="container">
        <header className="sec-head">
          <h2><span lang="ta">வருவதற்கு முன் சொல்லுங்கள்</span><span className="en">Tell us before you come</span></h2>
          <p>Tell us what you need and when you're coming, and we'll have things ready. We'll call you back if anything else is needed.</p>
        </header>
        <div className="enquiry-card">
          {status === "sent" ? (
            <div className="enquiry-done" role="status">
              <h3>Request sent · அனுப்பப்பட்டது</h3>
              <p>Thank you. We'll call you on the number you gave.</p>
              {docSlug ? (
                <a className="btn btn-primary" href={neededPath(docSlug)}>See the documents to bring</a>
              ) : (
                <p className="muted">Bring your original documents and a photocopy of each.</p>
              )}
              <button type="button" className="btn btn-plain" onClick={() => setStatus("idle")}>Send another</button>
            </div>
          ) : (
            <form ref={formRef} className="enquiry-form" onSubmit={onSubmit}>
              <input type="text" name="_honey" className="hp" tabIndex={-1} autoComplete="off" aria-hidden="true" />
              <label>
                <span>Name · பெயர்</span>
                <input type="text" name="name" required autoComplete="name" placeholder="Your name" />
              </label>
              <label>
                <span>Phone · தொலைபேசி</span>
                <input
                  type="tel" name="phone" required autoComplete="tel" inputMode="tel"
                  pattern="[0-9+\s\-]{10,15}" title="Enter a valid phone number" placeholder="10-digit mobile number"
                />
              </label>
              <label className="full">
                <span>What do you need? · என்ன சேவை?</span>
                <select name="service" required defaultValue="">
                  <option value="" disabled>Choose a service</option>
                  <optgroup label="Certificates · சான்றிதழ்கள்">
                    {CERTS.map((n) => <option key={n.slug} value={`doc:${n.slug}`}>{n.en} · {n.ta}</option>)}
                  </optgroup>
                  {GROUPS.map((g) => (
                    <optgroup key={g.id} label={`${g.label} · ${g.ta}`}>
                      {SERVICES.filter((s) => s.cats[0] === g.id).map((s) => <option key={s.id} value={`svc:${s.id}`}>{s.title} · {s.ta}</option>)}
                    </optgroup>
                  ))}
                </select>
              </label>
              <fieldset className="full branch-pick">
                <legend>Which branch? · எந்தக் கிளை?</legend>
                {BRANCHES.map((b, i) => (
                  <label key={b.en}>
                    <input type="radio" name="branch" value={`${b.en} (${i === 0 ? "Palani" : "Thoppampatti"})`} defaultChecked={i === 0} required />
                    <span>{i === 0 ? "Palani – main" : "Thoppampatti"}<small lang="ta">{b.ta}</small></span>
                  </label>
                ))}
              </fieldset>
              <label>
                <span>Coming on · வரும் நாள் <small>(optional)</small></span>
                <input type="date" name="day" min={today()} />
              </label>
              <label className="full">
                <span>Anything else? · குறிப்பு <small>(optional)</small></span>
                <textarea name="note" rows={3} placeholder="For example: for my son's college admission" />
              </label>
              <p className="enquiry-privacy full">
                Please don't type Aadhaar numbers or send document photos here. Bring the originals to the counter.
              </p>
              {status === "error" && (
                <p className="enquiry-error full" role="alert">
                  The request didn't go through. {errorText || "Check your connection and try again."} You can send it on
                  WhatsApp instead.
                </p>
              )}
              <div className="enquiry-actions full">
                <button type="submit" className="btn btn-primary" disabled={status === "sending"}>
                  {status === "sending" ? "Sending…" : "Send request"}
                </button>
                <button type="button" className="btn btn-whatsapp" onClick={sendOnWhatsApp}>
                  <Logo name="whatsapp" /> Send on WhatsApp
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}
