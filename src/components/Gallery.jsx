import { useEffect, useRef, useState } from "react";
import { PHOTOS } from "../data/photos";

// "Our shop" photo gallery. Tap a photo to see it large; arrows or swipe-free
// buttons move between photos, Escape or tapping outside closes it.
// Nothing renders until src/data/photos.js has photos in it.
export default function Gallery({ photos = PHOTOS }) {
  const [open, setOpen] = useState(-1);
  const ref = useRef(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open >= 0 && !d.open) d.showModal();
    if (open < 0 && d.open) d.close();
  }, [open]);

  useEffect(() => {
    if (open < 0) return undefined;
    const onKey = (e) => {
      if (e.key === "ArrowRight") setOpen((i) => (i + 1) % photos.length);
      if (e.key === "ArrowLeft") setOpen((i) => (i - 1 + photos.length) % photos.length);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, photos.length]);

  if (!photos.length) return null;
  const current = photos[open];

  return (
    <section className="section gallery" id="photos">
      <div className="container">
        <header className="sec-head">
          <h2><span lang="ta">எங்கள் கடை</span><span className="en">Our shop</span></h2>
          <p>So you know us when you arrive.</p>
        </header>
        <ul className="gallery-grid">
          {photos.map((p, i) => (
            <li key={p.src}>
              <button type="button" className="gallery-item" onClick={() => setOpen(i)} aria-label={`View photo: ${p.en}`}>
                <img src={p.src} alt={p.en} loading="lazy" decoding="async" />
                <span className="gallery-cap"><span lang="ta">{p.ta}</span> {p.en}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>

      <dialog
        ref={ref}
        className="lightbox"
        aria-label="Shop photo"
        onClose={() => setOpen(-1)}
        onClick={(e) => e.target === ref.current && ref.current.close()}
      >
        {current && (
          <figure>
            <img src={current.src} alt={current.en} />
            <figcaption><span lang="ta">{current.ta}</span> {current.en} <span className="lightbox-count">{open + 1} / {photos.length}</span></figcaption>
          </figure>
        )}
        {photos.length > 1 && (
          <>
            <button type="button" className="lightbox-nav prev" aria-label="Previous photo" onClick={() => setOpen((i) => (i - 1 + photos.length) % photos.length)}>‹</button>
            <button type="button" className="lightbox-nav next" aria-label="Next photo" onClick={() => setOpen((i) => (i + 1) % photos.length)}>›</button>
          </>
        )}
        <button type="button" className="dialog-close" aria-label="Close" onClick={() => ref.current.close()}><span aria-hidden="true">×</span></button>
      </dialog>
    </section>
  );
}
