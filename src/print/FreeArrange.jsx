import { useEffect, useRef, useState } from "react";
import { printPixelsWide } from "./imaging";
import { MIN_DPI, printDpi } from "./fileCheck";
import { CARD_MM, clampPlacement, fillCopies, idCards, newPlacementId, newSheet, passportWidth, perSheet, placeAspect, sheetMm, unplaced } from "./arrange";

// The "Arrange on paper" editor. Photos and PDF pages sit on pages exactly as
// they will print.
//  • Drag a piece to move it (it snaps to the middle and the safe edges),
//    drag a corner to resize it, or use Smaller / Bigger / Turn.
//  • Undo / Redo every change (also Ctrl+Z / Ctrl+Y).
//  • Zoom with the + / − buttons or two fingers; drag the background to look around.
//  • Small pictures of every page: tap one to open it, move pages earlier / later.
//  • Photos too close to the paper's edge are outlined in red (printers can't print there).

const SIZES = [
  { label: "ID card size", mm: CARD_MM },
  { label: "Passport size", passport: true },
  { label: "Half page wide", frac: 0.5 },
  { label: "Full page wide", frac: 1 },
];
const QUICK = [
  { id: "1", label: "1 per page" },
  { id: "2", label: "2 per page" },
  { id: "4", label: "4 per page" },
  { id: "id", label: "ID card (front + back)" },
];
const MARGIN_MM = 5; // printers can't print right to the edge
const SNAP_PX = 9; // how close (on screen) before a piece snaps to a guide
const ZOOMS = [1, 1.5, 2, 3];

// A file's picture, turned the way it will print (`turn` in clockwise degrees).
function Thumb({ src, turn = src.turn, boxRatio }) {
  if (!src.thumb) return <span className="fa-blank">{src.kind === "pdf" ? `Page ${src.index + 1}` : ""}</span>;
  const t = ((turn % 360) + 360) % 360;
  if (!t) return <img src={src.thumb} alt="" draggable="false" />;
  const style = t === 180
    ? { transform: "rotate(180deg)" }
    : { position: "absolute", left: "50%", top: "50%", width: `${boxRatio * 100}%`, height: `${100 / boxRatio}%`, transform: `translate(-50%, -50%) rotate(${t}deg)` };
  return <img src={src.thumb} alt="" draggable="false" style={style} />;
}

const tooCloseToEdge = (p, h, mm) => p.x < MARGIN_MM - 0.05 || p.y < MARGIN_MM - 0.05 || p.x + p.w > mm.w - MARGIN_MM + 0.05 || p.y + h > mm.h - MARGIN_MM + 0.05;

export default function FreeArrange({ sources, paper, free, onChange, onClose, onEditPhoto, summary }) {
  const [snapshot] = useState(free); // Cancel puts this back
  const [sheetIx, setSheetIx] = useState(0);
  const [selected, setSelected] = useState(null);
  const [more, setMore] = useState(false);
  const [guides, setGuides] = useState({ x: [], y: [] });
  const [zoom, setZoom] = useState(1);
  const sheetRef = useRef(null);
  const stageRef = useRef(null);
  const drag = useRef(null);
  const pan = useRef(null);
  const pointers = useRef(new Map());
  const pinch = useRef(null);
  // Undo / redo: earlier and later versions of the whole arrangement.
  const undo = useRef([]);
  const redo = useRef([]);
  const [, setHistoryTick] = useState(0);

  const ix = Math.min(sheetIx, free.sheets.length - 1);
  const sheet = free.sheets[ix];
  const mm = sheetMm(paper, sheet.orientation); // page size in mm; placements are in mm too
  const byKey = new Map(sources.map((s) => [s.key, s]));
  const aspect = (p) => { const src = byKey.get(p.src); return src ? placeAspect(src, p) : 1; };
  const sel = sheet.placements.find((p) => p.id === selected);
  const selSrc = sel && byKey.get(sel.src);
  const missing = unplaced(free, sources);
  const selDpi = sel && selSrc?.kind === "image"
    ? Math.round(printDpi(printPixelsWide(selSrc.item.bitmap, selSrc.item.edits) / ((sel.r ?? 0) % 180 ? selSrc.aspect : 1), sel.w))
    : null;
  const selNearEdge = sel && selSrc?.kind === "image" && tooCloseToEdge(sel, sel.w / aspect(sel), mm);

  // Every change goes through here so it can be undone. During a drag only the
  // first step is remembered (record = false for the rest).
  const commit = (next, record = true) => {
    if (record) {
      undo.current = [...undo.current.slice(-49), free];
      redo.current = [];
      setHistoryTick((n) => n + 1);
    }
    onChange(next);
  };
  const doUndo = () => {
    if (!undo.current.length) return;
    redo.current = [...redo.current, free];
    const prev = undo.current[undo.current.length - 1];
    undo.current = undo.current.slice(0, -1);
    setHistoryTick((n) => n + 1);
    setSelected(null);
    onChange(prev);
  };
  const doRedo = () => {
    if (!redo.current.length) return;
    undo.current = [...undo.current, free];
    const next = redo.current[redo.current.length - 1];
    redo.current = redo.current.slice(0, -1);
    setHistoryTick((n) => n + 1);
    setSelected(null);
    onChange(next);
  };

  const setSheets = (fn, record = true) => commit({ ...free, sheets: fn(free.sheets) }, record);
  const setPlacements = (fn, record = true) => setSheets((ss) => ss.map((s, i) => (i === ix ? { ...s, placements: fn(s.placements) } : s)), record);
  const update = (id, patch, record = true) => setPlacements((ps) => ps.map((p) => (p.id === id ? clampPlacement({ ...p, ...patch }, aspect({ ...p, ...patch }), mm) : p)), record);

  const addPiece = (src) => {
    const w = Math.min(src.kind === "pdf" ? mm.w : mm.w * 0.45, mm.h * src.aspect * 0.95);
    const p = clampPlacement({ id: newPlacementId(), src: src.key, x: (mm.w - w) / 2, y: (mm.h - w / src.aspect) / 2, w }, src.aspect, mm);
    setPlacements((ps) => [...ps, p]);
    setSelected(p.id);
  };
  const duplicate = () => {
    if (!sel) return;
    const p = clampPlacement({ ...sel, id: newPlacementId(), x: sel.x + 6, y: sel.y + 6 }, aspect(sel), mm);
    setPlacements((ps) => [...ps, p]);
    setSelected(p.id);
  };
  const fill = () => {
    if (!sel) return;
    setSheets((ss) => ss.map((s, i) => (i === ix ? fillCopies(s, selSrc, sel.w, paper, sel.r ?? 0) : s)));
    setSelected(null);
  };
  const remove = () => { if (sel) { setPlacements((ps) => ps.filter((p) => p.id !== sel.id)); setSelected(null); } };
  const bringToFront = (id) => setPlacements((ps) => [...ps.filter((p) => p.id !== id), ps.find((p) => p.id === id)], false);
  const resizeAround = (p, w, r = p.r ?? 0) => {
    const a = aspect({ ...p, r });
    const cx = p.x + p.w / 2, cy = p.y + p.w / aspect(p) / 2;
    return { w, r, x: cx - w / 2, y: cy - w / a / 2 };
  };
  const setSize = (s) => sel && update(sel.id, resizeAround(sel, s.passport ? passportWidth({ aspect: aspect(sel) }) : s.mm ?? s.frac * mm.w));
  const grow = (factor) => sel && update(sel.id, resizeAround(sel, sel.w * factor));
  // Turn the photo a quarter on the page, keeping its printed size and middle.
  const turn = () => {
    if (!sel) return;
    const r = ((sel.r ?? 0) + 90) % 360;
    const h = sel.w / aspect(sel); // the new width is the old height
    update(sel.id, resizeAround(sel, h, r));
  };
  const center = () => sel && update(sel.id, { x: (mm.w - sel.w) / 2, y: (mm.h - sel.w / aspect(sel)) / 2 });
  // Pull a piece inside the printable area (shrinking it if it can't fit).
  const moveInside = () => {
    if (!sel) return;
    const a = aspect(sel);
    const w = Math.min(sel.w, mm.w - 2 * MARGIN_MM, (mm.h - 2 * MARGIN_MM) * a);
    const h = w / a;
    update(sel.id, { w, x: Math.min(Math.max(sel.x, MARGIN_MM), mm.w - MARGIN_MM - w), y: Math.min(Math.max(sel.y, MARGIN_MM), mm.h - MARGIN_MM - h) });
  };
  const quick = (q) => {
    commit(q === "id" ? idCards(sources, paper) : perSheet(sources, paper, Number(q)));
    setSheetIx(0);
    setSelected(null);
  };

  const goPage = (i) => { setSheetIx(Math.max(0, Math.min(free.sheets.length - 1, i))); setSelected(null); };
  const addSheet = () => {
    setSheets((ss) => [...ss, newSheet(sheet.orientation)]);
    setSheetIx(free.sheets.length);
    setSelected(null);
  };
  const removeSheet = () => {
    if (free.sheets.length < 2) return;
    setSheets((ss) => ss.filter((_, i) => i !== ix));
    setSheetIx(Math.max(0, ix - 1));
    setSelected(null);
  };
  const movePage = (by) => {
    const to = ix + by;
    if (to < 0 || to >= free.sheets.length) return;
    setSheets((ss) => { const next = [...ss]; const [pg] = next.splice(ix, 1); next.splice(to, 0, pg); return next; });
    setSheetIx(to);
  };
  const setOrientation = (o) => {
    const size = sheetMm(paper, o);
    setSheets((ss) => ss.map((s, i) => (i === ix ? { orientation: o, placements: s.placements.map((p) => clampPlacement(p, aspect(p), size)) } : s)));
  };

  // Snap a moving piece to the page's middle and safe edges; returns guides to show.
  const snap = (x, y, w, h, pxPerMm) => {
    const t = SNAP_PX / pxPerMm;
    const gx = [], gy = [];
    const xs = [[MARGIN_MM, x], [mm.w / 2, x + w / 2], [mm.w - MARGIN_MM, x + w]];
    const ys = [[MARGIN_MM, y], [mm.h / 2, y + h / 2], [mm.h - MARGIN_MM, y + h]];
    let best = null;
    for (const [line, at] of xs) if (Math.abs(line - at) < t && (!best || Math.abs(line - at) < Math.abs(best.d))) best = { d: line - at, line };
    if (best) { x += best.d; gx.push(best.line); }
    best = null;
    for (const [line, at] of ys) if (Math.abs(line - at) < t && (!best || Math.abs(line - at) < Math.abs(best.d))) best = { d: line - at, line };
    if (best) { y += best.d; gy.push(best.line); }
    return { x, y, gx, gy };
  };

  // Dragging: move the piece, or resize from a corner keeping its shape.
  const start = (e, p, mode) => {
    if (pointers.current.size > 1) return; // two fingers: zooming, not dragging
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setSelected(p.id);
    drag.current = { mode, id: p.id, sx: e.clientX, sy: e.clientY, start: { ...p }, before: free, moved: false, pxPerMm: sheetRef.current.getBoundingClientRect().width / mm.w };
  };
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const onDown = (e) => {
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) {
      drag.current = null;
      pan.current = null;
      const [a, b] = [...pointers.current.values()];
      pinch.current = { d: dist(a, b), z: zoom };
    }
  };
  const onStageDown = (e) => {
    setSelected(null);
    if (zoom > 1 && pointers.current.size === 1) {
      const st = stageRef.current;
      pan.current = { x: e.clientX, y: e.clientY, sl: st.scrollLeft, stp: st.scrollTop };
    }
  };
  const move = (e) => {
    if (pointers.current.has(e.pointerId)) pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch.current && pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      setZoom(Math.min(3, Math.max(1, pinch.current.z * (dist(a, b) / pinch.current.d))));
      return;
    }
    if (pan.current) {
      stageRef.current.scrollLeft = pan.current.sl - (e.clientX - pan.current.x);
      stageRef.current.scrollTop = pan.current.stp - (e.clientY - pan.current.y);
      return;
    }
    const d = drag.current;
    if (!d) return;
    // A tap only selects; the first real movement becomes one undo step for the whole drag.
    if (!d.moved) {
      if (Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 3) return;
      d.moved = true;
      undo.current = [...undo.current.slice(-49), d.before];
      redo.current = [];
      setHistoryTick((n) => n + 1);
      if (d.mode === "move") bringToFront(d.id);
    }
    const dx = (e.clientX - d.sx) / d.pxPerMm, dy = (e.clientY - d.sy) / d.pxPerMm; // in mm
    const s = d.start, a = aspect(s), h0 = s.w / a;
    if (d.mode === "move") {
      const sn = snap(s.x + dx, s.y + dy, s.w, h0, d.pxPerMm);
      setGuides({ x: sn.gx, y: sn.gy });
      update(d.id, { x: sn.x, y: sn.y }, false);
      return;
    }
    const gx = d.mode.includes("r") ? dx : -dx;
    const gy = (d.mode.includes("b") ? dy : -dy) * a;
    const w = Math.max(10, s.w + (Math.abs(gx) > Math.abs(gy) ? gx : gy));
    const h = w / a;
    update(d.id, {
      w,
      x: d.mode.includes("l") ? s.x + s.w - w : s.x,
      y: d.mode.includes("t") ? s.y + h0 - h : s.y,
    }, false);
  };
  const end = (e) => {
    pointers.current.delete(e?.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
    drag.current = null;
    pan.current = null;
    setGuides({ x: [], y: [] });
  };

  useEffect(() => {
    const onKey = (e) => {
      if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") { e.preventDefault(); if (e.shiftKey) doRedo(); else doUndo(); return; }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") { e.preventDefault(); doRedo(); return; }
      if (!sel) return;
      const moves = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }; // 1 mm
      if (moves[e.key]) { e.preventDefault(); update(sel.id, { x: sel.x + moves[e.key][0], y: sel.y + moves[e.key][1] }); }
      if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); remove(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const zoomBy = (dir) => setZoom(dir > 0
    ? ZOOMS.find((z) => z > zoom + 0.01) ?? 3
    : [...ZOOMS].reverse().find((z) => z < zoom - 0.01) ?? 1);

  const cm = (millimetres) => (millimetres / 10).toFixed(1);
  const placedCount = free.sheets.reduce((n, s) => n + s.placements.length, 0);

  return (
    <div className="pe fa" role="dialog" aria-modal="true" aria-label="Arrange on the sheet">
      <div className="pe-top">
        <button type="button" className="btn btn-outline btn-sm" onClick={() => { onChange(snapshot); onClose(); }}>Cancel</button>
        <div className="fa-undo">
          <button type="button" onClick={doUndo} disabled={!undo.current.length} aria-label="Undo" title="Undo (Ctrl+Z)">↶<small>Undo</small></button>
          <button type="button" onClick={doRedo} disabled={!redo.current.length} aria-label="Redo" title="Redo (Ctrl+Y)">↷<small>Redo</small></button>
        </div>
        <strong className="fa-title">Arrange on paper<small>{summary}</small></strong>
        <button type="button" className="btn btn-primary btn-sm" disabled={!placedCount} onClick={onClose}>Done</button>
      </div>

      <div ref={stageRef} className={`pe-stage fa-stage ${zoom > 1 ? "is-zoomed" : ""}`}
        onPointerDownCapture={onDown} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onPointerDown={onStageDown}>
        <div className="fa-sheet" ref={sheetRef} style={{ "--ratio": mm.h / mm.w, "--zoom": zoom }} aria-label={`Sheet ${ix + 1}, ${Math.round(mm.w)} × ${Math.round(mm.h)} mm`}>
          <div className="fa-margin" style={{ inset: `${(MARGIN_MM / mm.h) * 100}% ${(MARGIN_MM / mm.w) * 100}%` }} aria-hidden="true" />
          {guides.x.map((g) => <i key={`gx${g}`} className="fa-guide is-v" style={{ left: `${(g / mm.w) * 100}%` }} aria-hidden="true" />)}
          {guides.y.map((g) => <i key={`gy${g}`} className="fa-guide is-h" style={{ top: `${(g / mm.h) * 100}%` }} aria-hidden="true" />)}
          {sheet.placements.length === 0 && <p className="fa-empty">Empty page. Tap a file to put it here.</p>}
          {sheet.placements.map((p) => {
            const src = byKey.get(p.src);
            if (!src) return null;
            const a = placeAspect(src, p);
            const h = p.w / a;
            const on = p.id === selected;
            const edge = src.kind === "image" && tooCloseToEdge(p, h, mm);
            return (
              <div
                key={p.id}
                className={`fa-item ${on ? "is-on" : ""} ${src.kind === "pdf" ? "is-page" : ""} ${edge ? "is-edge" : ""}`}
                style={{ left: `${(p.x / mm.w) * 100}%`, top: `${(p.y / mm.h) * 100}%`, width: `${(p.w / mm.w) * 100}%`, height: `${(h / mm.h) * 100}%` }}
                onPointerDown={(e) => start(e, p, "move")}
                role="button"
                tabIndex={0}
                aria-label={`${src.name}, ${cm(p.w)} × ${cm(h)} cm. Drag to move.`}
                onFocus={() => setSelected(p.id)}
              >
                <Thumb src={src} turn={src.turn + (p.r ?? 0)} boxRatio={a} />
                {on && (
                  <>
                    {["tl", "tr", "bl", "br"].map((m) => (
                      <span key={m} className={`fa-handle fa-${m}`} onPointerDown={(e) => start(e, p, m)} aria-hidden="true" />
                    ))}
                    <span className={`fa-size ${p.y < 12 ? "is-below" : ""}`}>{cm(p.w)} × {cm(h)} cm</span>
                  </>
                )}
              </div>
            );
          })}
        </div>
        <div className="fa-zoom" onPointerDown={(e) => e.stopPropagation()}>
          <button type="button" onClick={() => zoomBy(-1)} disabled={zoom <= 1} aria-label="Zoom out">−</button>
          <button type="button" onClick={() => setZoom(1)} aria-label="Fit page">{Math.round(zoom * 100)}%</button>
          <button type="button" onClick={() => zoomBy(1)} disabled={zoom >= 3} aria-label="Zoom in">+</button>
        </div>
      </div>

      <div className="pe-tools fa-tools">
        <div className="pe-row fa-pager" aria-label="Pages">
          <button type="button" className="fa-arrow" onClick={() => goPage(ix - 1)} disabled={ix === 0} aria-label="Previous page">‹</button>
          <strong className="fa-pageno" aria-live="polite">Page {ix + 1} of {free.sheets.length}</strong>
          <button type="button" className="fa-arrow" onClick={() => goPage(ix + 1)} disabled={ix === free.sheets.length - 1} aria-label="Next page">›</button>
          <span className="fa-spacer" />
          <button type="button" className="btn btn-outline btn-sm" onClick={() => setOrientation(sheet.orientation === "portrait" ? "landscape" : "portrait")}
            aria-label={`Turn page (now ${sheet.orientation === "portrait" ? "upright" : "sideways"})`}>↻ Turn page</button>
          <button type="button" className="btn btn-outline btn-sm" onClick={addSheet}>+ Add page</button>
          {free.sheets.length > 1 && !sheet.placements.length && <button type="button" className="btn btn-outline btn-sm" onClick={removeSheet}>Delete page</button>}
        </div>

        {free.sheets.length > 1 && (
          <div className="fa-pages">
            <ol aria-label="All pages">
              {free.sheets.map((s, i) => {
                const smm = sheetMm(paper, s.orientation);
                return (
                  <li key={i}>
                    <button type="button" className={`fa-mini ${i === ix ? "is-on" : ""}`} style={{ "--ratio": smm.h / smm.w }} onClick={() => goPage(i)} aria-label={`Open page ${i + 1}`} aria-current={i === ix ? "page" : undefined}>
                      {s.placements.map((p) => {
                        const src = byKey.get(p.src);
                        if (!src) return null;
                        const a = placeAspect(src, p);
                        return <span key={p.id} style={{ left: `${(p.x / smm.w) * 100}%`, top: `${(p.y / smm.h) * 100}%`, width: `${(p.w / smm.w) * 100}%`, height: `${(p.w / a / smm.h) * 100}%` }} />;
                      })}
                      <em>{i + 1}</em>
                    </button>
                  </li>
                );
              })}
            </ol>
            <div className="fa-pagemove">
              <button type="button" className="btn btn-outline btn-sm" onClick={() => movePage(-1)} disabled={ix === 0}>← Move page earlier</button>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => movePage(1)} disabled={ix === free.sheets.length - 1}>Move page later →</button>
            </div>
          </div>
        )}

        {sel ? (
          <div className="fa-selected">
            <p className="fa-label">Size: <b>{cm(sel.w)} × {cm(sel.w / aspect(sel))} cm</b>
              {selDpi != null && (selDpi < MIN_DPI
                ? <span className="fa-blurry"> · ⚠ Too big, it may look blurry. Make it smaller.</span>
                : <span className="fa-sharp"> · ✓ Will print clear</span>)}
            </p>
            {selNearEdge && (
              <p className="fa-edge-warn" role="status">⚠ Too close to the edge of the paper, it may get cut off.
                <button type="button" onClick={moveInside}>Move inside</button></p>
            )}
            <div className="fa-big">
              <button type="button" onClick={() => grow(1 / 1.15)}><span>−</span>Smaller</button>
              <button type="button" onClick={() => grow(1.15)}><span>+</span>Bigger</button>
              <button type="button" onClick={turn}><span>↻</span>Turn</button>
              {selSrc?.kind === "image" && <button type="button" className="is-edit" onClick={() => onEditPhoto(selSrc.item)}><span>✏️</span>Edit photo</button>}
              <button type="button" className="is-del" onClick={remove}><span>🗑</span>Remove</button>
            </div>
            <button type="button" className="fa-more-btn" aria-expanded={more} onClick={() => setMore((m) => !m)}>{more ? "▾ Fewer options" : "▸ More options"}</button>
            {more && (
              <div className="pe-row fa-more">
                {SIZES.map((sz) => <button key={sz.label} type="button" className="btn btn-outline btn-sm" onClick={() => setSize(sz)}>{sz.label}</button>)}
                <button type="button" className="btn btn-outline btn-sm" onClick={center}>Centre</button>
                <button type="button" className="btn btn-outline btn-sm" onClick={duplicate}>+ Copy</button>
                <button type="button" className="btn btn-outline btn-sm" onClick={fill}>Fill page with copies</button>
              </div>
            )}
          </div>
        ) : (
          <div className="fa-quick">
            <p className="fa-hint">👆 <b>Tap a photo</b> to move it, change its size or edit it.</p>
            <p className="fa-label">Or arrange everything at once:</p>
            <div className="pe-row">
              {QUICK.map((q) => (
                <button key={q.id} type="button" className="btn btn-outline btn-sm" onClick={() => quick(q.id)}>{q.label}</button>
              ))}
            </div>
          </div>
        )}

        <div className="fa-tray">
          <p className="fa-label">
            Your files (tap to add to this page)
            {missing.length > 0 && <b className="fa-missing"> · {missing.length} not on any page, tap it to add</b>}
          </p>
          <ul>
            {sources.map((src) => {
              const off = missing.includes(src);
              return (
                <li key={src.key}>
                  <button type="button" className={off ? "is-off" : ""} onClick={() => addPiece(src)}
                    aria-label={`Add ${src.name} to page ${ix + 1}${off ? " (not on any page yet)" : ""}`}>
                    <Thumb src={src} boxRatio={1} /><span>+</span>
                    {src.kind === "pdf" && <em>{src.index + 1}</em>}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </div>
  );
}
