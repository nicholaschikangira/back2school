import { createClient } from "@supabase/supabase-js";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
/** null when the keys are missing: the app then runs in single-browser mode. */
export const supabase = url && key ? createClient(url, key) : null;
