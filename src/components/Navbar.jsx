import { useEffect, useState } from "react";
import { PRIMARY_TEL, SITE } from "../data/site";
import { HOURS, openStatus } from "../data/hours";
import { holidayMap, useLive } from "../data/live";
import NoticeBanner from "./NoticeBanner";
import Brand from "./Brand";
import Logo from "./Logo";

const LINKS = [
  { href: "/#services", label: "Services" },
  { href: "/needed", label: "Documents needed" },
  { href: "/#about", label: "About" },
  { href: "/#contact", label: "Contact" },
];

// Re-checks the opening hours every minute while the page is open, taking the
// holidays set in /admin into account.
function useOpenStatus(holidays) {
  const compute = () => openStatus(HOURS.main, new Date(), holidayMap(holidays, "main"));
  const [status, setStatus] = useState(compute);
  useEffect(() => {
    setStatus(compute());
    if (!HOURS.main) return undefined;
    const id = setInterval(() => setStatus(compute()), 60_000);
    return () => clearInterval(id);
  }, [holidays]); // eslint-disable-line react-hooks/exhaustive-deps
  return status;
}

// Slim strip above the menu: open/closed right now (once hours are set),
// where the shop is, and the phone number. It scrolls away; the menu stays.
function TopStrip({ holidays }) {
  const status = useOpenStatus(holidays);
  return (
    <div className="topstrip">
      <div className="topstrip-inner">
        {status && (
          <p className={`open-status is-${status.state}`} role="status">
            <span className="open-dot" aria-hidden="true" />
            <span lang="ta">{status.ta}</span>
            <span className="open-en">{status.en}</span>
          </p>
        )}
        <a className="topstrip-where" href={SITE.mapsUrl} target="_blank" rel="noopener">
          <Logo name="google-maps" size={16} />
          <span>Rajendra Cross Rd, opp. Sanjay Hospital, Palani</span>
        </a>
        <a className="topstrip-phone" href={PRIMARY_TEL}>☎ {SITE.phones[0].label}</a>
      </div>
    </div>
  );
}

export default function Navbar() {
  const live = useLive();
  return (
    <>
      <NoticeBanner notices={live.notices} />
      <TopStrip holidays={live.holidays} />
      <header className="nav">
        <div className="nav-inner">
          <Brand />
          <nav className="nav-links" aria-label="Main">
            {LINKS.map((l) => <a key={l.href} href={l.href}>{l.label}</a>)}
          </nav>
          <a href={PRIMARY_TEL} className="btn btn-primary btn-sm nav-call">Call {SITE.phones[0].label}</a>
        </div>
      </header>
    </>
  );
}
