import { describe, expect, it } from 'vitest';
import { classifySupabaseError, redactSecrets } from '../api/_lib/supabase.js';

describe('classifySupabaseError', () => {
  it('detects an invalid Supabase API key', () => {
    const info = classifySupabaseError({
      status: 401,
      message: 'Invalid API key',
    });
    expect(info.kind).toBe('SUPABASE_AUTH_FAILED');
  });

  it('detects a missing table', () => {
    expect(
      classifySupabaseError({ code: '42P01', message: 'relation does not exist' }).kind
    ).toBe('DATABASE_TABLE_NOT_FOUND');
    expect(
      classifySupabaseError({
        code: 'PGRST205',
        message: "Could not find the table 'public.admin_users' in the schema cache",
      }).kind
    ).toBe('DATABASE_TABLE_NOT_FOUND');
  });

  it('detects permission problems', () => {
    expect(
      classifySupabaseError({ code: '42501', message: 'permission denied for table admin_users' })
        .kind
    ).toBe('DATABASE_PERMISSION_DENIED');
    expect(classifySupabaseError({ status: 403, message: 'Forbidden' }).kind).toBe(
      'DATABASE_PERMISSION_DENIED'
    );
  });

  it('detects a missing RPC migration', () => {
    expect(
      classifySupabaseError({
        code: 'PGRST202',
        message: 'Could not find the function public.bootstrap_first_admin in the schema cache',
      }).kind
    ).toBe('DATABASE_MIGRATION_REQUIRED');
  });

  it('detects network failures', () => {
    expect(classifySupabaseError({ message: 'TypeError: fetch failed' }).kind).toBe(
      'SUPABASE_UNAVAILABLE'
    );
    expect(classifySupabaseError(new Error('connect ENOTFOUND db.example.com')).kind).toBe(
      'SUPABASE_UNAVAILABLE'
    );
  });

  it('falls back to DATABASE_ERROR', () => {
    expect(classifySupabaseError({ code: 'XX000', message: 'something else' }).kind).toBe(
      'DATABASE_ERROR'
    );
    expect(classifySupabaseError(null).kind).toBe('DATABASE_ERROR');
  });
});

describe('redactSecrets', () => {
  it('redacts Supabase key formats', () => {
    expect(redactSecrets('apikey sb_secret_abcdef123456 leaked')).toBe(
      'apikey [REDACTED] leaked'
    );
    expect(redactSecrets('sb_publishable_abcdef123456')).toBe('[REDACTED]');
  });

  it('redacts JWT-like tokens', () => {
    expect(redactSecrets('Bearer eyJhbGciOiJIUzI1NiJ9.eyJyb2xlIjoic2VydmljZV9yb2xlIn0.signature')).toBe(
      'Bearer [REDACTED]'
    );
  });

  it('keeps ordinary error messages readable', () => {
    expect(redactSecrets('permission denied for table admin_users')).toBe(
      'permission denied for table admin_users'
    );
  });
});
