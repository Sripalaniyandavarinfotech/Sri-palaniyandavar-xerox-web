import { SITE } from "../data/site";
import { REVIEWS } from "../data/reviews";
import Logo from "./Logo";

// Google rating, real customer quotes (from src/data/reviews.js, once added),
// and a nudge to leave a review. On a phone the button opens the review form;
// on a computer the QR code lets them do it from their phone.
export default function Review() {
  const { rating, count, quotes } = REVIEWS;
  return (
    <section className="section review" id="review">
      <div className="container">
        <div className="rating-bar">
          <p className="rating-score">
            <strong>{rating.toFixed(1)}</strong>
            <span className="rating-stars" aria-hidden="true">★★★★★</span>
          </p>
          <p className="rating-text">
            <span lang="ta">{count} Google மதிப்பீடுகள்</span>
            <span>{count} reviews on Google</span>
          </p>
          <a href={SITE.mapsUrl} target="_blank" rel="noopener" className="rating-link">
            <Logo name="google" size={18} /> Read all reviews
          </a>
        </div>

        {quotes.length > 0 && (
          <ul className="quotes">
            {quotes.map((q) => (
              <li key={q.name + q.text}>
                <figure className="quote">
                  <span className="quote-stars" aria-label="5 stars">★★★★★</span>
                  <blockquote lang={q.lang === "ta" ? "ta" : undefined}>{q.text}</blockquote>
                  <figcaption>{q.name} <span>· Google review</span></figcaption>
                </figure>
              </li>
            ))}
          </ul>
        )}

        <div className="review-card">
          <div className="review-text">
            <h2>
              <span lang="ta">உங்கள் கருத்தைப் பகிருங்கள்</span>
              Happy with our service? Rate us on Google
            </h2>
            <p className="review-lede">
              <span lang="ta">உங்கள் ஒரு மதிப்பீடு மற்றவர்களுக்கு எங்களைக் கண்டுபிடிக்க உதவும். ஒரு நிமிடம் மட்டுமே ஆகும்.</span>
              <span>A quick review helps other people in Palani find us. It takes less than a minute.</span>
            </p>
            <a href={SITE.reviewUrl} target="_blank" rel="noopener" className="btn btn-primary review-btn">
              <Logo name="google" /> Write a review
            </a>
          </div>
          <figure className="review-qr">
            <img src="/google-review-qr.webp" alt="QR code to review Sri Palaniyandavar Xerox on Google" width="200" height="200" loading="lazy" />
            <figcaption>
              <span lang="ta">ஸ்கேன் செய்து மதிப்பிடுங்கள்</span>
              Scan with your phone camera
            </figcaption>
          </figure>
        </div>
      </div>
    </section>
  );
}
