import { HIGHLIGHTS, QR_PAGE } from "../data/highlights";

// Home page: why people choose the shop. First QR printing in Palani, an AC
// shop with seating, calm service and safe files.
export default function WhyUs() {
  return (
    <section className="section why" id="why">
      <div className="container">
        <header className="sec-head">
          <h2><span lang="ta">ஏன் எங்களைத் தேர்வு செய்ய வேண்டும்?</span><span className="en">Why customers choose us</span></h2>
          <p lang="ta">பழனியில் முதல் முறையாக QR பிரிண்டிங். குளிர்ந்த AC கடையில் அமர்ந்து, நிம்மதியாக உங்கள் வேலையை முடிக்கலாம்.</p>
          <p>The first QR printing shop in Palani. Sit in our cool AC shop and get your work done peacefully.</p>
        </header>
        <ul className="why-grid">
          {HIGHLIGHTS.map((h) => (
            <li key={h.id} className={`why-card is-${h.id}`}>
              <span className="why-icon" aria-hidden="true">{h.icon}</span>
              <h3><span lang="ta">{h.ta}</span><span className="en">{h.en}</span></h3>
              <p lang="ta">{h.textTa}</p>
              <p className="en">{h.text}</p>
            </li>
          ))}
        </ul>
        <div className="why-actions">
          <a href="/print" className="btn btn-marigold">📱 Try QR printing now</a>
          <a href={QR_PAGE} className="btn btn-outline">How QR printing works</a>
        </div>
      </div>
    </section>
  );
}
