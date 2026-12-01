// What makes the shop different, shown on the home page (hero badges and the
// "Why choose us" section), the QR printing page, the poster and in search data.
// Keep these true: they are public claims.

export const QR_PAGE = "/qr-printing";

export const HIGHLIGHTS = [
  {
    id: "qr",
    icon: "📱",
    ta: "பழனியில் முதல் முறையாக QR பிரிண்டிங்",
    en: "First in Palani: QR printing",
    textTa: "QR-ஐ ஸ்கேன் செய்து, போனிலிருந்தே கோப்பை அனுப்பி, பிரிண்டை வாங்கிக் கொள்ளுங்கள். வரிசையில் நிற்க வேண்டாம்.",
    text: "Scan the QR, send your file from your phone and collect the print. No waiting in line.",
  },
  {
    id: "ac",
    icon: "❄️",
    ta: "முழுவதும் AC கடை",
    en: "Fully air-conditioned shop",
    textTa: "உங்கள் வேலை முடியும் வரை குளிர்ந்த AC கடையில் அமர்ந்து ஓய்வெடுங்கள்.",
    text: "Sit and relax in our cool AC shop while we do your work.",
  },
  {
    id: "calm",
    icon: "🪑",
    ta: "இருக்கை வசதி, அமைதியான சேவை",
    en: "Seating, no rush",
    textTa: "வசதியான இருக்கைகள். கூட்டமும் அவசரமும் இல்லாமல் நிம்மதியாக உங்கள் வேலையை முடிக்கலாம்.",
    text: "Comfortable seating. Finish your work peacefully, without a crowd or a hurry.",
  },
  {
    id: "safe",
    icon: "🛡",
    ta: "பாதுகாப்பான கோப்புகள்",
    en: "Safe and private",
    textTa: "ஒவ்வொரு கோப்பும் பாதுகாப்பு சோதனை செய்யப்பட்டு, பிரிண்ட் ஆன பின் நீக்கப்படும்.",
    text: "Every file is checked for safety and deleted after printing.",
  },
];

// Questions on the QR printing page (also given to Google as FAQ data).
export const QR_FAQ = [
  { q: "Do I need to install an app?", a: "No. Scan the QR code with your phone camera and the print page opens in your browser. No app, no login." },
  { q: "Which files can I send?", a: "PDF (best), Word (.docx) and photos (JPG or PNG). Up to 25 MB and 200 pages per file." },
  { q: "How much does it cost?", a: "Black & white A4 is ₹3 per sheet, the same for one side or both sides. You see the full price before you send." },
  { q: "How do I pay?", a: "Pay by UPI from your phone (GPay, PhonePe, Paytm) or pay cash at the counter when you collect." },
  { q: "How do I know my print is ready?", a: "After sending you get a token number. Your phone shows Waiting → Printing → Ready, and beeps when it is ready." },
  { q: "Is my file safe?", a: "Every file is checked for viruses and harmful content before it is accepted, only shop staff can see it, and it is deleted 2 hours after printing." },
  { q: "Can I wait at the shop?", a: "Yes. Our shop is fully air-conditioned with seating, so you can sit and relax while we print." },
];
