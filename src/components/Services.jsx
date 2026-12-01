import { useEffect, useRef, useState } from "react";
import { GROUPS, SERVICES } from "../data/services";
import { PRIMARY_TEL } from "../data/site";
import Logo from "./Logo";
import ServiceIcon from "./ServiceIcon";

// Services are listed under the group named by their first category, as plain
// rows. Tapping a row opens the details: what's included and what to know.

function ServiceMark({ service }) {
  if (service.logos) {
    return (
      <span className="svc-logos">
        {service.logos.map((name) => <Logo key={name} name={name} size={28} />)}
      </span>
    );
  }
  return <span className="svc-mark" aria-hidden="true"><ServiceIcon name={service.icon} /></span>;
}

function ServiceDialog({ service, onClose }) {
  const ref = useRef(null);

  useEffect(() => {
    const dialog = ref.current;
    if (service && !dialog.open) dialog.showModal();
  }, [service]);

  if (!service) return null;
  const { ta, title, tag, intro, items, note } = service;

  return (
    <dialog
      ref={ref}
      className="svc-dialog"
      aria-labelledby="svc-dialog-title"
      onClose={onClose}
      onClick={(e) => e.target === ref.current && ref.current.close()}
    >
      <div className="svc-dialog-inner">
        <button className="dialog-close" onClick={() => ref.current.close()} aria-label="Close"><span aria-hidden="true">×</span></button>
        <ServiceMark service={service} />
        {tag && <span className="svc-tag">{tag}</span>}
        <h3 id="svc-dialog-title">
          <span lang="ta">{ta}</span>
          {title}
        </h3>
        <p>{intro}</p>
        <ul>{items.map((item) => <li key={item}>{item}</li>)}</ul>
        <p className="dialog-note">{note}</p>
        {service.printOnline && (
          <a href="/print" className="svc-print">
            <span className="svc-print-icon" aria-hidden="true">📱</span>
            <span><strong>Print from your phone · first in Palani</strong><small>Send your PDF or photo now, collect it at the counter. No waiting.</small></span>
            <span className="svc-print-go" aria-hidden="true">→</span>
          </a>
        )}
        <p className="svc-ac">❄️ <b>AC shop with seating</b> · sit and relax while we do your work <span lang="ta">· AC கடை, இருக்கை வசதி</span></p>
        <a href={PRIMARY_TEL} className="btn btn-primary">Call to check documents</a>
      </div>
    </dialog>
  );
}

// A link to #svc-<id> (the hero's task buttons use these) opens that service.
const fromHash = () => {
  const m = window.location.hash.match(/^#svc-(.+)$/);
  return m ? SERVICES.find((s) => s.id === m[1]) ?? null : null;
};

export default function Services() {
  const [open, setOpen] = useState(fromHash);

  useEffect(() => {
    const onHash = () => {
      const s = fromHash();
      if (s) setOpen(s);
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  // Clear #svc-<id> when the details close, so the same button opens them again.
  const close = () => {
    setOpen(null);
    if (window.location.hash.startsWith("#svc-")) history.replaceState(null, "", window.location.pathname + window.location.search);
  };

  return (
    <section className="section services" id="services">
      <div className="container">
        <header className="sec-head">
          <h2><span lang="ta">எங்கள் சேவைகள்</span><span className="en">Our services</span></h2>
          <p>Tap a service to see what's included.</p>
        </header>

        <div className="svc-groups">
          {GROUPS.map((g) => (
            <section key={g.id} className="svc-group" aria-label={g.label}>
              <h3><span lang="ta">{g.ta}</span><span className="en">{g.short}</span></h3>
              <ul>
                {SERVICES.filter((s) => s.cats[0] === g.id).map((s) => (
                  <li key={s.id}>
                    <button type="button" className="svc-row" onClick={() => setOpen(s)}>
                      <ServiceMark service={s} />
                      <span className="svc-name">
                        <span lang="ta">{s.ta}</span>
                        <span className="en">{s.title}</span>
                      </span>
                      {s.tag && <span className="svc-tag">{s.tag}</span>}
                      <span className="svc-go" aria-hidden="true">›</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>

        <p className="services-warning">
          For payments and banking, never share your UPI PIN or bank OTP with anyone, including our staff.
        </p>
      </div>

      <ServiceDialog service={open} onClose={close} />
    </section>
  );
}
