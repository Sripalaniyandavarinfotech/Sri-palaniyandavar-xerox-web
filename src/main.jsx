import { StrictMode, Suspense, lazy } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import ErrorBoundary from "./components/ErrorBoundary";
import ErrorPage from "./components/ErrorPage";
import Needed from "./components/Needed";
import Legal from "./components/Legal";
import SiteMap from "./components/SiteMap";
import QrPrinting from "./components/QrPrinting";
import { NEEDED, NEEDED_BASE } from "./data/needed";
import "./index.css";

// The admin page loads only when someone opens /admin.
const Admin = lazy(() => import("./components/Admin"));
// The phone printing page (and its PDF tools) loads only when someone opens /print.
const PrintPage = lazy(() => import("./print/PrintPage"));
import { startMotion } from "./motion";

// Pages: the home page, /needed (documents needed for each certificate) and
// /needed/<slug>. Any other address (a wrong or old link) gets the 404 page;
// hosts serve the built 404.html for those, which loads this same script.
const path = window.location.pathname.replace(/\/(index\.html)?$/, "").replace(/\/+$/, "");

function route() {
  if (path === "") return <App />;
  if (path === "/admin") return <Suspense fallback={null}><Admin /></Suspense>;
  if (path === "/print") return <Suspense fallback={null}><PrintPage /></Suspense>;
  if (path === "/terms") return <Legal which="terms" />;
  if (path === "/privacy") return <Legal which="privacy" />;
  if (path === "/sitemap") return <SiteMap />;
  if (path === "/qr-printing") return <QrPrinting />;
  if (path === NEEDED_BASE) return <Needed />;
  if (path.startsWith(`${NEEDED_BASE}/`)) {
    const slug = path.slice(NEEDED_BASE.length + 1);
    if (NEEDED.some((n) => n.slug === slug)) return <Needed slug={slug} />;
  }
  return <ErrorPage variant="notfound" />;
}

startMotion();

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <ErrorBoundary>
      {route()}
    </ErrorBoundary>
  </StrictMode>
);

// Fade out the xerox-machine loader. It only plays on the home page on the
// first visit (the loader's own script hides it elsewhere); there it stays for
// one full copy (3.2s) and then fades, even if the page was ready sooner.
const loader = document.getElementById("loader");
if (loader) {
  if (document.documentElement.classList.contains("no-loader")) {
    loader.remove();
  } else {
    try { sessionStorage.setItem("loader-seen", "1"); } catch { /* storage blocked */ }
    const ONE_COPY = 3200;
    const loaded = new Promise((done) => (document.readyState === "complete" ? done() : window.addEventListener("load", done, { once: true })));
    const cap = new Promise((done) => setTimeout(done, 5000));
    Promise.race([Promise.all([loaded, document.fonts?.ready]), cap]).then(() => {
      setTimeout(() => {
        loader.classList.add("loader-done");
        setTimeout(() => loader.remove(), 600);
      }, Math.max(0, ONE_COPY - performance.now()));
    });
  }
}

// Home-screen app: register the service worker on the live site only (in
// development it would keep serving old files while editing).
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => {}));
}
