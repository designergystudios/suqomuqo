import { createClient, SupabaseClient } from '@supabase/supabase-js';

function cleanEnvValue(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().replace(/^["']|["']$/g, '').trim();
}

function normalizeSupabaseUrl(raw: string): string {
  return cleanEnvValue(raw)
    .replace(/\/rest\/v1\/?$/i, '')
    .replace(/\/+$/, '');
}

const supabaseUrl = normalizeSupabaseUrl(import.meta.env.VITE_SUPABASE_URL || '');
const supabaseAnonKey = cleanEnvValue(import.meta.env.VITE_SUPABASE_ANON_KEY || '');

export const supabaseHost = (() => {
  try {
    return supabaseUrl ? new URL(supabaseUrl).host : '';
  } catch {
    return '';
  }
})();

export const supabaseKeyFormat: 'publishable' | 'jwt' | 'secret_warning' | 'custom' | 'missing' = (() => {
  if (!supabaseAnonKey) return 'missing';
  if (supabaseAnonKey.startsWith('sb_secret_')) return 'secret_warning';
  if (supabaseAnonKey.startsWith('sb_publishable_')) return 'publishable';
  if (supabaseAnonKey.split('.').length === 3) return 'jwt';
  return 'custom';
})();

export const isSupabaseConfigured =
  supabaseHost.length > 0 &&
  supabaseAnonKey.length > 0 &&
  /^https?:\/\//i.test(supabaseUrl);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      realtime: {
        params: {
          eventsPerSecond: 5,
        },
      },
    })
  : null;
