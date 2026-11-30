import { createClient } from "@supabase/supabase-js";

// Connection to the shop's Supabase database (notices, holidays, staff login).
// The two values come from environment variables, set in .env.local on this
// computer and in Vercel → Project → Settings → Environment Variables:
//   VITE_SUPABASE_URL        https://<project>.supabase.co
//   VITE_SUPABASE_ANON_KEY   the "anon public" key (safe to publish; the
//                            database rules in supabase/schema.sql protect writes)
// Until they are set, `supabase` is null and the website simply runs without
// notices or holidays.
const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const supabase = url && key ? createClient(url, key) : null;
// For uploads that report progress (see src/print/api.js).
export const SUPABASE_URL = url;
export const SUPABASE_KEY = key;

export const BRANCH_LABEL = { all: "Both branches", main: "Palani (main)", thoppampatti: "Thoppampatti" };
