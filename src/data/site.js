export const SITE = {
  name: "Sri Palaniyandavar Xerox",
  // Where the site is published. Change this one line if you move to your own domain.
  url: "https://sri-palaniyandavar-xerox.vercel.app",
  // Google Search Console "HTML tag" code (just the content="..." value). Empty until you verify.
  googleVerification: "",
  geo: { lat: 10.4539888, lng: 77.5144069 },
  addressLines: ["Rajendra Cross Rd, opp. to Sanjay Hospital,", "Indra Nagar, Palani, Tamil Nadu 624601"],
  phones: [
    { label: "72002 59009", tel: "+917200259009" },
    { label: "98436 66944", tel: "+919843666944" },
  ],
  whatsapp: "https://wa.me/917200259009",
  instagram: "https://www.instagram.com/sripalaniyandaverxerox/",
  facebook: "https://www.facebook.com/people/Sri-palaniyandayer-xerox/61574187865739/",
  email: "vijayxerox02@gmail.com",
  reviewUrl: "https://g.page/r/CfWYCbNoyCIbECk/review",
  // Shop UPI (Paytm), used for "Pay by UPI" on the customer's token page unless
  // Admin → Prices sets a different one or switches it off.
  upi: { upi_id: "paytm.s28qbhy@pty", payee: "Sri Palaniyandavar Xerox" },
  // Main branch on Google Maps: the listing page (photos, reviews, hours) and
  // turn-by-turn directions to its exact pin (10.4539888, 77.5144069).
  mapsUrl: "https://maps.google.com/?cid=1955345540238121205",
  directionsUrl: "https://www.google.com/maps/dir/?api=1&destination=10.4539888,77.5144069&travelmode=driving",
  mapsEmbed:
    "https://www.google.com/maps?q=Sri+Palaniandavar+Xerox,+Rajendra+Cross+Rd,+opp.+Sanjay+Hospital,+Indra+Nagar,+Palani,+Tamil+Nadu+624601&output=embed",
};

export const PRIMARY_TEL = `tel:${SITE.phones[0].tel}`;

// FormSubmit delivers enquiries to this inbox (the first submission sends an activation email to it).
export const ENQUIRY_ENDPOINT = "https://formsubmit.co/ajax/vijayxerox02@gmail.com";
