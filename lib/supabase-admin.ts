import { createClient } from "@supabase/supabase-js";
import { config } from "@/lib/config";

const supabaseUrl = config.supabaseUrl || "https://placeholder.supabase.co";
const supabaseServiceKey = config.supabaseServiceKey || "placeholder-service-role-key";

export const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey, {
  auth: { persistSession: false, autoRefreshToken: false }
});
