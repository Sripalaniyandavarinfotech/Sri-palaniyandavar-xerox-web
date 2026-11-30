import { useEffect, useState } from "react";

// Full-screen panel while a print job is being sent: a sheet flies into the
// printer tray, the real steps tick off below, and the upload shows real
// progress. Ends in a big tick with the token, or a kind message with "Try again".
//
// state = { stage: "check" | "register" | "upload" | "confirm" | "done" | "error",
//           loaded, total, token, error }

const STEPS = [
  { id: "check", en: "Final safety check", ta: "பாதுகாப்பு சோதனை" },
  { id: "register", en: "Telling the shop", ta: "கடைக்குத் தெரிவிக்கிறது" },
  { id: "upload", en: "Uploading your file", ta: "கோப்பு அனுப்புகிறது" },
  { id: "confirm", en: "Confirming", ta: "உறுதி செய்கிறது" },
];
const ORDER = STEPS.map((s) => s.id);
// "820 KB", "2.4 MB", "15 MB"
const size = (bytes) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / (1024 * 1024)).toFixed(bytes < 10 * 1024 * 1024 ? 1 : 0)} MB`);

export default function UploadPanel({ state, onRetry, onClose }) {
  const { stage, loaded = 0, total = 0, token, error } = state;
  const failedAt = state.failedAt;
  const current = stage === "error" ? failedAt : stage;
  const ix = stage === "done" ? ORDER.length : ORDER.indexOf(current);
  const pct = total ? Math.min(100, Math.round((loaded / total) * 100)) : 0;

  // Slow connection: no upload progress for 8 seconds.
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    setSlow(false);
    if (stage !== "upload") return undefined;
    const t = setTimeout(() => setSlow(true), 8000);
    return () => clearTimeout(t);
  }, [stage, loaded]);

  const title = stage === "done" ? "Sent!" : stage === "error" ? "Not sent yet" : "Sending to the shop…";
  const titleTa = stage === "done" ? "அனுப்பப்பட்டது!" : stage === "error" ? "இன்னும் அனுப்பவில்லை" : "கடைக்கு அனுப்புகிறது…";

  return (
    <div className={`up up-${stage}`} role="dialog" aria-modal="true" aria-label="Sending your print job">
      <div className="up-card">
        <div className="up-art" aria-hidden="true">
          {stage === "done" ? (
            <svg viewBox="0 0 120 120" className="up-tick"><circle cx="60" cy="60" r="52" /><path d="M36 62 L53 78 L86 44" /></svg>
          ) : stage === "error" ? (
            <svg viewBox="0 0 120 120" className="up-warn"><circle cx="60" cy="60" r="52" /><path d="M60 34 V68 M60 84 V86" /></svg>
          ) : (
            <svg viewBox="0 0 160 120" className="up-printer">
              <rect className="up-p-sheet up-s1" x="58" y="6" width="44" height="56" rx="3" />
              <rect className="up-p-sheet up-s2" x="58" y="6" width="44" height="56" rx="3" />
              <rect className="up-p-body" x="18" y="56" width="124" height="44" rx="10" />
              <rect className="up-p-slot" x="44" y="62" width="72" height="8" rx="4" />
              <circle className="up-p-led" cx="124" cy="82" r="5" />
              <rect className="up-p-tray" x="34" y="100" width="92" height="10" rx="4" />
            </svg>
          )}
        </div>

        <h2>{title}<small lang="ta">{titleTa}</small></h2>
        {state.part && stage !== "done" && <p className="up-part">{state.part}</p>}

        {stage === "done" ? (
          <p className={`up-token ${state.count > 1 ? "is-many" : ""}`}>{state.count > 1 ? `Your tokens (${state.count} files)` : "Your token"} · உங்கள் டோக்கன்<b>{token ? `#${token}` : "✓"}</b></p>
        ) : (
          <ol className="up-steps" aria-live="polite">
            {STEPS.map((s, i) => {
              const st = stage === "error" && s.id === failedAt ? "fail" : i < ix ? "ok" : i === ix ? "run" : "wait";
              return (
                <li key={s.id} className={`is-${st}`}>
                  <span className="up-dot" aria-hidden="true">{st === "ok" ? "✓" : st === "fail" ? "!" : ""}</span>
                  <span>{s.en}<small lang="ta">{s.ta}</small></span>
                  {s.id === "upload" && (st === "run" || st === "ok") && total > 0 && (
                    <em>{st === "ok" ? size(total) : `${pct}%`}</em>
                  )}
                </li>
              );
            })}
          </ol>
        )}

        {stage === "upload" && total > 0 && (
          <div className="up-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label="Upload progress">
            <span style={{ width: `${pct}%` }} />
            <small>{size(loaded)} of {size(total)}</small>
          </div>
        )}
        {slow && stage === "upload" && (
          <p className="up-note" role="status">Slow connection, still uploading. Please keep this page open. <span lang="ta">இணையம் மெதுவாக உள்ளது, காத்திருக்கவும்.</span></p>
        )}
        {stage !== "done" && stage !== "error" && <p className="up-keep">Please don't close this page · இந்தப் பக்கத்தை மூட வேண்டாம்</p>}

        {stage === "error" && (
          <>
            <p className="up-msg" role="alert">{error}</p>
            <p className="up-keep">Your files and choices are kept. · உங்கள் கோப்புகள் பாதுகாப்பாக உள்ளன.</p>
            <div className="up-actions">
              <button type="button" className="btn btn-outline" onClick={onClose}>Back</button>
              <button type="button" className="btn btn-marigold" onClick={onRetry}>↻ Try again</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
