import { createClient } from "@supabase/supabase-js";
import { config } from "@/lib/config";

const supabaseUrl = config.supabaseUrl || "https://placeholder.supabase.co";
const supabaseServerKey =
  config.supabaseServiceKey ||
  config.supabaseAnonKey ||
  "placeholder-service-role-key";

export const supabaseAdmin = createClient(supabaseUrl, supabaseServerKey, {
  auth: { persistSession: false, autoRefreshToken: false }
});
