import { PRIMARY_TEL, SITE } from "../data/site";
import { neededPath } from "../data/needed";
import { QR_PAGE } from "../data/highlights";
import Logo from "./Logo";
import ServiceIcon from "./ServiceIcon";

// The hero asks "What do you need today?" and answers it with big task
// buttons, so someone who doesn't know where to start can tap their task.
// Service buttons open that service's details (#svc-<id>, handled in
// Services.jsx); "Certificates" goes to the document checklists.
const TASKS = [
  { href: "#svc-xerox", icon: "copier", ta: "ஜெராக்ஸ் & பிரிண்ட்", en: "Xerox & print" },
  { href: "#svc-aadhaar", icon: "fingerprint", ta: "ஆதார் திருத்தம்", en: "Aadhaar update" },
  { href: neededPath(), icon: "certificate", ta: "சான்றிதழ்கள்", en: "Certificates" },
  { href: "#svc-bills", icon: "bulb", ta: "பில் & ரீசார்ஜ்", en: "Pay a bill" },
  { href: "#svc-upi", icon: "bank", ta: "பணப் பரிமாற்றம்", en: "Send money" },
  { href: "#svc-tickets", icon: "train", ta: "டிக்கெட் முன்பதிவு", en: "Book tickets" },
];

export default function Hero() {
  return (
    <section className="hero" id="home">
      <div className="container hero-wrap">
        {/* The shop's name board, now a slim band across the top */}
        <div className="board">
          <div className="board-inner">
            <h1>
              <span className="board-ta paint" lang="ta">ஸ்ரீ பழனியாண்டவர் ஜெராக்ஸ்</span>
              <span className="board-en">Sri Palaniyandavar Xerox, Palani</span>
            </h1>
            <p className="board-roles">Aadhaar centre · e-Sevai centre · CSC</p>
          </div>
        </div>

        {/* What's special about the shop */}
        <ul className="hero-badges">
          <li>
            <a href={QR_PAGE} className="hero-badge is-qr">
              <span aria-hidden="true">📱</span>
              <span><b lang="ta">பழனியில் முதல் முறையாக QR பிரிண்டிங்</b><small>First in Palani: QR printing</small></span>
            </a>
          </li>
          <li>
            <a href="#why" className="hero-badge is-ac">
              <span aria-hidden="true">❄️</span>
              <span><b lang="ta">முழுவதும் AC கடை · இருக்கை வசதி</b><small>Fully air-conditioned shop with seating</small></span>
            </a>
          </li>
        </ul>

        <div className="hero-ask">
          <h2>
            <span lang="ta">இன்று உங்களுக்கு என்ன வேண்டும்?</span>
            <span className="en">What do you need today?</span>
          </h2>
          <ul className="tasks">
            {TASKS.map((t) => (
              <li key={t.en}>
                <a className="task" href={t.href}>
                  <span className="task-icon" aria-hidden="true"><ServiceIcon name={t.icon} /></span>
                  <span className="task-name">
                    <span lang="ta">{t.ta}</span>
                    <span className="en">{t.en}</span>
                  </span>
                </a>
              </li>
            ))}
          </ul>
          <p className="hero-more">
            Something else? <a href="#services">See all services</a> or call us and ask.
          </p>
        </div>

        <div className="hero-foot">
          <div className="hero-actions">
            <a href={PRIMARY_TEL} className="btn btn-marigold">Call {SITE.phones[0].label}</a>
            <a href={SITE.whatsapp} target="_blank" rel="noopener" className="btn btn-whatsapp">
              <Logo name="whatsapp" /> WhatsApp
            </a>
          </div>
          <p className="hero-where">
            <Logo name="google-maps" />
            <span>Rajendra Cross Rd, opp. to Sanjay Hospital, Indra Nagar, Palani. Branch office in Thoppampatti.</span>
          </p>
        </div>
      </div>
    </section>
  );
}
