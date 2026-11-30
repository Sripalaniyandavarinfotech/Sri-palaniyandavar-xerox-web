import { SITE } from "../data/site";
import { BRANCHES } from "../data/needed";
import SocialLinks from "./SocialLinks";
import Logo from "./Logo";

export default function Contact() {
  return (
    <section className="section contact" id="contact">
      <div className="container">
        <header className="sec-head">
          <h2><span lang="ta">எங்கள் கடை முகவரி</span><span className="en">Find the shop</span></h2>
        </header>
        <div className="find-grid">
          <div className="branch-list">
            {BRANCHES.map((b) => (
              <article key={b.en} className="branch">
                <h3><span lang="ta">{b.ta}</span><span className="en">{b.en}</span></h3>
                <p className="branch-ta" lang="ta">{b.addressTa}</p>
                <p className="branch-en">{b.addressEn}</p>
                <div className="branch-phones">
                  {b.phones.map((p) => (
                    <a key={p.tel} href={`tel:${p.tel}`} className="btn btn-outline btn-sm">Call {p.label}</a>
                  ))}
                </div>
              </article>
            ))}
            <div className="find-more">
              <a href={SITE.directionsUrl} target="_blank" rel="noopener" className="btn btn-primary">
                <Logo name="google-maps" /> Directions to main branch
              </a>
              <p>Email <a href={`mailto:${SITE.email}`}>{SITE.email}</a></p>
              <SocialLinks />
            </div>
          </div>
          <div className="map">
            <iframe
              title={`${SITE.name} location`}
              src={SITE.mapsEmbed}
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              allowFullScreen
            />
          </div>
        </div>
      </div>
    </section>
  );
}
