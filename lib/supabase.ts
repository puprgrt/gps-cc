import { createClient } from '@supabase/supabase-js';

const PLACEHOLDER_SUPABASE_URL = 'https://placeholder.supabase.co';

function resolveSafeSupabaseUrl(rawUrl?: string): string {
  const cleaned = (rawUrl || '').trim().replace(/^["']|["']$/g, '');
  if (!cleaned) return PLACEHOLDER_SUPABASE_URL;
  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.origin;
    }
  } catch {
    // Fall back to placeholder URL when env value is malformed
  }
  return PLACEHOLDER_SUPABASE_URL;
}

const supabaseUrl = resolveSafeSupabaseUrl(process.env.NEXT_PUBLIC_SUPABASE_URL);
const supabaseAnonKey = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '').trim() || 'placeholder_key';

export const isSupabaseConfigured = Boolean(
  supabaseUrl !== PLACEHOLDER_SUPABASE_URL &&
  supabaseAnonKey !== 'placeholder_key'
);

export const supabase = createClient(supabaseUrl, supabaseAnonKey);
