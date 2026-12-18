import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://kaawipmrapywbgcohfdy.supabase.co";
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImthYXdpcG1yYXB5d2JnY29oZmR5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTA0ODQ4MTksImV4cCI6MjEwNjA2MDgxOX0.v1ucXpR9_g2xNlIkogn6ziJ_02vWXrVJ0HLhx-Qf-No";

export const isSupabaseConfigured = (): boolean => {
  return (
    !!supabaseUrl &&
    !supabaseUrl.includes("your-project") &&
    !!supabaseAnonKey &&
    !supabaseAnonKey.includes("your-anon-key")
  );
};

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    storageKey: "anvix_supabase_auth",
  },
});
