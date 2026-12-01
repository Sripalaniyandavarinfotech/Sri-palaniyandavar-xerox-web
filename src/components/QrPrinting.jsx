import { useEffect, useState } from "react";
import { SITE } from "../data/site";
import { QR_FAQ } from "../data/highlights";
import { DEFAULT_PRICES, rupees } from "../print/prices";
import { loadPrices } from "../print/api";
import Navbar from "./Navbar";
import Footer from "./Footer";
import FloatingButtons from "./FloatingButtons";

// /qr-printing: what QR printing is, in simple words, for customers (and Google).

const STEPS = [
  { ta: "QR-ஐ ஸ்கேன் செய்யுங்கள்", en: "Scan the QR code at the counter", note: "With your phone camera. No app, no login." },
  { ta: "கோப்பைத் தேர்வு செய்யுங்கள்", en: "Choose your PDF, Word file or photo", note: "Pick black & white or colour, copies, one or both sides." },
  { ta: "பார்த்து அனுப்புங்கள்", en: "See the preview and send", note: "You see exactly how it prints, and the price, before you send." },
  { ta: "டோக்கனுடன் வாங்குங்கள்", en: "Collect with your token", note: "Your phone beeps when it's ready. Pay by UPI or cash." },
];

const FEATURES = [
  ["👀", "Exact preview", "See every page before it prints."],
  ["🎨", "Your choice of print", "B&W or colour, copies, double-sided, lamination."],
  ["🪪", "ID card & passport photos", "Front and back on one sheet, or a sheet of passport photos."],
  ["🔔", "Ready alert", "Status on your phone: Waiting → Printing → Ready, with a beep."],
  ["💳", "Pay by UPI", "One tap opens GPay, PhonePe or Paytm with the amount filled in."],
  ["🔁", "Print again", "Repeat your last order with one tap (kept on your phone for 30 days)."],
  ["💬", "Share from WhatsApp", "Add us to your phone, then share a PDF straight from WhatsApp."],
  ["🛡", "Safe files", "Every file is checked, and deleted 2 hours after printing."],
];

export default function QrPrinting() {
  const [bw, setBw] = useState(DEFAULT_PRICES.bw_a4);
  useEffect(() => {
    document.title = `QR printing in Palani – first in Palani | ${SITE.name}`;
    loadPrices().then((p) => p?.bw_a4 != null && setBw(p.bw_a4)).catch(() => {});
  }, []);

  return (
    <>
      <Navbar />
      <main className="doc-page qrp">
        <div className="doc-wrap">
          <a className="doc-back" href="/">‹ Home</a>
          <h1 className="doc-title"><span lang="ta">QR பிரிண்டிங்</span><span className="en">QR printing in Palani</span></h1>

          <div className="qrp-hero">
            <span className="qrp-first">★ First in Palani · பழனியில் முதல் முறையாக</span>
            <p><b>Send your file from your phone and collect the print. No pen drive, no WhatsApp forwarding, no waiting in line.</b></p>
            <p lang="ta">போனிலிருந்தே கோப்பை அனுப்பி, பிரிண்டை வாங்கிக் கொள்ளுங்கள். வரிசையில் நிற்க வேண்டாம்.</p>
            <a href="/print" className="btn btn-marigold">📱 Start printing</a>
          </div>

          <section className="qrp-block" aria-labelledby="qrp-how">
            <h2 id="qrp-how"><span lang="ta">எப்படி செய்வது?</span><span className="en">How it works</span></h2>
            <ol className="qrp-steps">
              {STEPS.map((s) => (
                <li key={s.en}><span><b>{s.en}</b><small lang="ta">{s.ta}</small><br /><small>{s.note}</small></span></li>
              ))}
            </ol>
          </section>

          <section className="qrp-block" aria-labelledby="qrp-feat">
            <h2 id="qrp-feat"><span lang="ta">வசதிகள்</span><span className="en">What you can do</span></h2>
            <ul className="qrp-feat">
              {FEATURES.map(([icon, title, text]) => (
                <li key={title}><span aria-hidden="true">{icon}</span><span><b>{title}</b><small>{text}</small></span></li>
              ))}
            </ul>
          </section>

          <section className="qrp-block" aria-labelledby="qrp-price">
            <h2 id="qrp-price"><span lang="ta">விலை</span><span className="en">Price</span></h2>
            <p className="qrp-price">Black & white A4: <b>{rupees(bw)} per sheet</b>, the same for one side or both sides. Colour and photo prints: price at the counter. You always see the full price before you send.</p>
          </section>

          <section className="qrp-ac" aria-labelledby="qrp-ac">
            <h2 id="qrp-ac"><span>❄️ <span lang="ta">AC கடையில் நிம்மதியாக காத்திருங்கள்</span></span><span className="en">Wait in comfort in our AC shop</span></h2>
            <p>Our shop is fully air-conditioned with seating. Sit, relax and finish your work peacefully while we print, or go and come back when your phone says it's ready.</p>
            <p lang="ta">முழுவதும் AC கடை, அமர இருக்கைகள் உண்டு. உங்கள் வேலை முடியும் வரை நிம்மதியாக அமர்ந்திருக்கலாம்.</p>
          </section>

          <section className="qrp-block qrp-faq" aria-labelledby="qrp-faq">
            <h2 id="qrp-faq"><span lang="ta">அடிக்கடி கேட்கப்படும் கேள்விகள்</span><span className="en">Common questions</span></h2>
            {QR_FAQ.map((f) => (
              <details key={f.q}><summary>{f.q}</summary><p>{f.a}</p></details>
            ))}
          </section>

          <div className="qrp-cta">
            <a href="/print" className="btn btn-marigold">📱 Start printing</a>
            <a href={`tel:${SITE.phones[0].tel}`} className="btn btn-outline">Call {SITE.phones[0].label}</a>
          </div>
          <p className="legal-other">Open Mon–Sat 10 am – 8 pm · Rajendra Cross Rd, opp. Sanjay Hospital, Palani · <a href="/terms">Terms</a> · <a href="/privacy">Privacy</a></p>
        </div>
      </main>
      <Footer />
      <FloatingButtons />
    </>
  );
}
