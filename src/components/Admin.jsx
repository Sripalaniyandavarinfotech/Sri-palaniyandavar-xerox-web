import { hidePageLoader } from "../pageLoader";
import { useCallback, useEffect, useState } from "react";
import { BRANCH_LABEL, supabase } from "../lib/supabase";
import { todayInIndia } from "../data/live";
import NoticeBanner from "./NoticeBanner";
import { PriceList, PrintQueue, QrSticker, PaymentSettings } from "./PrintAdmin";

// Staff page at /admin: sign in, then manage the notice strip and holidays.
// Every change is checked by the database rules (supabase/schema.sql), so a
// signed-in account that isn't on the staff list can't change anything.

const LEVELS = [
  { id: "info", label: "Info (teal)" },
  { id: "warning", label: "Warning (marigold)" },
  { id: "urgent", label: "Urgent (red)" },
];
const BRANCHES = Object.entries(BRANCH_LABEL);

const plusDays = (iso, n) => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const niceDate = (iso) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

function useNoIndex() {
  useEffect(() => {
    document.title = "Admin – Sri Palaniyandavar Xerox";
    const m = document.createElement("meta");
    m.name = "robots";
    m.content = "noindex, nofollow";
    document.head.append(m);
    return () => m.remove();
  }, []);
}

// ---------- Sign in ----------
function SignIn() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const onSubmit = async (e) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    const { error: err } = await supabase.auth.signInWithPassword({ email: f.get("email"), password: f.get("password") });
    setBusy(false);
    if (err) setError(err.message === "Invalid login credentials" ? "That email and password don't match a staff account. Check them and try again." : `Couldn't sign in: ${err.message}`);
  };
  return (
    <form className="admin-card admin-signin" onSubmit={onSubmit}>
      <h1>Staff sign in</h1>
      <p className="muted">For shop staff only. Customers don't need an account.</p>
      <label><span>Email</span><input name="email" type="email" autoComplete="username" required /></label>
      <label><span>Password</span><input name="password" type="password" autoComplete="current-password" required /></label>
      {error && <p className="admin-error" role="alert">{error}</p>}
      <button className="btn btn-primary" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
    </form>
  );
}

// ---------- Notices ----------
const emptyNotice = () => {
  const t = todayInIndia();
  return { id: null, text_ta: "", text_en: "", level: "info", branch: "all", starts_on: t, ends_on: t };
};

function Notices() {
  const [list, setList] = useState([]);
  const [draft, setDraft] = useState(emptyNotice);
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const today = todayInIndia();

  const load = useCallback(async () => {
    const { data, error } = await supabase.from("notices").select("*").order("starts_on", { ascending: false }).limit(100);
    if (error) setMsg({ type: "error", text: `Couldn't load notices: ${error.message}` });
    else setList(data);
  }, []);
  useEffect(() => { load(); }, [load]);

  const set = (k) => (e) => setDraft((d) => ({ ...d, [k]: e.target.value }));

  const save = async (e) => {
    e.preventDefault();
    if (!draft.text_ta.trim() && !draft.text_en.trim()) { setMsg({ type: "error", text: "Write the notice in Tamil, English or both." }); return; }
    if (draft.ends_on < draft.starts_on) { setMsg({ type: "error", text: "The end date is before the start date. Pick a later end date." }); return; }
    setBusy(true);
    const row = { text_ta: draft.text_ta.trim(), text_en: draft.text_en.trim(), level: draft.level, branch: draft.branch, starts_on: draft.starts_on, ends_on: draft.ends_on };
    const { error } = draft.id
      ? await supabase.from("notices").update(row).eq("id", draft.id)
      : await supabase.from("notices").insert(row);
    setBusy(false);
    if (error) { setMsg({ type: "error", text: `Couldn't save the notice: ${error.message}` }); return; }
    setMsg({ type: "ok", text: draft.id ? "Notice updated." : "Notice posted." });
    setDraft(emptyNotice());
    load();
  };

  const remove = async (n) => {
    const label = n.text_en || n.text_ta;
    if (!window.confirm(`Delete the notice "${label}"? It will disappear from the website.`)) return;
    const { error } = await supabase.from("notices").delete().eq("id", n.id);
    if (error) { setMsg({ type: "error", text: `Couldn't delete: ${error.message}` }); return; }
    setMsg({ type: "ok", text: "Notice deleted." });
    if (draft.id === n.id) setDraft(emptyNotice());
    load();
  };

  const groups = [
    ["Showing now", list.filter((n) => n.starts_on <= today && n.ends_on >= today)],
    ["Upcoming", list.filter((n) => n.starts_on > today)],
    ["Ended", list.filter((n) => n.ends_on < today).slice(0, 10)],
  ];

  return (
    <div className="admin-grid">
      <form className="admin-card" onSubmit={save}>
        <h2>{draft.id ? "Edit notice" : "New notice"}</h2>
        <label><span>Tamil text</span><textarea rows={2} lang="ta" value={draft.text_ta} onChange={set("text_ta")} placeholder="உதா: பொங்கல் அன்று கடை விடுமுறை" /></label>
        <label><span>English text</span><textarea rows={2} value={draft.text_en} onChange={set("text_en")} placeholder="e.g. Closed on Pongal, 15 Jan" /></label>
        <div className="admin-row">
          <label><span>Type</span><select value={draft.level} onChange={set("level")}>{LEVELS.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}</select></label>
          <label><span>Branch</span><select value={draft.branch} onChange={set("branch")}>{BRANCHES.map(([id, l]) => <option key={id} value={id}>{l}</option>)}</select></label>
        </div>
        <div className="admin-row">
          <label><span>Show from</span><input type="date" required value={draft.starts_on} onChange={set("starts_on")} /></label>
          <label><span>Show until (last day)</span><input type="date" required min={draft.starts_on} value={draft.ends_on} onChange={set("ends_on")} /></label>
        </div>
        <div className="admin-quick">
          Quick end date:
          {[["Today", 0], ["Tomorrow", 1], ["1 week", 6], ["1 month", 29]].map(([l, n]) => (
            <button key={l} type="button" onClick={() => setDraft((d) => ({ ...d, ends_on: plusDays(d.starts_on, n) }))}>{l}</button>
          ))}
        </div>
        {(draft.text_ta || draft.text_en) && (
          <div className="admin-preview">
            <span className="muted">Preview</span>
            <NoticeBanner notices={[{ ...draft, id: "preview" }]} />
          </div>
        )}
        {msg && <p key={msg.text} className={msg.type === "error" ? "admin-error" : "admin-ok"} role="status">{msg.text}</p>}
        <div className="admin-actions">
          <button className="btn btn-primary" disabled={busy}>{busy ? "Saving…" : draft.id ? "Save changes" : "Post notice"}</button>
          {draft.id && <button type="button" className="btn btn-outline" onClick={() => setDraft(emptyNotice())}>Cancel editing</button>}
        </div>
      </form>

      <div className="admin-lists">
        {groups.map(([title, items]) => (
          <section key={title} className="admin-card">
            <h2>{title} <span className="admin-count">{items.length}</span></h2>
            {items.length === 0 ? (
              <p className="muted">{title === "Showing now" ? "No notice on the website right now. Write one on the left." : "None."}</p>
            ) : (
              <ul className="admin-items">
                {items.map((n) => (
                  <li key={n.id} className={`admin-item lvl-${n.level}`}>
                    <div>
                      {n.text_ta && <p lang="ta" className="admin-item-ta">{n.text_ta}</p>}
                      {n.text_en && <p>{n.text_en}</p>}
                      <p className="admin-meta">{niceDate(n.starts_on)} → {niceDate(n.ends_on)} · {BRANCH_LABEL[n.branch]} · {n.level}</p>
                    </div>
                    <div className="admin-item-actions">
                      <button type="button" className="btn btn-outline btn-sm" onClick={() => { setDraft({ ...n }); setMsg(null); window.scrollTo({ top: 0, behavior: "smooth" }); }}>Edit</button>
                      <button type="button" className="btn btn-outline btn-sm admin-danger" onClick={() => remove(n)}>Delete</button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}

// ---------- Holidays ----------
const emptyHoliday = () => ({ day: plusDays(todayInIndia(), 1), branch: "all", reason_ta: "", reason_en: "" });

function Holidays() {
  const [list, setList] = useState([]);
  const [draft, setDraft] = useState(emptyHoliday);
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const today = todayInIndia();

  const load = useCallback(async () => {
    const { data, error } = await supabase.from("holidays").select("*").gte("day", plusDays(today, -60)).order("day");
    if (error) setMsg({ type: "error", text: `Couldn't load holidays: ${error.message}` });
    else setList(data);
  }, [today]);
  useEffect(() => { load(); }, [load]);

  const set = (k) => (e) => setDraft((d) => ({ ...d, [k]: e.target.value }));

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    const { error } = await supabase.from("holidays").insert({ ...draft, reason_ta: draft.reason_ta.trim(), reason_en: draft.reason_en.trim() });
    setBusy(false);
    if (error) {
      setMsg({ type: "error", text: error.code === "23505" ? "That day is already marked as a holiday for this branch." : `Couldn't save: ${error.message}` });
      return;
    }
    setMsg({ type: "ok", text: `${niceDate(draft.day)} marked as a holiday. The website will show "Closed today" on that day.` });
    setDraft(emptyHoliday());
    load();
  };

  const remove = async (h) => {
    if (!window.confirm(`Remove the holiday on ${niceDate(h.day)}? The shop will show as open that day.`)) return;
    const { error } = await supabase.from("holidays").delete().eq("id", h.id);
    if (error) { setMsg({ type: "error", text: `Couldn't remove: ${error.message}` }); return; }
    setMsg({ type: "ok", text: "Holiday removed." });
    load();
  };

  const upcoming = list.filter((h) => h.day >= today);
  const past = list.filter((h) => h.day < today).reverse();

  return (
    <div className="admin-grid">
      <form className="admin-card" onSubmit={save}>
        <h2>Add a holiday</h2>
        <p className="muted">On this day the website shows the shop as closed and skips it when saying when you open next.</p>
        <div className="admin-row">
          <label><span>Date</span><input type="date" required min={today} value={draft.day} onChange={set("day")} /></label>
          <label><span>Branch</span><select value={draft.branch} onChange={set("branch")}>{BRANCHES.map(([id, l]) => <option key={id} value={id}>{l}</option>)}</select></label>
        </div>
        <label><span>Reason in Tamil <small>(optional)</small></span><input lang="ta" value={draft.reason_ta} onChange={set("reason_ta")} placeholder="உதா: பொங்கல்" /></label>
        <label><span>Reason in English <small>(optional)</small></span><input value={draft.reason_en} onChange={set("reason_en")} placeholder="e.g. Pongal" /></label>
        {msg && <p key={msg.text} className={msg.type === "error" ? "admin-error" : "admin-ok"} role="status">{msg.text}</p>}
        <div className="admin-actions"><button className="btn btn-primary" disabled={busy}>{busy ? "Saving…" : "Add holiday"}</button></div>
      </form>

      <div className="admin-lists">
        {[["Upcoming holidays", upcoming], ["Past (last 60 days)", past]].map(([title, items]) => (
          <section key={title} className="admin-card">
            <h2>{title} <span className="admin-count">{items.length}</span></h2>
            {items.length === 0 ? (
              <p className="muted">{title.startsWith("Upcoming") ? "No holidays planned. Add one on the left." : "None."}</p>
            ) : (
              <ul className="admin-items">
                {items.map((h) => (
                  <li key={h.id} className="admin-item">
                    <div>
                      <p><strong>{niceDate(h.day)}</strong>{h.day === today && <span className="admin-today"> Today</span>}</p>
                      <p className="admin-meta">{[h.reason_ta, h.reason_en].filter(Boolean).join(" · ") || "No reason given"} · {BRANCH_LABEL[h.branch]}</p>
                    </div>
                    <div className="admin-item-actions">
                      <button type="button" className="btn btn-outline btn-sm admin-danger" onClick={() => remove(h)}>Remove</button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}

// ---------- Page ----------
export default function Admin() {
  useNoIndex();
  useEffect(() => { hidePageLoader(); }, []);
  const [session, setSession] = useState(undefined); // undefined = checking
  const [isStaff, setIsStaff] = useState(null);
  const [tab, setTab] = useState("print");

  useEffect(() => {
    if (!supabase) return undefined;
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!session) { setIsStaff(null); return; }
    supabase.rpc("is_admin").then(({ data, error }) => setIsStaff(!error && data === true));
  }, [session]);

  let body;
  if (!supabase) {
    body = (
      <div className="admin-card">
        <h1>Admin isn't connected yet</h1>
        <p>The database settings are missing. Add <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code> (see <code>src/lib/supabase.js</code>), then reload.</p>
      </div>
    );
  } else if (session === undefined) {
    body = <p className="muted">Checking your sign-in…</p>;
  } else if (!session) {
    body = <SignIn />;
  } else if (isStaff === null) {
    body = <p className="muted">Checking your access…</p>;
  } else if (!isStaff) {
    body = (
      <div className="admin-card">
        <h1>No staff access</h1>
        <p>You're signed in as <strong>{session.user.email}</strong>, but this account isn't on the staff list. Ask the owner to add it.</p>
        <button className="btn btn-outline" onClick={() => supabase.auth.signOut()}>Sign out</button>
      </div>
    );
  } else {
    body = (
      <>
        <div className="admin-tabs" role="tablist">
          {[["print", "Print queue"], ["notices", "Notices"], ["holidays", "Holidays"], ["prices", "Prices"], ["qr", "QR sticker"]].map(([id, l]) => (
            <button key={id} role="tab" aria-selected={tab === id} className={tab === id ? "is-active" : ""} onClick={() => setTab(id)}>{l}</button>
          ))}
        </div>
        <div key={tab} className="admin-panel">
          {tab === "print" && <PrintQueue />}
          {tab === "notices" && <Notices />}
          {tab === "holidays" && <Holidays />}
          {tab === "prices" && <><PriceList /><PaymentSettings /></>}
          {tab === "qr" && <QrSticker />}
        </div>
      </>
    );
  }

  return (
    <div className="admin">
      <header className="admin-head">
        <a href="/" className="admin-brand">
          <img src="/logo-128.webp" alt="" width="40" height="40" />
          <span><strong>Sri Palaniyandavar Xerox</strong><small>Admin</small></span>
        </a>
        {session && (
          <div className="admin-user">
            <span className="muted">{session.user.email}</span>
            <button className="btn btn-outline btn-sm" onClick={() => supabase.auth.signOut()}>Sign out</button>
          </div>
        )}
      </header>
      <main className="admin-main">{body}</main>
    </div>
  );
}
