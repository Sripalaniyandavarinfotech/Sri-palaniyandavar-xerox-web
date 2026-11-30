import { useEffect } from "react";
import { SITE } from "../data/site";
import Navbar from "./Navbar";
import Footer from "./Footer";
import FloatingButtons from "./FloatingButtons";

// /terms and /privacy: Terms & Conditions for phone printing, and the Privacy
// Policy for the website and printing. Written for India (Digital Personal
// Data Protection Act, 2023). What these pages promise is what the system
// does: see supabase/print.sql and the clean-up in src/components/PrintAdmin.jsx.
// If anything here changes (prices, how long files are kept), update the page
// and its "Last updated" date.

export const LEGAL_UPDATED = "29 November 2026";
const PHONE = SITE.phones[0];

const TERMS = {
  title: "Terms & Conditions",
  ta: "விதிமுறைகள் மற்றும் நிபந்தனைகள்",
  doc: "Terms & Conditions – Phone printing",
  summaryTa: [
    "நீங்கள் அனுப்பும் கோப்புகளுக்கு நீங்களே பொறுப்பு. சட்டத்திற்கு புறம்பான அல்லது பிறரின் அனுமதியில்லாத ஆவணங்களை அனுப்ப வேண்டாம்.",
    "பணம் கவுண்டரில் செலுத்த வேண்டும். விலை எங்கள் விலைப் பட்டியலின்படி.",
    "அனுப்பும் முன் முன்னோட்டத்தை (preview) சரிபார்க்கவும். எங்கள் தவறினால் ஏற்படும் பிழைக்கு இலவசமாக மீண்டும் பிரிண்ட் செய்து தருவோம்.",
    "கடை மூடும் நேரம் வரை பிரிண்ட் செய்யப்படாத வேலைகள் ரத்து செய்யப்படும்.",
  ],
  sections: [
    {
      h: "1. About this service",
      p: [
        `"Print from your phone" lets you send PDF files, Word files and photos from your phone to ${SITE.name} (the "shop") at Rajendra Cross Rd, opp. Sanjay Hospital, Indra Nagar, Palani, Tamil Nadu 624601, or our Thoppampatti branch, to be printed at the counter.`,
        "By sending a print job you agree to these terms. If you don't agree, please bring your file to the counter instead.",
      ],
    },
    {
      h: "2. What you may send",
      p: ["You are responsible for every file you send. Please send only files that:"],
      list: [
        "belong to you, or that you have permission to print (for example a family member's document they asked you to print);",
        "you are allowed to copy under copyright law (books, notes and question papers may be protected);",
        "are not illegal, obscene, threatening or hateful, and do not imitate currency, stamps, official seals or someone else's identity.",
      ],
      after: "We may refuse or cancel any job that breaks these rules or that we reasonably believe is unlawful, and we may inform the authorities where the law requires it.",
    },
    {
      h: "3. Your details",
      p: ["We ask for your name and mobile number so we can call out your token and contact you about your job. Please give correct details. How we handle them is explained in our Privacy Policy."],
    },
    {
      h: "4. Opening hours and limits",
      list: [
        "Jobs can be sent only while the shop is open: Monday to Saturday, 10 am – 8 pm, except holidays shown on the website.",
        "Each mobile number can send up to 5 jobs an hour, and each file can be up to 25 MB.",
        "Your token (for example #A12) starts again from A1 each day.",
      ],
    },
    {
      h: "5. Prices and payment",
      list: [
        "Prices follow the shop's current price list, shown on the print page before you send. Printing is charged per sheet of paper: a sheet printed on one side or on both sides costs the same. Lamination is also per sheet.",
        "Where a price is shown as \"at the counter\" (for example colour), the staff will tell you the price before printing.",
        "You pay at the counter when you collect your printouts, in cash or by UPI. If the shop has set it up, you can also pay by UPI from your token page: this opens your own UPI app, where you approve the payment yourself. The website never takes or stores card or bank details.",
        "If you tap \"I have paid\", the staff check that the money arrived before handing over your printouts. Please keep your UPI confirmation until you collect.",
        "Prices may change; the price shown when you send the job applies to that job.",
      ],
    },
    {
      h: "6. Checking your job",
      p: [
        "The preview shows how your pages will print. Please check the pages, layout, colour choice, paper size and number of copies before you send. Colours on paper can look a little different from your phone screen, and printers need a small margin at the edges.",
        "If something printed wrongly because of our mistake, we will reprint it free of charge. We can't refund or reprint free for mistakes in the file or settings you chose.",
      ],
    },
    {
      h: "7. Collecting, cancelling and refusing jobs",
      list: [
        "Please collect your printouts the same day. Jobs not printed by closing time are cancelled and their files deleted.",
        "We may cancel a job (for example if the file is unclear or a printer is unavailable); the reason will show on your status page.",
        "Printed pages not collected for 7 days may be shredded.",
      ],
    },
    {
      h: "8. Government documents and services",
      p: ["Printing a form or certificate does not mean it has been approved or submitted to any government office. Approvals, fees and timelines are set by the concerned departments."],
    },
    {
      h: "9. Our responsibility",
      p: [
        "We take reasonable care with your files and printouts. To the extent the law allows, our responsibility for any job is limited to reprinting it or refunding what you paid for it. We are not responsible for losses caused by problems with your internet connection, your phone, or content in the files you send.",
      ],
    },
    {
      h: "10. Changes and law",
      p: [
        "We may update these terms; the date at the top shows the latest version. These terms are governed by the laws of India, and courts at Palani / Dindigul, Tamil Nadu have jurisdiction.",
      ],
    },
    {
      h: "11. Contact",
      p: [`Questions or complaints: call ${PHONE.label}, email ${SITE.email}, or speak to us at the counter.`],
    },
  ],
};

const PRIVACY = {
  title: "Privacy Policy",
  ta: "தனியுரிமைக் கொள்கை",
  doc: "Privacy Policy",
  summaryTa: [
    "பிரிண்ட் செய்ய உங்கள் பெயர், மொபைல் எண், நீங்கள் அனுப்பும் கோப்பு ஆகியவற்றை மட்டுமே பெறுகிறோம்.",
    "உங்கள் கோப்பு பிரிண்ட் செய்த 2 மணி நேரத்தில் தானாக நீக்கப்படும். பிரிண்ட் செய்யாவிட்டால் அன்றே நீக்கப்படும்.",
    "உங்கள் விவரங்களை யாருக்கும் விற்கவோ விளம்பரத்திற்குப் பயன்படுத்தவோ மாட்டோம்.",
    "கேள்விகள் அல்லது நீக்கக் கோரிக்கைக்கு எங்களை அழைக்கவும் அல்லது மின்னஞ்சல் செய்யவும்.",
  ],
  sections: [
    {
      h: "1. Who we are",
      p: [
        `${SITE.name}, Rajendra Cross Rd, opp. Sanjay Hospital, Indra Nagar, Palani, Tamil Nadu 624601 ("we", "the shop") decides how the personal data described here is used. For any privacy question or request, contact us at ${SITE.email} or ${PHONE.label}.`,
      ],
    },
    {
      h: "2. What we collect when you print from your phone",
      list: [
        "Your name and mobile number.",
        "The file you send (one PDF made on your phone from your files, or a Word file exactly as you sent it) and your print choices: pages, copies, colour, paper, layout, lamination and any note.",
        "Job details we add: token number, time, price, status and whether it was paid. If you tell us you paid by UPI, the time you said so and any reference number you type.",
      ],
      after: "We don't ask for Aadhaar numbers, passwords or bank details, and we don't track your location. Documents you choose to print (for example an ID card copy) may contain personal information; we use them only to print them for you.",
    },
    {
      h: "3. Why we use it",
      list: [
        "To print your job, call out your token and hand over the right printouts.",
        "To contact you about your job (for example if a file can't be printed).",
        "To keep simple daily accounts of jobs and payments.",
        "To prevent misuse (for example the limit of 5 jobs an hour per number).",
      ],
      after: "We use your data only for these purposes, with your consent given when you tick \"I agree\" and send a job. We never sell your data or use it for advertising.",
    },
    {
      h: "4. How long we keep it",
      list: [
        "Your file: deleted automatically 2 hours after it is printed. If it is cancelled it is deleted straight away, and if it is never printed it is deleted by the end of the day.",
        "Job records (name, mobile number and job details): kept for 90 days for our accounts and to answer questions, then deleted.",
      ],
    },
    {
      h: "5. Where it is stored and who can see it",
      list: [
        "Files and job records are stored with Supabase, our database provider, in a private store. Only signed-in shop staff can open them; other customers cannot see your jobs or files.",
        "The website is hosted by Vercel. Fonts are loaded from Google Fonts and the map is shown by Google Maps; these services may see your device's IP address when the page loads.",
        "Messages you send with the website's \"Tell us before you come\" form are delivered to our email by FormSubmit. If you choose \"Send on WhatsApp\", WhatsApp's own privacy policy applies.",
      ],
      after: "These providers act on our behalf or provide the service you chose; we don't share your data with anyone else unless the law requires it.",
    },
    {
      h: "6. Saved on your phone",
      p: [
        "To save you typing, your browser remembers your name and mobile number for your next print job, and which document checklist items you ticked. This stays on your phone; you can clear it by clearing this website's data in your browser.",
        "For \"Print again\", your browser also keeps a copy of your last print file and choices on your phone for up to 30 days. It is never sent anywhere until you choose to print it again, and you can remove it any time with \"Forget\". \"Forget me on this phone\" on the print page removes everything kept on your phone at once: your name and number, the last order and links to recent jobs.",
      ],
    },
    {
      h: "7. Your rights",
      p: ["Under the Digital Personal Data Protection Act, 2023 you can ask us to:"],
      list: [
        "tell you what personal data we hold about you and how it is used;",
        "correct or complete it;",
        "delete it (for example cancel a job and delete its file before it is printed), and withdraw your consent;",
        "name someone to act for you;",
        "address a complaint. If you are not satisfied with our reply, you can complain to the Data Protection Board of India.",
      ],
      after: `To make a request, contact ${SITE.email} or ${PHONE.label} with your name, mobile number and token if you have one. We'll reply within 7 days.`,
    },
    {
      h: "8. Security",
      p: ["Files are sent over an encrypted connection, kept in a private store and deleted on the schedule above. Staff accounts are protected by passwords, and printouts not collected are shredded. No system is perfectly secure, but we take reasonable steps to protect your data."],
    },
    {
      h: "9. Children",
      p: ["If you are under 18, please ask a parent or guardian to send the job for you or come with you to the counter."],
    },
    {
      h: "10. Changes",
      p: ["We'll update this policy when our practices change; the date at the top shows the latest version."],
    },
  ],
};

export const LEGAL = { terms: TERMS, privacy: PRIVACY };

export default function Legal({ which }) {
  const d = LEGAL[which];
  useEffect(() => { document.title = `${d.doc} – ${SITE.name}`; }, [d]);

  return (
    <>
      <Navbar />
      <main className="doc-page legal">
        <div className="doc-wrap">
          <a className="doc-back" href="/print">‹ Print from your phone</a>
          <h1 className="doc-title"><span lang="ta">{d.ta}</span><span className="en">{d.title}</span></h1>
          <p className="legal-date">Last updated: {LEGAL_UPDATED}</p>

          <section className="legal-summary" lang="ta" aria-label="சுருக்கம்">
            <h2>சுருக்கம்</h2>
            <ul>{d.summaryTa.map((s) => <li key={s}>{s}</li>)}</ul>
          </section>

          {d.sections.map((s) => (
            <section key={s.h} className="legal-section">
              <h2>{s.h}</h2>
              {s.p?.map((t) => <p key={t}>{t}</p>)}
              {s.list && <ul>{s.list.map((t) => <li key={t}>{t}</li>)}</ul>}
              {s.after && <p>{s.after}</p>}
            </section>
          ))}

          <p className="legal-other">
            {which === "terms" ? <>See also our <a href="/privacy">Privacy Policy</a>.</> : <>See also our <a href="/terms">Terms &amp; Conditions</a>.</>}
          </p>
        </div>
      </main>
      <Footer />
      <FloatingButtons />
    </>
  );
}
