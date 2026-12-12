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
  accountThrows: false,
}));

vi.mock('../api/_lib/user-auth.js', () => ({
  requireAccountSession: async () => {
    if (state.accountThrows) throw new Error('database is down with secret details');
    return state.account;
  },
  ensureUserProfile: async () => true,
}));

vi.mock('../api/_lib/auth.js', () => ({
  requireUserSession: async () => state.legacy,
}));

vi.mock('../api/_lib/supabase.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api/_lib/supabase.js')>();
  return { ...actual, logServerError: () => undefined };
});

import handler from '../api/_lib/routes/user/auth/session.js';

function makeRequest(): VercelRequest {
  return { method: 'GET', headers: {} } as unknown as VercelRequest;
}

interface RecordedResponse extends VercelResponse {
  statusCode: number;
  payload: Record<string, unknown> | undefined;
}

function makeResponse(): RecordedResponse {
  const res = {
    statusCode: 0,
    payload: undefined as Record<string, unknown> | undefined,
    status(code: number) {
      res.statusCode = code;
      return res;
    },
    setHeader() {
      return res;
    },
    end(chunk?: string) {
      res.payload = chunk ? (JSON.parse(chunk) as Record<string, unknown>) : undefined;
      return res;
    },
  };
  return res as unknown as RecordedResponse;
}

describe('GET /api/user/auth/session', () => {
  beforeEach(() => {
    state.account = null;
    state.legacy = null;
    state.accountThrows = false;
  });

  it('returns the account with its active access state', async () => {
    state.account = {
      user: { id: 'user-1', email: 'student@example.com' },
      access: {
        active: true,
        activatedAt: '2026-01-01T00:00:00.000Z',
        expiresAt: null,
      },
    };

    const res = makeResponse();
    await handler(makeRequest(), res);

    expect(res.statusCode).toBe(200);
    expect(res.payload).toMatchObject({
      authenticated: true,
      source: 'account',
      user: { id: 'user-1', email: 'student@example.com' },
      access: { active: true },
    });
  });

  it('returns an authenticated account without access (purchase page state)', async () => {
    state.account = {
      user: { id: 'user-1', email: 'student@example.com' },
      access: { active: false, activatedAt: null, expiresAt: null },
    };

    const res = makeResponse();
    await handler(makeRequest(), res);

    expect(res.statusCode).toBe(200);
    expect(res.payload).toMatchObject({
      authenticated: true,
      source: 'account',
      access: { active: false },
    });
  });

  it('keeps working with the legacy device session', async () => {
    state.legacy = {
      deviceLabel: 'Ноутбук',
      expiresAt: '2099-01-01T00:00:00.000Z',
      activationKeyId: 'legacy-key-1',
    };

    const res = makeResponse();
    await handler(makeRequest(), res);

    expect(res.statusCode).toBe(200);
    expect(res.payload).toMatchObject({
      authenticated: true,
      source: 'legacy',
      access: { active: true },
      deviceLabel: 'Ноутбук',
    });
  });

  it('reports an unauthenticated visitor', async () => {
    const res = makeResponse();
    await handler(makeRequest(), res);

    expect(res.statusCode).toBe(200);
    expect(res.payload).toEqual({ authenticated: false });
  });

  it('does not leak database errors', async () => {
    state.accountThrows = true;

    const res = makeResponse();
    await handler(makeRequest(), res);

    expect(res.statusCode).toBe(500);
    expect(res.payload?.error).toBe('DATABASE_ERROR');
    expect(JSON.stringify(res.payload)).not.toContain('secret details');
  });
});
