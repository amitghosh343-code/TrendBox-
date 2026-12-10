// Frontend Supabase Client (Uses ONLY public anon key)
// Install: npm install @supabase/supabase-js
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string;

if (!supabaseUrl || !supabaseAnonKey) {
  console.warn('TREND BOX: Supabase env vars missing. Running in demo mode.');
}

export const supabase = createClient(supabaseUrl || '', supabaseAnonKey || '');
