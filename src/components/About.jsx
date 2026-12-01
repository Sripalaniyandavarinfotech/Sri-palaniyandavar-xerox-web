const PEOPLE = [
  { en: "Students", ta: "மாணவர்கள்" },
  { en: "Families", ta: "குடும்பங்கள்" },
  { en: "Pilgrims", ta: "பக்தர்கள்" },
  { en: "Job seekers", ta: "வேலை தேடுவோர்" },
  { en: "Travellers", ta: "பயணிகள்" },
  { en: "Local shops", ta: "கடைகள்" },
  { en: "Seniors", ta: "பெரியவர்கள்" },
];

export default function About() {
  return (
    <section className="section about" id="about">
      <div className="container about-grid">
        <div>
          <header className="sec-head">
            <h2><span lang="ta">எங்களைப் பற்றி</span><span className="en">A paperwork counter for Palani</span></h2>
          </header>
          <div className="about-text">
            <p>
              We're a xerox and digital service shop on Rajendra Cross Road, opposite Sanjay Hospital. Most people come to us for something that needs a
              computer, a printer and a bit of patience: updating Aadhaar, applying through e-Sevai, paying a bill,
              booking a train, or getting a form printed and copied.
            </p>
            <p>
              If you're not comfortable with online forms, we'll fill them in with you and explain the next step.
            </p>
            <p>
              We are the <strong>first shop in Palani with QR printing</strong>: scan the code at the counter, send your file from your
              phone, and collect the print with a token. The shop is <strong>fully air-conditioned with seating</strong>, so you can sit,
              relax and finish your work peacefully while we do it.
            </p>
            <p lang="ta">
              பழனியில் முதல் முறையாக QR பிரிண்டிங் வசதி. முழுவதும் AC கடை, அமர இருக்கைகள் உண்டு. நிம்மதியாக உங்கள் வேலையை முடிக்கலாம்.
            </p>
            <p className="muted">
              Official approvals, processing times and fees are set by the relevant departments and service providers.
            </p>
          </div>
        </div>
        <div className="people">
          <h3>Who comes to the counter</h3>
          <ul>
            {PEOPLE.map(({ en, ta }) => (
              <li key={en}>{en}<small lang="ta">{ta}</small></li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
