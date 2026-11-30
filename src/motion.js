// Scroll motion for the whole site, without touching each component.
//
// 1. Reveal: blocks listed in REVEAL fade and rise into place the first time
//    they scroll into view. Items that sit side by side (service rows, steps,
//    branch cards...) follow one another with a short stagger.
// 2. Header: the top bar gets a soft shadow once the page is scrolled, hides
//    while scrolling down and returns on any scroll up.
//
// Content is only hidden after this script has started (html.motion), so if
// it never runs, or the visitor prefers less motion, everything simply shows.

const REVEAL = [
  ".sec-head",
  ".svc-group",
  ".doc-links li",
  ".steps li",
  ".about-text",
  ".people",
  ".gallery-grid li",
  ".branch",
  ".find-more",
  ".map",
  ".rating-bar",
  ".quotes li",
  ".review-card",
  ".enquiry-card",
  ".services-warning",
  ".footer > .container",
  ".doc-title",
  ".doc-about",
  ".doc-progress",
  ".doc-step",
  ".doc-list li",
  ".doc-note",
  ".doc-actions",
  ".doc-contact",
  ".doc-more",
].join(", ");

const STAGGER_MS = 70;
const MAX_STAGGER = 6;

export function startMotion() {
  const root = document.documentElement;

  // Header: a shadow once the page has moved; the bar slides away while
  // scrolling down to read and comes back as soon as you scroll up.
  let lastY = window.scrollY;
  const onScroll = () => {
    const y = window.scrollY;
    root.classList.toggle("scrolled", y > 8);
    if (Math.abs(y - lastY) < 6) return; // ignore tiny jitters
    const goingDown = y > lastY;
    const dialogOpen = !!document.querySelector("dialog[open]");
    root.classList.toggle("nav-hidden", goingDown && y > 240 && !dialogOpen);
    lastY = y;
  };
  window.addEventListener("scroll", onScroll, { passive: true });
  // Show the bar again when someone tabs onto a menu link with the keyboard.
  document.addEventListener("focusin", (e) => {
    if (e.target.closest?.(".nav")) root.classList.remove("nav-hidden");
  });
  onScroll();

  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduce || !("IntersectionObserver" in window)) return;
  root.classList.add("motion");

  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        e.target.classList.add("is-in");
        io.unobserve(e.target);
      }
    },
    { rootMargin: "0px 0px -8% 0px", threshold: 0.08 }
  );

  // Tag new blocks (pages render after this runs, and lists can change).
  const scan = () => {
    document.querySelectorAll(REVEAL).forEach((el) => {
      if (el.hasAttribute("data-reveal")) return;
      el.setAttribute("data-reveal", "");
      const siblings = [...el.parentElement.children].filter((c) => c.matches(REVEAL));
      const i = Math.min(siblings.indexOf(el), MAX_STAGGER);
      el.style.setProperty("--reveal-delay", `${Math.max(i, 0) * STAGGER_MS}ms`);
      io.observe(el);
    });
  };

  let queued = false;
  const queueScan = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; scan(); });
  };
  new MutationObserver(queueScan).observe(document.getElementById("root"), { childList: true, subtree: true });
  queueScan();
}
