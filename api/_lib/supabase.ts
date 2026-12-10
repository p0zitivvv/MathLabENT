import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { getServerEnv } from './env.js';

let cachedClient: SupabaseClient | null = null;

export function getSupabaseAdmin(): SupabaseClient {
  if (cachedClient) return cachedClient;
  const { supabaseUrl, supabaseSecretKey } = getServerEnv();
  cachedClient = createClient(supabaseUrl, supabaseSecretKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
  return cachedClient;
}
