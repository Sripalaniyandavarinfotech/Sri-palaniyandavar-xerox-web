import { useState } from "react";
import { BRANCH_LABEL } from "../lib/supabase";

// Notices staff post in /admin ("Closed on Pongal", "Aadhaar server down
// today", "Last date for scholarship forms…"). Shown above the top strip
// between their start and end dates. A visitor can hide one for this visit.
const LEVEL_ICON = { info: "ℹ", warning: "⚠", urgent: "❗" };
const HIDDEN_KEY = "notices-hidden";

const readHidden = () => {
  try { return new Set(JSON.parse(sessionStorage.getItem(HIDDEN_KEY) || "[]")); } catch { return new Set(); }
};

export default function NoticeBanner({ notices }) {
  const [hidden, setHidden] = useState(readHidden);
  const shown = notices.filter((n) => !hidden.has(n.id));
  if (!shown.length) return null;

  const hide = (id) => {
    const next = new Set(hidden).add(id);
    setHidden(next);
    try { sessionStorage.setItem(HIDDEN_KEY, JSON.stringify([...next])); } catch { /* storage blocked */ }
  };

  return (
    <div className="notices" role="region" aria-label="Shop notices">
      {shown.map((n) => (
        <div key={n.id} className={`notice notice-${n.level}`}>
          <div className="notice-inner">
            <span className="notice-icon" aria-hidden="true">{LEVEL_ICON[n.level] ?? LEVEL_ICON.info}</span>
            <p className="notice-text">
              {n.text_ta && <span lang="ta">{n.text_ta}</span>}
              {n.text_en && <span className="notice-en">{n.text_en}</span>}
              {n.branch !== "all" && <span className="notice-branch">{BRANCH_LABEL[n.branch]}</span>}
            </p>
            <button type="button" className="notice-close" onClick={() => hide(n.id)} aria-label="Hide this notice">×</button>
          </div>
        </div>
      ))}
    </div>
  );
}
