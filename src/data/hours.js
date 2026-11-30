// Opening hours, used by the "Open now" strip at the top of every page and
// the receipt footer. Times are 24-hour "HH:MM" in Indian time; each day is a
// list of open periods, so a lunch break is two periods; [] means closed.
//
// Fill this in to switch the status on. Until then (null) the strip shows the
// address and phone only, and the footer leaves the hours line out.
//
// Example, open 9 am to 1:30 pm and 3 pm to 9 pm, closed on Sunday:
//   mon: [["09:00", "13:30"], ["15:00", "21:00"]], ... , sun: [],
// Both branches keep the same hours: Monday to Saturday, 10 am to 8 pm; closed on Sunday.
const SHOP_HOURS = {
  mon: [["10:00", "20:00"]],
  tue: [["10:00", "20:00"]],
  wed: [["10:00", "20:00"]],
  thu: [["10:00", "20:00"]],
  fri: [["10:00", "20:00"]],
  sat: [["10:00", "20:00"]],
  sun: [],
};

export const HOURS = {
  main: SHOP_HOURS,
  thoppampatti: SHOP_HOURS,
};

const DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const DAY_TA = { sun: "ஞாயிறு", mon: "திங்கள்", tue: "செவ்வாய்", wed: "புதன்", thu: "வியாழன்", fri: "வெள்ளி", sat: "சனி" };
const DAY_EN = { sun: "Sunday", mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday" };

const toMin = (hhmm) => { const [h, m] = hhmm.split(":").map(Number); return h * 60 + m; };

export const formatTime = (hhmm) => {
  const [h, m] = hhmm.split(":").map(Number);
  const suffix = h >= 12 ? "pm" : "am";
  const h12 = h % 12 || 12;
  return m ? `${h12}:${String(m).padStart(2, "0")} ${suffix}` : `${h12} ${suffix}`;
};

// Tamil way of saying the time: காலை 10 மணி, மாலை 8 மணி, இரவு 8:30 மணி.
export const formatTimeTa = (hhmm) => {
  const [h, m] = hhmm.split(":").map(Number);
  const part = h < 12 ? "காலை" : h < 16 ? "மதியம்" : h < 19 ? "மாலை" : "இரவு";
  const h12 = h % 12 || 12;
  return `${part} ${h12}${m ? `:${String(m).padStart(2, "0")}` : ""} மணி`;
};

// Day and minutes past midnight in India, whatever the visitor's own time zone.
function nowInIndia(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(date);
  const get = (t) => parts.find((p) => p.type === t).value;
  return { day: get("weekday").slice(0, 3).toLowerCase(), minutes: Number(get("hour")) * 60 + Number(get("minute")) };
}

// "YYYY-MM-DD" in India, `plusDays` days after `date`.
const isoDayInIndia = (date, plusDays = 0) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date(date.getTime() + plusDays * 864e5));

// { state: "open" | "closing" | "closed" | "holiday", ta, en } or null when hours aren't set.
// `holidays` is a Map of "YYYY-MM-DD" → { reason_ta, reason_en } (closed all day),
// filled from the admin page; those days are skipped when finding the next opening.
export function openStatus(hours, date = new Date(), holidays = new Map()) {
  if (!hours) return null;
  const { day, minutes } = nowInIndia(date);
  const holidayToday = holidays.get(isoDayInIndia(date));

  if (!holidayToday) {
    for (const [from, to] of hours[day] ?? []) {
      if (minutes >= toMin(from) && minutes < toMin(to)) {
        const left = toMin(to) - minutes;
        return left <= 60
          ? { state: "closing", ta: `விரைவில் மூடப்படும் · ${formatTimeTa(to)}`, en: `Closes soon · ${formatTime(to)}` }
          : { state: "open", ta: `திறந்துள்ளது · ${formatTimeTa(to)} வரை`, en: `Open now · until ${formatTime(to)}` };
      }
    }
  }

  // Closed: find the next opening, today or on a following day, skipping holidays.
  const today = DAYS.indexOf(day);
  let opens = null;
  for (let i = 0; i < 15 && !opens; i++) {
    if (holidays.has(isoDayInIndia(date, i))) continue;
    const d = DAYS[(today + i) % 7];
    const next = (hours[d] ?? []).find(([from]) => i > 0 || toMin(from) > minutes);
    if (next) {
      const when = i === 0 ? { ta: "இன்று", en: "today" } : i === 1 ? { ta: "நாளை", en: "tomorrow" } : { ta: DAY_TA[d], en: DAY_EN[d] };
      opens = { ta: `${when.ta} ${formatTimeTa(next[0])}`, en: `opens ${when.en} ${formatTime(next[0])}` };
    }
  }

  if (holidayToday) {
    const why = { ta: holidayToday.reason_ta || holidayToday.reason_en, en: holidayToday.reason_en || holidayToday.reason_ta };
    return {
      state: "holiday",
      ta: `இன்று விடுமுறை${why.ta ? ` (${why.ta})` : ""}${opens ? ` · ${opens.ta}` : ""}`,
      en: `Closed today${why.en ? ` for ${why.en}` : ""}${opens ? ` · ${opens.en}` : ""}`,
    };
  }
  return opens
    ? { state: "closed", ta: `மூடப்பட்டுள்ளது · ${opens.ta}`, en: `Closed · ${opens.en}` }
    : { state: "closed", ta: "மூடப்பட்டுள்ளது", en: "Closed" };
}

// Short lines for the footer, e.g. "Mon–Sat 9 am – 9 pm".
export function hoursLines(hours) {
  if (!hours) return [];
  const label = (p) => (p.length ? p.map(([a, b]) => `${formatTime(a)} – ${formatTime(b)}`).join(", ") : "Closed");
  const order = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
  const short = { mon: "Mon", tue: "Tue", wed: "Wed", thu: "Thu", fri: "Fri", sat: "Sat", sun: "Sun" };
  const lines = [];
  for (const d of order) {
    const text = label(hours[d] ?? []);
    const last = lines[lines.length - 1];
    if (last && last.text === text) last.to = d;
    else lines.push({ from: d, to: d, text });
  }
  return lines.map((l) => `${short[l.from]}${l.from !== l.to ? `–${short[l.to]}` : ""}  ${l.text}`);
}
