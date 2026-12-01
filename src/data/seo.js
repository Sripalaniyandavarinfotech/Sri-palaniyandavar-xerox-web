// Search engine data, built from the same files the site shows, so Google and
// the page never disagree. vite.config.js puts this into every page at build
// time (see the "seo" plugin there).
import { SITE } from "./site.js";
import { BRANCHES } from "./needed.js";
import { HOURS } from "./hours.js";

const DAY_NAMES = { mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday", sun: "Sunday" };

// Groups days with the same hours into schema.org OpeningHoursSpecification.
function openingHours(hours) {
  if (!hours) return undefined;
  const byTimes = new Map();
  for (const [d, periods] of Object.entries(hours)) {
    for (const [opens, closes] of periods) {
      const key = `${opens}-${closes}`;
      if (!byTimes.has(key)) byTimes.set(key, { "@type": "OpeningHoursSpecification", dayOfWeek: [], opens, closes });
      byTimes.get(key).dayOfWeek.push(DAY_NAMES[d]);
    }
  }
  return [...byTimes.values()];
}

const [main, thoppampatti] = BRANCHES;

export function shopJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "LocalBusiness",
    "@id": `${SITE.url}/#shop`,
    name: SITE.name,
    alternateName: ["ஸ்ரீ பழனியாண்டவர் ஜெராக்ஸ்", "SRI PALANIYANDAVER XEROX"],
    description:
      "First QR printing shop in Palani (send files from your phone, collect the print with a token). Fully air-conditioned shop with seating. Xerox and printing, registered Aadhaar centre, TNEGA e-Sevai centre and CSC (Common Service Centre): photocopies, printouts, Aadhaar updates, government certificates, bill payments, money transfer and ticket booking.",
    amenityFeature: [
      { "@type": "LocationFeatureSpecification", name: "Air conditioning", value: true },
      { "@type": "LocationFeatureSpecification", name: "Seating area", value: true },
      { "@type": "LocationFeatureSpecification", name: "QR code printing from your phone", value: true },
    ],
    url: SITE.url,
    image: `${SITE.url}/logo.webp`,
    logo: `${SITE.url}/logo.webp`,
    telephone: main.phones.map((p) => p.tel),
    email: SITE.email,
    priceRange: "₹",
    address: {
      "@type": "PostalAddress",
      streetAddress: "Rajendra Cross Rd, opp. to Sanjay Hospital, Indra Nagar",
      addressLocality: "Palani",
      addressRegion: "Tamil Nadu",
      postalCode: "624601",
      addressCountry: "IN",
    },
    geo: { "@type": "GeoCoordinates", latitude: SITE.geo.lat, longitude: SITE.geo.lng },
    hasMap: SITE.mapsUrl,
    openingHoursSpecification: openingHours(HOURS.main),
    areaServed: ["Palani", "Thoppampatti", "Dindigul district"],
    sameAs: [SITE.instagram, SITE.facebook, SITE.mapsUrl],
    knowsAbout: ["QR printing", "Print from phone", "Xerox", "Photocopy", "Printing", "Aadhaar update", "e-Sevai", "Community certificate", "Ration card", "PAN card", "Passport", "Bill payment", "Money transfer", "Train tickets"],
    department: [
      {
        "@type": "LocalBusiness",
        name: `${SITE.name} – ${thoppampatti.en}`,
        telephone: thoppampatti.phones.map((p) => p.tel),
        address: { "@type": "PostalAddress", streetAddress: "1/55, Palani Road, Opposite Union Office", addressLocality: "Thoppampatti", addressRegion: "Tamil Nadu", addressCountry: "IN" },
        openingHoursSpecification: openingHours(HOURS.thoppampatti),
      },
    ],
  };
}
