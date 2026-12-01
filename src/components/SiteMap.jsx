import { useEffect } from "react";
import { SITE } from "../data/site";
import { GROUPS, SERVICES } from "../data/services";
import { NEEDED, neededPath } from "../data/needed";
import { PHOTOS } from "../data/photos";
import Navbar from "./Navbar";
import Footer from "./Footer";
import FloatingButtons from "./FloatingButtons";

// /sitemap: every page and section of the website on one page, in Tamil and
// English, for visitors (search engines use /sitemap.xml, made at build time).

const HOME_SECTIONS = [
  { href: "/#home", ta: "முகப்பு", en: "Home" },
  { href: "/#services", ta: "எங்கள் சேவைகள்", en: "Our services" },
  { href: "/#documents", ta: "தேவையான ஆவணங்கள்", en: "Documents needed" },
  { href: "/#visit", ta: "எப்படி வருவது", en: "How to visit" },
  { href: "/#about", ta: "எங்களைப் பற்றி", en: "About us" },
  ...(PHOTOS.length ? [{ href: "/#photos", ta: "கடை புகைப்படங்கள்", en: "Shop photos" }] : []),
  { href: "/#review", ta: "மதிப்புரைகள்", en: "Reviews" },
  { href: "/#enquiry", ta: "வருவதற்கு முன் சொல்லுங்கள்", en: "Tell us before you come" },
  { href: "/#contact", ta: "தொடர்பு & வரைபடம்", en: "Contact & map" },
];

function Item({ href, ta, en, note }) {
  return (
    <li>
      <a href={href}>
        <span lang="ta">{ta}</span>
        <span className="en">{en}</span>
        {note && <small>{note}</small>}
      </a>
    </li>
  );
}

export default function SiteMap() {
  useEffect(() => { document.title = `Sitemap – ${SITE.name}`; }, []);

  return (
    <>
      <Navbar />
      <main className="doc-page sitemap">
        <div className="doc-wrap">
          <a className="doc-back" href="/">‹ Home</a>
          <h1 className="doc-title"><span lang="ta">தள வரைபடம்</span><span className="en">Sitemap</span></h1>
          <p className="sm-lead">Every page on our website in one place. Tap any line to open it.</p>

          <div className="sm-grid">
            <section className="sm-block" aria-labelledby="sm-home">
              <h2 id="sm-home"><span className="sm-num">1</span> Home page <small lang="ta">முகப்புப் பக்கம்</small></h2>
              <ul>{HOME_SECTIONS.map((s) => <Item key={s.href} {...s} />)}</ul>
            </section>

            <section className="sm-block" aria-labelledby="sm-docs">
              <h2 id="sm-docs"><span className="sm-num">2</span> Documents needed <small lang="ta">தேவையான ஆவணங்கள்</small></h2>
              <ul>
                <Item href={neededPath()} ta="எல்லா சான்றிதழ்களும்" en="All certificates" note="Checklists you can tick and share" />
                {NEEDED.map((n) => <Item key={n.slug} href={neededPath(n.slug)} ta={n.ta} en={n.en} />)}
              </ul>
            </section>

            {GROUPS.map((g, gi) => {
              const list = SERVICES.filter((s) => s.cats[0] === g.id);
              if (!list.length) return null;
              return (
                <section key={g.id} className="sm-block" aria-labelledby={`sm-${g.id}`}>
                  <h2 id={`sm-${g.id}`}><span className="sm-num">{gi + 3}</span> {g.label} <small lang="ta">{g.ta}</small></h2>
                  <ul>{list.map((s) => <Item key={s.id} href={`/#svc-${s.id}`} ta={s.ta} en={s.title} />)}</ul>
                </section>
              );
            })}

            <section className="sm-block" aria-labelledby="sm-print">
              <h2 id="sm-print"><span className="sm-num">{GROUPS.length + 3}</span> Print from your phone <small lang="ta">போனிலிருந்து பிரிண்ட்</small></h2>
              <ul>
                <Item href="/qr-printing" ta="QR பிரிண்டிங் – பழனியில் முதல் முறையாக" en="QR printing: how it works" note="First in Palani · steps, price and questions" />
                <Item href="/print" ta="கோப்பை அனுப்பி பிரிண்ட் செய்ய" en="Send a file to print" note="Palani (main shop) · PDF, Word or photos" />
                <Item href="/print?b=thoppampatti" ta="தொப்பம்பட்டி கிளை" en="Send a file to print: Thoppampatti branch" note="Collect it at the Thoppampatti branch" />
              </ul>
            </section>

            <section className="sm-block" aria-labelledby="sm-site">
              <h2 id="sm-site"><span className="sm-num">{GROUPS.length + 4}</span> About this website <small lang="ta">இணையதளம் பற்றி</small></h2>
              <ul>
                <Item href="/terms" ta="விதிமுறைகள்" en="Terms & Conditions" />
                <Item href="/privacy" ta="தனியுரிமைக் கொள்கை" en="Privacy Policy" />
                <Item href="/sitemap" ta="தள வரைபடம்" en="Sitemap (this page)" />
                <Item href="/sitemap.xml" ta="தேடுபொறிகளுக்கு" en="Sitemap file for search engines" note="sitemap.xml" />
                <Item href="/admin" ta="கடை ஊழியர்களுக்கு மட்டும்" en="Admin (shop staff only)" note="Print queue, prices, notices · needs a staff login" />
              </ul>
            </section>
          </div>
        </div>
      </main>
      <Footer />
      <FloatingButtons />
    </>
  );
}
