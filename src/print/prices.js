// Print prices and paper sizes, shared by the customer page and the admin.
// The live price list lives in Supabase (shop_settings → "prices", edited in
// /admin); DEFAULT_PRICES is used until it loads. The database works out the
// final price itself (print_price in supabase/print.sql) with the same rules.

export const DEFAULT_PRICES = {
  bw_a4: 3, bw_legal: 5, bw_a3: 10,
  color_a4: null, color_legal: null, photo_4x6: null,
  lam_a4: 40, lam_legal: 50,
};

export const PRICE_LABELS = {
  bw_a4: "B&W A4 · per sheet (one or both sides)",
  bw_legal: "B&W Legal · per sheet (one or both sides)",
  bw_a3: "B&W A3 · per sheet (one or both sides)",
  color_a4: "Colour A4 · per sheet",
  color_legal: "Colour Legal · per sheet",
  photo_4x6: "Photo sheet 4×6 (passport) · per sheet",
  lam_a4: "Lamination A4 · per sheet",
  lam_legal: "Lamination Legal · per sheet",
};

// Paper sizes in PDF points (1 mm = 2.8346 pt), portrait.
export const MM = 72 / 25.4;
export const PAPERS = {
  a4: { label: "A4", ta: "A4", w: 210 * MM, h: 297 * MM, color: true, duplex: true, lamination: true },
  legal: { label: "Legal", ta: "லீகல்", w: 8.5 * 72, h: 14 * 72, color: true, duplex: true, lamination: true },
  a3: { label: "A3", ta: "A3", w: 297 * MM, h: 420 * MM, color: false, duplex: true, lamination: false },
  photo_4x6: { label: "Photo 4×6", ta: "போட்டோ 4×6", w: 4 * 72, h: 6 * 72, color: true, duplex: false, lamination: false },
};

// Same rule as print_price() in the database. Returns null when a needed price isn't set.
// Charged per sheet of paper: printed on one side or both, a sheet costs the same.
// Double-sided, two pages share a sheet; blank back pages (blanks) are in the
// file and count towards the sheets, so a page with a blank back is one sheet.
export function priceFor({ color, paper, pages, copies, lamination, duplex = false, blanks = 0 }, prices = DEFAULT_PRICES) {
  const rate = paper === "photo_4x6" ? prices.photo_4x6 : prices[`${color ? "color" : "bw"}_${paper}`];
  if (rate == null) return null;
  let lam = 0;
  if (lamination > 0) {
    lam = prices[`lam_${paper}`];
    if (lam == null) return null;
  }
  return rate * sheetsFor({ pages: pages + (duplex ? blanks : 0), copies, duplex }) + lam * lamination;
}

// Sheets of paper used (price and lamination): double-sided halves the sheets.
export const sheetsFor = ({ pages, copies, duplex }) => (duplex ? Math.ceil(pages / 2) : pages) * copies;

export const rupees = (n) => (n == null ? "—" : `₹${Number(n).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`);
