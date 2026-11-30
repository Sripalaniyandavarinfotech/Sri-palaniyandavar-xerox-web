import { NEEDED, neededPath } from "../data/needed";
import DocLinks from "./DocLinks";

// Home-page pointer to the "Documents needed" pages.
export default function DocsTeaser() {
  return (
    <section className="section tint" id="documents">
      <div className="container docs-grid">
        <header className="sec-head">
          <h2><span lang="ta">தேவையான ஆவணங்கள்</span><span className="en">Documents you need to bring</span></h2>
          <p lang="ta">எதற்கு விண்ணப்பிக்கிறீர்கள் என்பதைத் தேர்ந்தெடுங்கள். கொண்டுவர வேண்டிய ஆவணங்களின் பட்டியல் காட்டப்படும்.</p>
          <p>Pick what you're applying for to see the full list, and send it to your family on WhatsApp.</p>
          <a href={neededPath()} className="btn btn-primary">See all lists</a>
        </header>
        <DocLinks items={NEEDED} />
      </div>
    </section>
  );
}
