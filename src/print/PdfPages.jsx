import { useState } from "react";

// Choose which pages of a PDF to print, and turn any page.
// "Pages" box accepts things like 1-3, 5, 8-10.
function parseRange(text, count) {
  const set = new Set();
  for (const part of text.split(",").map((s) => s.trim()).filter(Boolean)) {
    const m = part.match(/^(\d+)(?:\s*-\s*(\d+))?$/);
    if (!m) return null;
    const a = Number(m[1]), b = Number(m[2] ?? m[1]);
    for (let n = Math.min(a, b); n <= Math.max(a, b); n++) if (n >= 1 && n <= count) set.add(n - 1);
  }
  return set;
}

export default function PdfPages({ item, onDone, onCancel }) {
  const [pages, setPages] = useState(item.pages);
  const [range, setRange] = useState("");
  const [rangeError, setRangeError] = useState("");
  const chosen = pages.filter((p) => p.include).length;

  const toggle = (i) => setPages((ps) => ps.map((p, j) => (j === i ? { ...p, include: !p.include } : p)));
  const turn = (i) => setPages((ps) => ps.map((p, j) => (j === i ? { ...p, rotate: (p.rotate + 90) % 360 } : p)));
  const applyRange = () => {
    const set = parseRange(range, pages.length);
    if (!set || !set.size) { setRangeError(`Write pages like 1-3, 5 (this PDF has ${pages.length} pages).`); return; }
    setRangeError("");
    setPages((ps) => ps.map((p, i) => ({ ...p, include: set.has(i) })));
  };

  return (
    <div className="pe" role="dialog" aria-modal="true" aria-label="Choose pages">
      <div className="pe-top">
        <button type="button" className="btn btn-outline btn-sm" onClick={onCancel}>Cancel</button>
        <strong>{chosen} of {pages.length} pages · பக்கங்கள்</strong>
        <button type="button" className="btn btn-primary btn-sm" disabled={!chosen} onClick={() => onDone(pages)}>Done</button>
      </div>
      <div className="pp-bar">
        <label className="pp-range">
          <span>Print pages</span>
          <input value={range} onChange={(e) => setRange(e.target.value)} placeholder="e.g. 1-3, 5" inputMode="numeric" />
        </label>
        <button type="button" className="btn btn-outline btn-sm" onClick={applyRange}>Apply</button>
        <button type="button" className="btn btn-outline btn-sm" onClick={() => setPages((ps) => ps.map((p) => ({ ...p, include: true })))}>All</button>
        {rangeError && <p className="pr-error">{rangeError}</p>}
      </div>
      <ul className="pp-grid">
        {pages.map((p, i) => (
          <li key={p.index} className={p.include ? "" : "is-off"}>
            <button type="button" className="pp-thumb" onClick={() => toggle(i)} aria-pressed={p.include} aria-label={`Page ${i + 1}: ${p.include ? "will print" : "skipped"}`}>
              {item.thumbs[i] ? <img src={item.thumbs[i]} alt="" style={{ rotate: `${p.rotate}deg` }} /> : <span>Page {i + 1}</span>}
              <span className="pp-check" aria-hidden="true">{p.include ? "✓" : ""}</span>
            </button>
            <div className="pp-meta">
              <span>Page {i + 1}</span>
              <button type="button" onClick={() => turn(i)} aria-label={`Turn page ${i + 1}`}>⟳</button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
