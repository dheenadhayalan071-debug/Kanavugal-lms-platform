import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL?.trim() ?? '';
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() ?? '';
const noBackendVariablesProvided = !url && !anonKey;

let client: SupabaseClient | null = null;
if (url && anonKey) {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' && parsed.hostname !== 'localhost') {
      throw new Error('Supabase URL must use HTTPS.');
    }
    client = createClient(parsed.origin, anonKey, {
      auth: {
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: true,
        flowType: 'pkce',
      },
    });
  } catch (error) {
    console.error('Supabase configuration is invalid.', error);
  }
}

export const isLiveBackendConfigured = Boolean(client);
export const isDemoMode = import.meta.env.DEV && noBackendVariablesProvided;
export const supabase = client;
