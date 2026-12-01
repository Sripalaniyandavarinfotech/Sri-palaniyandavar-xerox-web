import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { NEEDED, neededPath } from "./src/data/needed.js";
import { SITE } from "./src/data/site.js";
import { shopJsonLd } from "./src/data/seo.js";
import { QR_FAQ } from "./src/data/highlights.js";

const escape = (s) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

// Puts the xerox-machine loader (src/loader.html) into every page, right
// before the app's root, so it shows before any script has loaded.
function pageLoader() {
  const file = resolve(__dirname, "src/loader.html");
  return {
    name: "page-loader",
    // Read on every request, so edits to loader.html show up without restarting.
    transformIndexHtml: (html) =>
      html.replace('<div id="root"></div>', `${readFileSync(file, "utf8")}\n  <div id="root"></div>`),
  };
}

// Search engine tags on every page: the shop's details for Google (JSON-LD),
// the page's canonical address, share-preview tags and the Search Console
// code. The 404 page is left out (it is marked noindex).
function seo() {
  return {
    name: "seo",
    transformIndexHtml(html, ctx) {
      if (ctx.path.endsWith("404.html")) return html;
      const tags = [
        `<link rel="canonical" href="${SITE.url}/" />`,
        `<meta property="og:url" content="${SITE.url}/" />`,
        `<meta property="og:site_name" content="${SITE.name}" />`,
        `<meta property="og:image" content="${SITE.url}/logo.webp" />`,
        `<meta property="og:locale" content="en_IN" />`,
        `<meta name="twitter:card" content="summary" />`,
        SITE.googleVerification ? `<meta name="google-site-verification" content="${SITE.googleVerification}" />` : "",
        `<script type="application/ld+json">${JSON.stringify(shopJsonLd())}</script>`,
      ].filter(Boolean);
      return html.replace("</head>", `  ${tags.join("\n  ")}\n</head>`);
    },
  };
}

// Writes a copy of the built index.html for /needed and each /needed/<slug>,
// with that page's own title and description. Static hosts then serve those
// links directly (status 200), and WhatsApp shows the right title in its preview.
function neededPages() {
  return {
    name: "needed-pages",
    apply: "build",
    closeBundle() {
      const dist = resolve(__dirname, "dist");
      const base = readFileSync(resolve(dist, "index.html"), "utf8");
      const pages = [
        {
          path: neededPath(),
          title: "Documents needed for certificates — Sri Palaniyandavar Xerox, Palani",
          desc: "தேவையான ஆவணங்கள்: ஜாதி சான்றிதழ், முதல் பட்டதாரி, OBC, நலவாரியம், ரேஷன் கார்டு. Document checklists for Community, First Graduate, OBC, Labour Welfare Board and Ration Card applications.",
        },
        ...NEEDED.map((n) => ({
          path: neededPath(n.slug),
          title: `${n.ta} | ${n.en} – Documents needed`,
          desc: `${n.lists.flatMap((l) => l.items).map((i) => i.en).join(", ")}.`,
        })),
      ];
      for (const p of pages) {
        const meta = [
          `<title>${escape(p.title)}</title>`,
          `<meta name="description" content="${escape(p.desc)}" />`,
          `<meta property="og:title" content="${escape(p.title)}" />`,
          `<meta property="og:description" content="${escape(p.desc)}" />`,
          `<meta property="og:type" content="website" />`,
        ].join("\n  ");
        const html = base
          .replace(/<title>[\s\S]*?<\/title>/, "")
          .replace(/<meta name="description"[^>]*>/, "")
          .replace(`<link rel="canonical" href="${SITE.url}/" />`, `<link rel="canonical" href="${SITE.url}${p.path}" />`)
          .replace(`<meta property="og:url" content="${SITE.url}/" />`, `<meta property="og:url" content="${SITE.url}${p.path}" />`)
          .replace("</head>", `  ${meta}\n</head>`);
        const out = resolve(dist, `.${p.path}/index.html`);
        mkdirSync(dirname(out), { recursive: true });
        writeFileSync(out, html);
      }

      // /print (the QR code page) gets its own file too; it's for customers in the shop, not search.
      const printOut = resolve(dist, "print/index.html");
      mkdirSync(dirname(printOut), { recursive: true });
      writeFileSync(printOut, base
        .replace(/<title>[\s\S]*?<\/title>/, "<title>Print from your phone – Sri Palaniyandavar Xerox</title>")
        .replace("</head>", '  <meta name="robots" content="noindex" />\n</head>'));

      // /qr-printing: what QR printing is, with its questions as FAQ data for Google.
      {
        const title = "QR printing in Palani – first in Palani | Sri Palaniyandavar Xerox";
        const desc = "First QR printing shop in Palani: scan the QR, send your PDF, Word file or photo from your phone, and collect the print with a token. ₹3 per A4 sheet. Fully air-conditioned shop with seating.";
        const faq = { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: QR_FAQ.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) };
        const out = resolve(dist, "qr-printing/index.html");
        mkdirSync(dirname(out), { recursive: true });
        writeFileSync(out, base
          .replace(/<title>[\s\S]*?<\/title>/, `<title>${escape(title)}</title>`)
          .replace(/<meta name="description"[^>]*>/, `<meta name="description" content="${escape(desc)}" />`)
          .replace(`<link rel="canonical" href="${SITE.url}/" />`, `<link rel="canonical" href="${SITE.url}/qr-printing" />`)
          .replace(`<meta property="og:url" content="${SITE.url}/" />`, `<meta property="og:url" content="${SITE.url}/qr-printing" />`)
          .replace("</head>", `  <meta property="og:title" content="${escape(title)}" />\n  <meta property="og:description" content="${escape(desc)}" />\n  <script type="application/ld+json">${JSON.stringify(faq)}</script>\n</head>`));
      }

      // Terms and Privacy pages, each with its own title and description.
      for (const [slug, title, desc] of [
        ["terms", "Terms & Conditions – Phone printing | Sri Palaniyandavar Xerox", "Terms for sending files to print from your phone at Sri Palaniyandavar Xerox, Palani: what you may send, prices, payment at the counter, collection and cancellation."],
        ["privacy", "Privacy Policy | Sri Palaniyandavar Xerox", "How Sri Palaniyandavar Xerox, Palani collects, uses, stores and deletes your name, mobile number and print files, and your rights under India's DPDP Act 2023."],
        ["sitemap", "Sitemap – all pages | Sri Palaniyandavar Xerox", "Every page of the Sri Palaniyandavar Xerox website, Palani: services, documents needed for certificates, phone printing, contact and policies."],
      ]) {
        const out = resolve(dist, `${slug}/index.html`);
        mkdirSync(dirname(out), { recursive: true });
        writeFileSync(out, base
          .replace(/<title>[\s\S]*?<\/title>/, `<title>${escape(title)}</title>`)
          .replace(/<meta name="description"[^>]*>/, `<meta name="description" content="${escape(desc)}" />`)
          .replace(`<link rel="canonical" href="${SITE.url}/" />`, `<link rel="canonical" href="${SITE.url}/${slug}" />`)
          .replace(`<meta property="og:url" content="${SITE.url}/" />`, `<meta property="og:url" content="${SITE.url}/${slug}" />`));
      }

      // /admin gets its own file so the host serves it directly; never indexed.
      const adminOut = resolve(dist, "admin/index.html");
      mkdirSync(dirname(adminOut), { recursive: true });
      writeFileSync(adminOut, base
        .replace(/<title>[\s\S]*?<\/title>/, "<title>Admin – Sri Palaniyandavar Xerox</title>")
        .replace(/\s*<script type="application\/ld\+json">[\s\S]*?<\/script>/, "")
        .replace("</head>", '  <meta name="robots" content="noindex, nofollow" />\n</head>'));

      // Sitemap (sitemaps.org 0.9) and robots.txt, so search engines find every public page.
      // /admin (staff only) and /print (used at the counter) are left out and blocked in robots.txt.
      const today = new Date().toISOString().slice(0, 10);
      const entries = [
        { path: "/", changefreq: "weekly", priority: "1.0", image: { loc: `${SITE.url}/logo.webp`, title: SITE.name } },
        { path: "/qr-printing", changefreq: "monthly", priority: "0.9" },
        { path: neededPath(), changefreq: "monthly", priority: "0.8" },
        ...NEEDED.map((n) => ({ path: neededPath(n.slug), changefreq: "monthly", priority: "0.7" })),
        { path: "/terms", changefreq: "yearly", priority: "0.3" },
        { path: "/privacy", changefreq: "yearly", priority: "0.3" },
        { path: "/sitemap", changefreq: "monthly", priority: "0.3" },
      ];
      const xmlEscape = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
      const urls = entries.map((e) => [
        "  <url>",
        `    <loc>${xmlEscape(SITE.url + e.path)}</loc>`,
        `    <lastmod>${today}</lastmod>`,
        `    <changefreq>${e.changefreq}</changefreq>`,
        `    <priority>${e.priority}</priority>`,
        e.image ? `    <image:image>\n      <image:loc>${xmlEscape(e.image.loc)}</image:loc>\n      <image:title>${xmlEscape(e.image.title)}</image:title>\n    </image:image>` : "",
        "  </url>",
      ].filter(Boolean).join("\n")).join("\n");
      writeFileSync(resolve(dist, "sitemap.xml"),
        `<?xml version="1.0" encoding="UTF-8"?>\n` +
        `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"\n        xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${urls}\n</urlset>\n`);
      writeFileSync(resolve(dist, "robots.txt"),
        `# Sri Palaniyandavar Xerox\nUser-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /print\n\nSitemap: ${SITE.url}/sitemap.xml\n`);
    },
  };
}

export default defineConfig({
  plugins: [react(), pageLoader(), seo(), neededPages()],
  server: { port: 5173 },
  build: {
    rollupOptions: {
      // 404.html is served by static hosts for unknown addresses; it loads the same app, which shows the 404 page.
      input: { main: "index.html", notFound: "404.html" },
    },
  },
});
