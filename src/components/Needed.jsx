import { useEffect, useState } from "react";
import { BRANCHES, NEEDED, NEEDED_DISCLAIMER, neededPath } from "../data/needed";
import { PRIMARY_TEL, SITE } from "../data/site";
import Navbar from "./Navbar";
import Footer from "./Footer";
import FloatingButtons from "./FloatingButtons";
import DocLinks from "./DocLinks";
import Logo from "./Logo";

// "Documents needed": /needed lists every certificate and /needed/<slug> shows
// one plain numbered list. Each page has its own link so the shop can send it
// to a customer, and the customer can forward it on WhatsApp.

const pageUrl = (slug) => `${window.location.origin}${neededPath(slug)}`;

// The WhatsApp message carries the whole list, so it reads fine without opening the link.
function whatsappText(entry) {
  const lines = [`*${entry.ta} | ${entry.en}*`, "தேவையான ஆவணங்கள் | Documents needed", ""];
  entry.lists.forEach((list) => {
    if (list.title) lines.push(`*${list.title.ta}*`);
    list.items.forEach((item, i) => lines.push(`${i + 1}. ${item.ta} (${item.en})`));
    lines.push("");
  });
  if (entry.note) lines.push(`குறிப்பு: ${entry.note.ta}`, "");
  lines.push(`${SITE.name}, Palani`, pageUrl(entry.slug));
  return lines.join("\n");
}

function Title({ ta, en, as: Tag = "h1", className = "doc-title" }) {
  return (
    <Tag className={className}>
      <span lang="ta">{ta}</span>
      <span className="en">{en}</span>
    </Tag>
  );
}

function Branches() {
  return (
    <section className="doc-contact">
      <h2>Where to come</h2>
      <div className="doc-branches">
        {BRANCHES.map((b) => (
          <p key={b.en}>
            <strong>{b.en} <span lang="ta" className="muted">· {b.ta}</span></strong>
            {b.addressEn}
            <br />
            {b.phones.map((p, i) => (
              <span key={p.tel}>{i > 0 && ", "}<a href={`tel:${p.tel}`}>{p.label}</a></span>
            ))}
          </p>
        ))}
      </div>
    </section>
  );
}

function Disclaimer() {
  return (
    <p className="doc-disclaimer">
      <span lang="ta">{NEEDED_DISCLAIMER.ta}</span>
      <span>{NEEDED_DISCLAIMER.en}</span>
    </p>
  );
}

function NeededIndex() {
  return (
    <>
      <a className="doc-back" href="/">‹ Home</a>
      <Title ta="தேவையான ஆவணங்கள்" en="Documents needed" />
      <p className="doc-about">
        <span lang="ta">நீங்கள் எதற்கு விண்ணப்பிக்க வேண்டும் என்பதைத் தேர்ந்தெடுங்கள்.</span>
        <span className="en">Pick what you're applying for to see what to bring.</span>
      </p>
      <div className="doc-index">
        <DocLinks items={NEEDED} />
      </div>
      <Branches />
    </>
  );
}

// Ticked documents are remembered on this phone, so a customer who comes back
// to the link later still sees what they have already collected.
function useTicks(slug) {
  const key = `checklist:${slug}`;
  const [ticks, setTicks] = useState(() => {
    try { return new Set(JSON.parse(localStorage.getItem(key) || "[]")); } catch { return new Set(); }
  });
  const save = (next) => {
    setTicks(next);
    try { localStorage.setItem(key, JSON.stringify([...next])); } catch { /* storage blocked: ticks last for this visit */ }
  };
  const toggle = (id) => {
    const next = new Set(ticks);
    next.has(id) ? next.delete(id) : next.add(id);
    save(next);
  };
  return [ticks, toggle, () => save(new Set())];
}

function ItemText({ item }) {
  return (
    <span className="doc-item">
      <span lang="ta">{item.ta}</span>
      <span className="en">{item.en}</span>
      {item.link && <a href={neededPath(item.link)}>See documents needed</a>}
    </span>
  );
}

function NeededDetail({ entry }) {
  const isServices = entry.kind === "services";
  const others = NEEDED.filter((n) => n.slug !== entry.slug);
  const [ticks, toggle, clear] = useTicks(entry.slug);
  const total = entry.lists.reduce((n, l) => n + l.items.length, 0);

  return (
    <>
      <a className="doc-back" href={neededPath()}>‹ All documents</a>
      <Title ta={entry.ta} en={entry.en} />
      <p className="doc-about">
        <span lang="ta">{entry.about.ta}</span>
        <span className="en">{entry.about.en}</span>
      </p>

      {!isServices && (
        <div className="doc-progress" aria-live="polite">
          <p>
            <strong>{ticks.size} / {total}</strong> <span lang="ta">தயார்</span> · ready
            <span className="doc-hint"><span lang="ta">உங்களிடம் உள்ளதை டிக் செய்யுங்கள்</span> · Tick what you have</span>
          </p>
          {ticks.size > 0 && <button type="button" className="doc-clear" onClick={clear}>Clear ticks</button>}
        </div>
      )}

      {entry.lists.map((list, li) => (
        <div key={li}>
          {list.title && <Title as="h2" className="doc-step" ta={list.title.ta} en={list.title.en} />}
          {isServices ? (
            <ol className="doc-list">
              {list.items.map((item, i) => (
                <li key={i}>
                  <span className="doc-num" aria-hidden="true">{i + 1}</span>
                  <ItemText item={item} />
                </li>
              ))}
            </ol>
          ) : (
            <ul className="doc-list doc-checklist">
              {list.items.map((item, i) => {
                const id = `${li}-${i}`;
                const done = ticks.has(id);
                return (
                  <li key={id}>
                    <label className={done ? "is-done" : ""}>
                      <input type="checkbox" checked={done} onChange={() => toggle(id)} />
                      <span className="doc-box" aria-hidden="true" />
                      <ItemText item={item} />
                    </label>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      ))}

      {entry.note && (
        <p className="doc-note">
          <span lang="ta">{entry.note.ta}</span>
          <span>{entry.note.en}</span>
        </p>
      )}
      {!isServices && (
        <p className="doc-note">
          <span lang="ta">ஒவ்வொரு ஆவணத்தின் ஜெராக்ஸ் நகலும் எடுத்துவரவும்.</span>
          <span>Bring a photocopy of each too. If you forget, we can copy them at the shop.</span>
        </p>
      )}

      <div className="doc-actions">
        <a
          className="btn btn-whatsapp"
          href={`https://wa.me/?text=${encodeURIComponent(whatsappText(entry))}`}
          target="_blank"
          rel="noopener"
        >
          <Logo name="whatsapp" /> Send this list on WhatsApp
        </a>
        <a className="btn btn-outline" href={PRIMARY_TEL}>Call {SITE.phones[0].label}</a>
      </div>

      <Branches />

      <section className="doc-more">
        <h2>Other lists</h2>
        <DocLinks items={others} />
      </section>
    </>
  );
}

export default function Needed({ slug }) {
  const entry = slug ? NEEDED.find((n) => n.slug === slug) : null;

  useEffect(() => {
    document.title = entry
      ? `${entry.en} – documents needed | ${SITE.name}`
      : `Documents needed for certificates | ${SITE.name}`;
    // Point search engines at this page's own address, whichever HTML file the host served.
    const url = `${SITE.url}${neededPath(entry?.slug)}`;
    document.querySelector('link[rel="canonical"]')?.setAttribute("href", url);
    document.querySelector('meta[property="og:url"]')?.setAttribute("content", url);
  }, [entry]);

  return (
    <>
      <Navbar />
      <main className="doc-page">
        <div className="doc-wrap">
          {entry ? <NeededDetail entry={entry} /> : <NeededIndex />}
          <Disclaimer />
        </div>
      </main>
      <Footer />
      <FloatingButtons />
    </>
  );
}
