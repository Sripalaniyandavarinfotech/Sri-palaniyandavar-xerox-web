import { SITE } from "../data/site";
import { BRANCHES, neededPath } from "../data/needed";
import { HOURS, hoursLines } from "../data/hours";
import Logo from "./Logo";
import SocialLinks from "./SocialLinks";
import InstallApp from "./InstallApp";

const LINKS = [
  { href: "/#services", label: "Services" },
  { href: neededPath(), label: "Documents needed" },
  { href: "/#about", label: "About" },
  { href: "/#contact", label: "Contact" },
];

// The footer is a printed counter receipt, with torn edges, line items and a
// barcode, matching the xerox machine that opens the site.
const BRANCH_HOURS = [HOURS.main, HOURS.thoppampatti];

export default function Footer() {
  return (
    <footer className="footer">
      <div className="container">
        <div className="receipt">
          <div className="receipt-head">
            <p className="receipt-name">
              <span lang="ta">ஸ்ரீ பழனியாண்டவர் ஜெராக்ஸ்</span>
              <span className="en">{SITE.name}, Palani</span>
            </p>
            <p className="receipt-thanks"><span lang="ta">நன்றி!</span> Thank you</p>
          </div>

          <dl className="receipt-rows">
            {BRANCHES.map((b, i) => (
              <div key={b.en} className="receipt-row">
                <dt><span lang="ta">{b.ta}</span><span className="en">{b.en}</span></dt>
                <dd>
                  <span>{b.addressEn}</span>
                  <span className="receipt-phones">
                    {b.phones.map((p) => <a key={p.tel} href={`tel:${p.tel}`}>☎ {p.label}</a>)}
                  </span>
                  {hoursLines(BRANCH_HOURS[i]).map((l) => <span key={l} className="receipt-hours">{l}</span>)}
                </dd>
              </div>
            ))}
            <div className="receipt-row">
              <dt><span lang="ta">மின்னஞ்சல்</span><span className="en">Email</span></dt>
              <dd><a href={`mailto:${SITE.email}`}>{SITE.email}</a></dd>
            </div>
          </dl>

          <div className="receipt-links">
            <nav aria-label="Footer">
              {LINKS.map((l) => <a key={l.href} href={l.href}>{l.label}</a>)}
              <a href={SITE.reviewUrl} target="_blank" rel="noopener" className="receipt-review">
                <Logo name="google" size={16} /> Rate us on Google <span aria-hidden="true">★★★★★</span>
              </a>
            </nav>
            <div className="receipt-apps">
              <SocialLinks />
              <InstallApp />
            </div>
          </div>

          <div className="receipt-foot">
            <span className="barcode" aria-hidden="true" />
            <p>© {new Date().getFullYear()} {SITE.name}, Palani.</p>
            <p className="receipt-legal"><a href="/terms">Terms &amp; Conditions</a> · <a href="/privacy">Privacy Policy</a> · <a href="/print">Print from your phone</a> · <a href="/qr-printing">QR printing</a> · <a href="/sitemap">Sitemap</a></p>
            <p className="receipt-note">
              Service availability, official approvals, processing times and charges depend on the relevant authorities,
              service providers and applicable rules.
            </p>
          </div>
        </div>
      </div>
    </footer>
  );
}
