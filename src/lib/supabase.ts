// Frontend Supabase Client (Uses ONLY public publishable/anon key)
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const FALLBACK_URL = 'https://iepfyaqebowpzgxnfxow.supabase.co';
const FALLBACK_KEY = 'sb_publishable_M3L08vSDdZUSEns_eGjrLA_CR6rKWIj';

function cleanEnv(val: unknown): string {
  if (typeof val !== 'string') return '';
  return val.trim().replace(/^["']|["']$/g, '');
}

const rawUrl = cleanEnv(import.meta.env.VITE_SUPABASE_URL);
const rawKey = cleanEnv(import.meta.env.VITE_SUPABASE_ANON_KEY);

const supabaseUrl = /^https?:\/\//i.test(rawUrl) ? rawUrl : FALLBACK_URL;
const supabaseAnonKey = rawKey.length > 10 ? rawKey : FALLBACK_KEY;

let client: SupabaseClient | null = null;
try {
  client = createClient(supabaseUrl, supabaseAnonKey);
} catch {
  try {
    client = createClient(FALLBACK_URL, FALLBACK_KEY);
  } catch (err) {
    console.warn('TREND BOX: Supabase init failed:', err);
  }
}

export const supabase = client;
