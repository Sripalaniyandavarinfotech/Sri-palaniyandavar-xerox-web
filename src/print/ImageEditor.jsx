import { useEffect, useRef, useState } from "react";
import { DEFAULT_EDITS, applyTone, editedAspect, rotatedCanvas } from "./imaging";
import { detectPage, orderCorners } from "./pageEdges";

// Full-screen photo editor: crop (drag the box or its corners), turn, straighten,
// brightness, contrast and look (original / B&W / scan), and "Straighten page"
// for photos of documents (find the paper's corners and flatten it).
const LOOKS = [
  { id: "original", en: "Original", ta: "அசல்" },
  { id: "bw", en: "Black & white", ta: "கருப்பு வெள்ளை" },
  { id: "scan", en: "Scan (clean paper)", ta: "ஸ்கேன்" },
];
const MIN = 0.05;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// Page corners are kept on the photo as taken; the screen shows it turned.
// These convert between the two (q = clockwise quarter turn in degrees).
const toView = (p, q) => (q === 90 ? { x: 1 - p.y, y: p.x } : q === 180 ? { x: 1 - p.x, y: 1 - p.y } : q === 270 ? { x: p.y, y: 1 - p.x } : p);
const fromView = (v, q) => (q === 90 ? { x: v.y, y: 1 - v.x } : q === 180 ? { x: 1 - v.x, y: 1 - v.y } : q === 270 ? { x: 1 - v.y, y: v.x } : v);

export default function ImageEditor({ item, onDone, onCancel, onPlaceOnSheet }) {
  const [edits, setEdits] = useState(item.edits);
  const [preview, setPreview] = useState("");
  const [corners, setCorners] = useState(null); // while placing the page corners
  const [pageNote, setPageNote] = useState("");
  const boxRef = useRef(null);
  const drag = useRef(null);
  const q = ((edits.rotate % 360) + 360) % 360;
  const placing = corners !== null;

  // Redraw the preview whenever turning, straightening or tone changes. While
  // placing page corners, the whole photo is shown as taken (only turned).
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      const c = placing
        ? rotatedCanvas(item.bitmap, { ...DEFAULT_EDITS, rotate: edits.rotate }, 900)
        : applyTone(rotatedCanvas(item.bitmap, edits, 900), edits);
      setPreview(c.toDataURL("image/jpeg", 0.85));
    });
    return () => cancelAnimationFrame(id);
  }, [item.bitmap, placing, edits.corners, edits.rotate, edits.straighten, edits.brightness, edits.contrast, edits.look]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (patch) => setEdits((e) => ({ ...e, ...patch }));
  // Crop box in passport shape (35 × 45 mm), as big as fits, centred.
  const passportCrop = () => {
    const r = editedAspect(item.bitmap, { ...edits, crop: DEFAULT_EDITS.crop }); // whole photo, width ÷ height
    const want = 35 / 45;
    const crop = r > want ? { w: want / r, h: 1 } : { w: 1, h: r / want };
    set({ crop: { x: (1 - crop.w) / 2, y: (1 - crop.h) / 2, ...crop } });
  };
  const turn = (by) => set({ rotate: (edits.rotate + by + 360) % 360, crop: DEFAULT_EDITS.crop });

  const onPointerDown = (mode) => (e) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    drag.current = { mode, startX: e.clientX, startY: e.clientY, crop: { ...edits.crop }, rect: boxRef.current.getBoundingClientRect() };
  };
  const onPointerMove = (e) => {
    const d = drag.current;
    if (!d) return;
    if (d.mode === "corner") {
      const v = { x: clamp((e.clientX - d.rect.left) / d.rect.width, 0, 1), y: clamp((e.clientY - d.rect.top) / d.rect.height, 0, 1) };
      setCorners((cs) => cs.map((p, i) => (i === d.index ? fromView(v, q) : p)));
      return;
    }
    const dx = (e.clientX - d.startX) / d.rect.width, dy = (e.clientY - d.startY) / d.rect.height;
    let { x, y, w, h } = d.crop;
    if (d.mode === "move") {
      x = clamp(x + dx, 0, 1 - w);
      y = clamp(y + dy, 0, 1 - h);
    } else {
      if (d.mode.includes("l")) { const nx = clamp(x + dx, 0, x + w - MIN); w += x - nx; x = nx; }
      if (d.mode.includes("r")) w = clamp(w + dx, MIN, 1 - x);
      if (d.mode.includes("t")) { const ny = clamp(y + dy, 0, y + h - MIN); h += y - ny; y = ny; }
      if (d.mode.includes("b")) h = clamp(h + dy, MIN, 1 - y);
    }
    set({ crop: { x, y, w, h } });
  };
  const onPointerUp = () => { drag.current = null; };
  const grabCorner = (index) => (e) => {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    drag.current = { mode: "corner", index, rect: boxRef.current.getBoundingClientRect() };
  };

  // Find the paper and show its corners to check (or drag into place).
  const findPage = () => {
    const { corners: found, found: ok } = edits.corners ? { corners: edits.corners, found: true } : detectPage(item.bitmap);
    setCorners(found);
    setPageNote(ok
      ? "Found the page. If a dot isn't on a corner of the paper, drag it there."
      : "Couldn't find the page by itself. Drag the 4 dots to the corners of the paper.");
  };
  const applyPage = () => {
    set({ corners: orderCorners(corners), crop: DEFAULT_EDITS.crop, straighten: 0 });
    setCorners(null);
  };

  const c = edits.crop;
  const pct = (v) => `${v * 100}%`;

  return (
    <div className="pe" role="dialog" aria-modal="true" aria-label="Edit photo">
      <div className="pe-top">
        <button type="button" className="btn btn-outline btn-sm" onClick={onCancel}>Cancel</button>
        <strong>Edit photo · படத்தைத் திருத்து</strong>
        <button type="button" className="btn btn-primary btn-sm" disabled={placing} onClick={() => onDone(edits)}>Done</button>
      </div>

      <div className="pe-stage" onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}>
        <div className="pe-box" ref={boxRef}>
          {preview && <img src={preview} alt="Photo being edited" draggable="false" />}
          {placing ? (
            <>
              <svg className="pe-quad" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                <polygon points={corners.map((p) => { const v = toView(p, q); return `${v.x * 100},${v.y * 100}`; }).join(" ")} />
              </svg>
              {corners.map((p, i) => {
                const v = toView(p, q);
                return <span key={i} className="pe-pt" style={{ left: pct(v.x), top: pct(v.y) }} onPointerDown={grabCorner(i)} aria-label={`Page corner ${i + 1}: drag onto a corner of the paper`} role="slider" aria-valuetext={`${Math.round(v.x * 100)}% across, ${Math.round(v.y * 100)}% down`} />;
              })}
            </>
          ) : (<>
          <div className="pe-shade" style={{ clipPath: `polygon(0 0,100% 0,100% 100%,0 100%,0 0,${pct(c.x)} ${pct(c.y)},${pct(c.x)} ${pct(c.y + c.h)},${pct(c.x + c.w)} ${pct(c.y + c.h)},${pct(c.x + c.w)} ${pct(c.y)},${pct(c.x)} ${pct(c.y)})` }} />
          <div className="pe-crop" style={{ left: pct(c.x), top: pct(c.y), width: pct(c.w), height: pct(c.h) }} onPointerDown={onPointerDown("move")} aria-label="Crop area: drag to move">
            {["tl", "tr", "bl", "br"].map((m) => (
              <span key={m} className={`pe-handle pe-${m}`} onPointerDown={(e) => { e.stopPropagation(); onPointerDown(m)(e); }} aria-hidden="true" />
            ))}
          </div>
          </>)}
        </div>
      </div>

      {placing ? (
        <div className="pe-tools pe-page-tools">
          <p className="pe-note" role="status">{pageNote}</p>
          <div className="pe-row">
            <button type="button" className="btn btn-outline btn-sm" onClick={() => setCorners(null)}>Cancel</button>
            <button type="button" className="btn btn-marigold" onClick={applyPage}>✓ Straighten page · நேராக்கு</button>
          </div>
        </div>
      ) : (
      <div className="pe-tools">
        <div className="pe-row pe-page-row">
          <button type="button" className="btn btn-outline btn-sm pe-find" onClick={findPage}>
            📐 {edits.corners ? "Adjust page corners" : "Straighten document"} <small lang="ta">ஆவணத்தை நேராக்கு</small>
          </button>
          {edits.corners && <button type="button" className="btn btn-outline btn-sm" onClick={() => set({ corners: null, crop: DEFAULT_EDITS.crop })}>Undo page fix</button>}
          {edits.corners && edits.look === "original" && <button type="button" className="btn btn-outline btn-sm" onClick={() => set({ look: "scan" })}>Make it look scanned</button>}
        </div>
        {onPlaceOnSheet && (
          <button type="button" className="btn btn-marigold pe-place" onClick={() => onPlaceOnSheet(edits)}>
            📄 Place on sheet · தாளில் வைக்கவும்
            <small>Move and resize it on the A4 sheet, add more photos</small>
          </button>
        )}
        <div className="pe-row">
          <button type="button" className="btn btn-outline btn-sm" onClick={() => turn(-90)} aria-label="Turn left">⟲ Turn left</button>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => turn(90)} aria-label="Turn right">Turn right ⟳</button>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => set({ crop: DEFAULT_EDITS.crop })}>Full photo</button>
          <button type="button" className="btn btn-outline btn-sm" onClick={passportCrop}>Passport shape</button>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => setEdits(DEFAULT_EDITS)}>Reset all</button>
        </div>
        <label className="pe-slider"><span>Straighten · நேராக்கு <b>{edits.straighten}°</b></span>
          <input type="range" min="-15" max="15" step="0.5" value={edits.straighten} onChange={(e) => set({ straighten: Number(e.target.value) })} /></label>
        <label className="pe-slider"><span>Brightness · வெளிச்சம் <b>{edits.brightness}</b></span>
          <input type="range" min="-60" max="60" value={edits.brightness} onChange={(e) => set({ brightness: Number(e.target.value) })} /></label>
        <label className="pe-slider"><span>Contrast · கான்ட்ராஸ்ட் <b>{edits.contrast}</b></span>
          <input type="range" min="-60" max="60" value={edits.contrast} onChange={(e) => set({ contrast: Number(e.target.value) })} /></label>
        <div className="pe-looks" role="radiogroup" aria-label="Look">
          {LOOKS.map((l) => (
            <button key={l.id} type="button" role="radio" aria-checked={edits.look === l.id} className={edits.look === l.id ? "is-on" : ""} onClick={() => set({ look: l.id })}>
              {l.en}<small lang="ta">{l.ta}</small>
            </button>
          ))}
        </div>
      </div>
      )}
    </div>
  );
}
