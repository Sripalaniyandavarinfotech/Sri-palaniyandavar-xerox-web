import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";

// Notices and holidays that staff manage in /admin, read by the public site.
// One fetch per page view, shared by every component that asks; if the
// database isn't set up or can't be reached, the site carries on without them.

// Today's date in India, "YYYY-MM-DD".
export const todayInIndia = (date = new Date()) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(date);

let pending = null;
function loadLive() {
  if (!supabase) return Promise.resolve({ notices: [], holidays: [] });
  if (pending) return pending;
  const today = todayInIndia();
  pending = Promise.all([
    supabase.from("notices").select("id,text_ta,text_en,level,branch,starts_on,ends_on")
      .lte("starts_on", today).gte("ends_on", today).order("starts_on", { ascending: false }),
    supabase.from("holidays").select("day,branch,reason_ta,reason_en")
      .gte("day", today).order("day").limit(30),
  ])
    .then(([n, h]) => ({ notices: n.data ?? [], holidays: h.data ?? [] }))
    .catch(() => ({ notices: [], holidays: [] }));
  return pending;
}

export function useLive() {
  const [live, setLive] = useState({ notices: [], holidays: [], ready: !supabase });
  useEffect(() => {
    let on = true;
    loadLive().then((data) => on && setLive({ ...data, ready: true }));
    return () => { on = false; };
  }, []);
  return live;
}

// Holidays for one branch ("main" or "thoppampatti"), as a Map of date → reason.
export function holidayMap(holidays, branch) {
  const map = new Map();
  for (const h of holidays) if (h.branch === "all" || h.branch === branch) map.set(h.day, h);
  return map;
}
