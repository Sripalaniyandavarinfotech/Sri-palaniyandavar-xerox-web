import { useEffect, useState } from "react";
import { PRIMARY_TEL, SITE } from "../data/site";
import Logo from "./Logo";
import { hidePageLoader } from "../pageLoader";

// Full-page message for a missing page (404), a crash, or no internet, in the
// home page's style: peacock background, the marigold name board, big buttons.
// The drawing is the shop's photocopier with a paper jam. Kept free of the live
// data and menus so it still shows when something else on the site has failed.

const VARIANTS = {
  notfound: {
    code: "404",
    label: "Page not found",
    ta: "இந்தப் பக்கம் கிடைக்கவில்லை",
    text: "This page doesn't exist. The link may be wrong or out of date. Pick what you need below, or go to the home page.",
    textTa: "இணைப்பு தவறாக இருக்கலாம். கீழே உள்ளவற்றில் ஒன்றைத் தேர்வு செய்யுங்கள்.",
    docTitle: "Page not found — Sri Palaniyandavar Xerox",
  },
  crash: {
    code: "Oops",
    label: "This page couldn't load",
    ta: "பக்கம் சரியாக ஏற்றப்படவில்லை",
    text: "Something on our side stopped the page from loading. Reload to try again, or call or WhatsApp us and we'll help directly.",
    textTa: "மீண்டும் ஏற்றிப் பாருங்கள், அல்லது எங்களை அழையுங்கள்.",
    docTitle: "Something went wrong — Sri Palaniyandavar Xerox",
  },
  offline: {
    code: "Offline",
    label: "No internet connection",
    ta: "இணைய இணைப்பு இல்லை",
    text: "Your phone isn't connected to the internet. Check your mobile data or Wi-Fi, then try again.",
    textTa: "மொபைல் டேட்டா அல்லது Wi-Fi-ஐ சரிபார்த்து மீண்டும் முயற்சிக்கவும்.",
    docTitle: "No internet — Sri Palaniyandavar Xerox",
  },
};

// Where people usually want to go.
const LINKS = [
  { href: "/print", icon: "📱", ta: "போனிலிருந்து பிரிண்ட்", en: "Print from phone" },
  { href: "/#services", icon: "🧾", ta: "எங்கள் சேவைகள்", en: "Our services" },
  { href: "/needed", icon: "📋", ta: "தேவையான ஆவணங்கள்", en: "Documents needed" },
  { href: "/#contact", icon: "📍", ta: "தொடர்பு & வரைபடம்", en: "Contact & map" },
];

export function PaperJam({ className = "" }) {
  return (
    <svg className={`jam-art ${className}`} viewBox="0 0 240 200" aria-hidden="true">
      {/* Copier */}
      <path className="jam-body" d="M48 70 H192 Q198 70 198 76 V176 Q198 182 192 182 H48 Q42 182 42 176 V76 Q42 70 48 70 Z" />
      <path className="jam-line" d="M48 70 H192 Q198 70 198 76 V176 Q198 182 192 182 H48 Q42 182 42 176 V76 Q42 70 48 70 Z" />
      <path className="jam-line" d="M46 50 H194 Q200 50 200 56 V70 H40 V56 Q40 50 46 50 Z" />
      <path className="jam-line" d="M52 38 H188 Q192 38 192 42 V50 H48 V42 Q48 38 52 38 Z" />
      <path className="jam-line" d="M42 132 H198 M42 158 H198 M108 145 H132 M108 170 H132" />
      <rect className="jam-slot" x="70" y="88" width="100" height="6" rx="3" />
      {/* Crumpled sheet stuck in the slot */}
      <path className="jam-sheet" d="M80 91 L92 104 L84 112 L98 120 L90 128 L106 124 L118 132 L126 120 L140 126 L136 112 L150 108 L142 98 L158 91 Z" />
      <path className="jam-crease" d="M96 104 L112 116 M124 108 L132 120 M108 98 L118 110" />
      {/* Warning light */}
      <circle className="jam-led" cx="182" cy="91" r="6" />
    </svg>
  );
}

export default function ErrorPage({ variant = "notfound" }) {
  // A crash while offline (often a page part that couldn't download) is really "no internet".
  const [online, setOnline] = useState(() => navigator.onLine !== false);
  useEffect(() => {
    const on = () => setOnline(true), off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => { window.removeEventListener("online", on); window.removeEventListener("offline", off); };
  }, []);
  const kind = variant === "crash" && !online ? "offline" : variant;
  const v = VARIANTS[kind] ?? VARIANTS.notfound;

  useEffect(() => {
    document.title = v.docTitle;
  }, [v.docTitle]);
  // If /print or /admin failed while starting, its loading screen is still up: close it.
  useEffect(() => { hidePageLoader(); }, []);

  return (
    <div className={`error-page is-${kind}`}>
      <header className="error-head">
        <a href="/" className="brand">
          <img className="brand-logo" src="/logo-128.webp" alt="" width="48" height="48" />
          <span className="brand-text">
            <strong>{SITE.name}</strong>
            <small lang="ta">ஸ்ரீ பழனியாண்டவர் ஜெராக்ஸ்</small>
          </span>
        </a>
        <a href={PRIMARY_TEL} className="error-call">☎ {SITE.phones[0].label}</a>
      </header>

      <main className="error-main">
        <div className="error-card">
          <PaperJam />
          <div className="error-words">
            <p className="error-code" aria-hidden="true">{v.code}</p>
            <h1>
              <span lang="ta">{v.ta}</span>
              <span className="en">{v.label}</span>
            </h1>
            <p className="error-text">{v.text}</p>
            <p className="error-text-ta" lang="ta">{v.textTa}</p>
            <div className="error-actions">
              {kind === "notfound" ? (
                <a href="/" className="btn btn-marigold">Go to home page</a>
              ) : (
                <button type="button" className="btn btn-marigold" onClick={() => window.location.reload()}>↻ Try again</button>
              )}
              {kind !== "notfound" && <a href="/" className="btn btn-ghost">Home page</a>}
            </div>
          </div>
        </div>

        {kind !== "offline" && (
          <nav className="error-links" aria-label="Popular pages">
            {LINKS.map((l) => (
              <a key={l.href} href={l.href} className="error-link">
                <span aria-hidden="true">{l.icon}</span>
                <span><b lang="ta">{l.ta}</b><small>{l.en}</small></span>
              </a>
            ))}
          </nav>
        )}

        <div className="error-contact">
          <a href={PRIMARY_TEL} className="btn btn-ghost">Call {SITE.phones[0].label}</a>
          <a href={SITE.whatsapp} target="_blank" rel="noopener" className="btn btn-whatsapp"><Logo name="whatsapp" size={18} /> WhatsApp</a>
        </div>
        <p className="error-where">Rajendra Cross Rd, opp. Sanjay Hospital, Palani · Mon–Sat 10 am – 8 pm · ❄️ AC shop</p>
      </main>

      <div className="cmyk-bar" aria-hidden="true" />
    </div>
  );
}
