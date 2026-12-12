import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { VercelRequest, VercelResponse } from '@vercel/node';

const state = vi.hoisted(() => ({
  account: null as
    | {
        user: { id: string; email: string };
        access: { active: boolean; activatedAt: string | null; expiresAt: string | null };
      }
    | null,
  legacy: null as
    | { deviceLabel: string; expiresAt: string; activationKeyId: string }
    | null,
  accountError: null as unknown,
  legacyError: null as unknown,
}));

vi.mock('../api/_lib/user-auth.js', () => ({
  requireAccountSession: async () => {
    if (state.accountError) throw state.accountError;
    return state.account;
  },
}));

vi.mock('../api/_lib/auth.js', () => ({
  requireUserSession: async () => {
    if (state.legacyError) throw state.legacyError;
    return state.legacy;
  },
}));

vi.mock('../api/_lib/supabase.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api/_lib/supabase.js')>();
  return { ...actual, logServerError: () => undefined };
});

import { requirePlatformAccess } from '../api/_lib/access.js';

function makeRequest(): VercelRequest {
  return { method: 'GET', headers: {} } as unknown as VercelRequest;
}

function makeResponse(): VercelResponse {
  return {} as VercelResponse;
}

describe('requirePlatformAccess', () => {
  beforeEach(() => {
    state.account = null;
    state.legacy = null;
    state.accountError = null;
    state.legacyError = null;
  });

  it('grants access to an account with an active key', async () => {
    state.account = {
      user: { id: 'user-1', email: 'student@example.com' },
      access: { active: true, activatedAt: '2026-01-01T00:00:00.000Z', expiresAt: null },
    };

    const result = await requirePlatformAccess(makeRequest(), makeResponse());

    expect(result).toEqual({ ok: true, source: 'account', userId: 'user-1' });
  });

  it('falls back to the legacy device session', async () => {
    state.account = {
      user: { id: 'user-1', email: 'student@example.com' },
      access: { active: false, activatedAt: null, expiresAt: null },
    };
    state.legacy = {
      deviceLabel: 'Ноутбук',
      expiresAt: '2099-01-01T00:00:00.000Z',
      activationKeyId: 'legacy-key-1',
    };

    const result = await requirePlatformAccess(makeRequest(), makeResponse());

    expect(result).toEqual({ ok: true, source: 'legacy', userId: null });
  });

  it('returns ACCESS_NOT_FOUND for an account without an active key', async () => {
    state.account = {
      user: { id: 'user-1', email: 'student@example.com' },
      access: { active: false, activatedAt: null, expiresAt: null },
    };

    const result = await requirePlatformAccess(makeRequest(), makeResponse());

    expect(result).toMatchObject({
      ok: false,
      status: 403,
      error: 'ACCESS_NOT_FOUND',
    });
  });

  it('returns UNAUTHORIZED when neither session exists', async () => {
    const result = await requirePlatformAccess(makeRequest(), makeResponse());

    expect(result).toMatchObject({ ok: false, status: 401, error: 'UNAUTHORIZED' });
  });

  it('returns DATABASE_ERROR when access lookup fails', async () => {
    state.accountError = new Error('database is down with secret details');

    const result = await requirePlatformAccess(makeRequest(), makeResponse());

    expect(result).toMatchObject({ ok: false, status: 503, error: 'DATABASE_ERROR' });
    expect(JSON.stringify(result)).not.toContain('secret details');
  });
});
