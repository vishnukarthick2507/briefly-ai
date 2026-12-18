/**
 * Runtime mode.
 *
 * Production mode is active when Supabase public configuration exists. In that
 * mode all data goes through authenticated Route Handlers backed by Supabase
 * and RLS. Demo mode is a local, browser-only fallback used when no Supabase
 * project is configured; it is clearly labelled in the UI and is not suitable
 * for production.
 */
export const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

export const isDemoMode = supabaseUrl.length === 0 || supabaseAnonKey.length === 0;

export function isSupabaseConfigured(): boolean {
  return !isDemoMode;
}
