import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { getServerEnv } from './env.js';

let cachedClient: SupabaseClient | null = null;

export type SupabaseErrorKind =
  | 'SUPABASE_AUTH_FAILED'
  | 'DATABASE_TABLE_NOT_FOUND'
  | 'DATABASE_PERMISSION_DENIED'
  | 'DATABASE_MIGRATION_REQUIRED'
  | 'SUPABASE_UNAVAILABLE'
  | 'DATABASE_ERROR';

export interface SupabaseErrorInfo {
  kind: SupabaseErrorKind;
  code: string | null;
  status: number | null;
  message: string | null;
  details: string | null;
  hint: string | null;
}

interface SupabaseErrorLike {
  code?: unknown;
  message?: unknown;
  details?: unknown;
  hint?: unknown;
  status?: unknown;
}

const SECRET_ENV_NAMES = [
  'SUPABASE_SECRET_KEY',
  'SUPABASE_PUBLISHABLE_KEY',
  'SESSION_SECRET',
  'KEY_HASH_SECRET',
  'ADMIN_BOOTSTRAP_SECRET',
] as const;

function asString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value : null;
}

function asNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

export function redactSecrets(value: string | null): string | null {
  if (!value) return null;
  let out = value;
  for (const name of SECRET_ENV_NAMES) {
    const secret = process.env[name];
    if (secret && secret.trim().length >= 8) {
      out = out.split(secret.trim()).join('[REDACTED]');
    }
  }
  return out
    .replace(/sb_secret_[A-Za-z0-9_-]+/g, '[REDACTED]')
    .replace(/sb_publishable_[A-Za-z0-9_-]+/g, '[REDACTED]')
    .replace(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, '[REDACTED]');
}

export function classifySupabaseError(error: unknown): SupabaseErrorInfo {
  if (error && typeof error === 'object') {
    const e = error as SupabaseErrorLike & {
      code?: unknown;
      status?: unknown;
      message?: unknown;
      details?: unknown;
      hint?: unknown;
    };
    const code = asString(e.code);
    const status = asNumber(e.status);
    const message = asString(e.message);
    const lower = (message ?? '').toLowerCase();
    const base = { code, status, message, details: asString(e.details), hint: asString(e.hint) };

    if (
      status === 401 ||
      code === 'PGRST301' ||
      lower.includes('invalid api key') ||
      lower.includes('no api key found') ||
      lower.includes('invalid jwt')
    ) {
      return { kind: 'SUPABASE_AUTH_FAILED', ...base };
    }

    if (
      code === 'PGRST202' ||
      code === '42883' ||
      lower.includes('could not find the function') ||
      (lower.includes('function public.') && lower.includes('does not exist'))
    ) {
      return { kind: 'DATABASE_MIGRATION_REQUIRED', ...base };
    }

    if (
      code === '42P01' ||
      code === 'PGRST205' ||
      lower.includes('does not exist') ||
      lower.includes('could not find the table')
    ) {
      return { kind: 'DATABASE_TABLE_NOT_FOUND', ...base };
    }

    if (
      code === '42501' ||
      status === 403 ||
      lower.includes('permission denied') ||
      lower.includes('row-level security policy')
    ) {
      return { kind: 'DATABASE_PERMISSION_DENIED', ...base };
    }

    if (
      lower.includes('fetch failed') ||
      lower.includes('network') ||
      lower.includes('timeout') ||
      lower.includes('timed out') ||
      lower.includes('econnrefused') ||
      lower.includes('enotfound') ||
      lower.includes('eai_again') ||
      lower.includes('socket hang up') ||
      lower.includes('aborted')
    ) {
      return { kind: 'SUPABASE_UNAVAILABLE', ...base };
    }

    return { kind: 'DATABASE_ERROR', ...base };
  }

  if (error instanceof Error) {
    const lower = error.message.toLowerCase();
    if (lower.includes('fetch failed') || lower.includes('enotfound') || lower.includes('econnrefused')) {
      return {
        kind: 'SUPABASE_UNAVAILABLE',
        code: null,
        status: null,
        message: error.message,
        details: null,
        hint: null,
      };
    }
  }

  return {
    kind: 'DATABASE_ERROR',
    code: null,
    status: null,
    message: error instanceof Error ? error.message : null,
    details: null,
    hint: null,
  };
}

export function logServerError(
  stage: string,
  error: unknown,
  context: Record<string, unknown> = {}
): void {
  const info = classifySupabaseError(error);
  const payload = {
    level: 'error',
    scope: 'server',
    stage,
    kind: info.kind,
    code: info.code,
    status: info.status,
    message: redactSecrets(info.message),
    details: redactSecrets(info.details),
    hint: redactSecrets(info.hint),
    ...context,
  };
  console.error(`[mathlabent] ${JSON.stringify(payload)}`);
}

export function getSupabaseAdmin(): SupabaseClient {
  if (cachedClient) return cachedClient;
  const { supabaseUrl, supabaseSecretKey } = getServerEnv();

  if (supabaseSecretKey.length < 20 && !supabaseSecretKey.startsWith('eyJ')) {
    console.warn(
      `[mathlabent] SUPABASE_SECRET_KEY looks invalid (length ${supabaseSecretKey.length}); expected a service_role JWT or an sb_secret_ key.`
    );
  }

  cachedClient = createClient(supabaseUrl, supabaseSecretKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
  return cachedClient;
}
