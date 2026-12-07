/**
 * ShrimpMarket — Supabase Client Configuration
 * Loads from @supabase/supabase-js v2 UMD script in index.html (`window.supabase.createClient`)
 * with safe fallback (`null`) in offline / JSC unit test environments.
 */

export const SUPABASE_URL = 'https://zoeymhbevebkeuphifqm.supabase.co';
export const SUPABASE_ANON_KEY = 'sb_publishable_2HjXhF7rsOvDdQonCSYt0w_j-qB8i3b';

let cachedClient = null;

export function getSupabaseClient() {
  if (cachedClient) return cachedClient;
  try {
    const lib = typeof globalThis !== 'undefined' ? globalThis.supabase : null;
    if (lib && typeof lib.createClient === 'function') {
      cachedClient = lib.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
      return cachedClient;
    }
  } catch {
    return null;
  }
  return null;
}

export function isSupabaseConfigured() {
  return Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
}
