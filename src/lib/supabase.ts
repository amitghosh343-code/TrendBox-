// Frontend Supabase Client (Uses ONLY public publishable/anon key)
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl =
  (import.meta.env.VITE_SUPABASE_URL as string) ||
  'https://iepfyaqebowpzgxnfxow.supabase.co';
const supabaseAnonKey =
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string) ||
  'sb_publishable_M3L08vSDdZUSEns_eGjrLA_CR6rKWIj';

let client: SupabaseClient | null = null;
try {
  if (supabaseUrl && supabaseAnonKey) {
    client = createClient(supabaseUrl, supabaseAnonKey);
  }
} catch (err) {
  console.warn('TREND BOX: Supabase init skipped:', err);
}

export const supabase = client;
