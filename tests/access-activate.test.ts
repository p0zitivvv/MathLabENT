import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { VercelRequest, VercelResponse } from '@vercel/node';

const state = vi.hoisted(() => ({
  account: {
    user: { id: 'user-1', email: 'student@example.com' },
    access: { active: false, activatedAt: null, expiresAt: null },
  } as {
    user: { id: string; email: string };
    access: { active: boolean; activatedAt: string | null; expiresAt: string | null };
  } | null,
  rpcResult: {
    data: [
      {
        ok: true,
        error_code: null,
        access_id: 'access-1',
        access_expires_at: null,
      },
    ],
    error: null as unknown,
  },
  rpcCalls: [] as Array<{ name: string; args: Record<string, unknown> }>,
  rateAllowed: true,
}));

vi.mock('../api/_lib/env.js', () => ({
  getServerEnv: () => ({
    keyHashSecret: 'test-key-hash-secret-0123456789',
  }),
}));

vi.mock('../api/_lib/user-auth.js', () => ({
  requireAccountSession: async () => state.account,
  ensureUserProfile: async () => true,
}));

vi.mock('../api/_lib/http.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api/_lib/http.js')>();
  return {
    ...actual,
    verifyOrigin: () => true,
    getClientIp: () => '127.0.0.1',
    checkRateLimit: async () => ({ allowed: state.rateAllowed, retryAfterSeconds: 0 }),
  };
});

vi.mock('../api/_lib/supabase.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api/_lib/supabase.js')>();
  return {
    ...actual,
    getSupabaseAdmin: () => ({
      rpc: async (name: string, args: Record<string, unknown>) => {
        state.rpcCalls.push({ name, args });
        return state.rpcResult;
      },
    }),
  };
});

import handler from '../api/_lib/routes/user/access/activate.js';
import {
  generateAccessKey,
  hashAccessKey,
  isValidAccessKeyFormat,
  makeAccessKeyHint,
} from '../api/_lib/access-keys.js';

function makeRequest(body: unknown): VercelRequest {
  return {
    method: 'POST',
    headers: {
      host: 'localhost:5173',
      origin: 'http://localhost:5173',
      'x-forwarded-for': '127.0.0.1',
    },
    body,
  } as unknown as VercelRequest;
}

interface RecordedResponse extends VercelResponse {
  statusCode: number;
  payload: Record<string, unknown> | undefined;
}

function makeResponse(): RecordedResponse {
  const headers: Record<string, unknown> = {};
  const res = {
    statusCode: 0,
    payload: undefined as Record<string, unknown> | undefined,
    status(code: number) {
      res.statusCode = code;
      return res;
    },
    setHeader(key: string, value: unknown) {
      headers[key.toLowerCase()] = value;
      return res;
    },
    getHeader(key: string) {
      return headers[key.toLowerCase()];
    },
    end(chunk?: string) {
      res.payload = chunk ? (JSON.parse(chunk) as Record<string, unknown>) : undefined;
      return res;
    },
  };
  return res as unknown as RecordedResponse;
}

function setRpcError(code: string) {
  state.rpcResult = {
    data: [
      {
        ok: false,
        error_code: code,
        access_id: null,
        access_expires_at: null,
      },
    ],
    error: null,
  };
}

describe('POST /api/user/access/activate', () => {
  beforeEach(() => {
    state.account = {
      user: { id: 'user-1', email: 'student@example.com' },
      access: { active: false, activatedAt: null, expiresAt: null },
    };
    state.rpcResult = {
      data: [
        {
          ok: true,
          error_code: null,
          access_id: 'access-1',
          access_expires_at: null,
        },
      ],
      error: null,
    };
    state.rpcCalls = [];
    state.rateAllowed = true;
  });

  it('rejects unauthenticated users without touching the RPC', async () => {
    state.account = null;
    const res = makeResponse();
    await handler(makeRequest({ key: 'ML-ABCD-EFGH-JK23' }), res);

    expect(res.statusCode).toBe(401);
    expect(res.payload?.error).toBe('UNAUTHORIZED');
    expect(state.rpcCalls).toHaveLength(0);
  });

  it('rejects malformed keys', async () => {
    const res = makeResponse();
    await handler(makeRequest({ key: 'BAD-KEY' }), res);

    expect(res.statusCode).toBe(400);
    expect(res.payload?.error).toBe('INVALID_KEY');
    expect(state.rpcCalls).toHaveLength(0);
  });

  it('rejects legacy MLENT keys with a dedicated error', async () => {
    const res = makeResponse();
    await handler(makeRequest({ key: 'mlent-abcde-fghjk-mnpqr-stuvw' }), res);

    expect(res.statusCode).toBe(400);
    expect(res.payload?.error).toBe('LEGACY_KEY');
    expect(state.rpcCalls).toHaveLength(0);
  });

  it('uses the session user id, never a client supplied user id', async () => {
    const res = makeResponse();
    await handler(
      makeRequest({ key: 'ml-abcd-efgh-jk23', userId: 'attacker' }),
      res
    );

    expect(res.statusCode).toBe(200);
    expect(res.payload?.ok).toBe(true);
    expect(state.rpcCalls).toHaveLength(1);
    expect(state.rpcCalls[0].name).toBe('activate_access_key');
    expect(state.rpcCalls[0].args.p_user_id).toBe('user-1');
    expect(state.rpcCalls[0].args.p_key_hash).toBe(hashAccessKey('ML-ABCD-EFGH-JK23'));
  });

  it('accepts a key generated by the account access generator', async () => {
    const plainKey = generateAccessKey();
    expect(isValidAccessKeyFormat(plainKey)).toBe(true);
    expect(makeAccessKeyHint(plainKey)).toBe(`ML-••••-••••-${plainKey.slice(-4)}`);

    const res = makeResponse();
    await handler(makeRequest({ key: ` ${plainKey.toLowerCase()} ` }), res);

    expect(res.statusCode).toBe(200);
    expect(res.payload?.ok).toBe(true);
    expect(state.rpcCalls).toHaveLength(1);
    expect(state.rpcCalls[0].args.p_key_hash).toBe(hashAccessKey(plainKey));
    expect(state.rpcCalls[0].args.p_user_id).toBe('user-1');
  });

  it.each([
    ['KEY_ALREADY_ACTIVATED', 409],
    ['KEY_REVOKED', 403],
    ['KEY_EXPIRED', 410],
    ['INVALID_KEY', 404],
  ])('maps %s to HTTP %i', async (code, expectedStatus) => {
    setRpcError(code);
    const res = makeResponse();
    await handler(makeRequest({ key: 'ML-ABCD-EFGH-JK23' }), res);

    expect(res.statusCode).toBe(expectedStatus);
    expect(res.payload?.error).toBe(code);
  });

  it('maps database failures to DATABASE_ERROR without leaking details', async () => {
    state.rpcResult = {
      data: null,
      error: { code: 'XX000', message: 'internal sql failure with secret details' },
    };
    const res = makeResponse();
    await handler(makeRequest({ key: 'ML-ABCD-EFGH-JK23' }), res);

    expect(res.statusCode).toBe(500);
    expect(res.payload?.error).toBe('DATABASE_ERROR');
    expect(JSON.stringify(res.payload)).not.toContain('sql failure');
  });

  it('rate limits repeated activation attempts', async () => {
    state.rateAllowed = false;
    const res = makeResponse();
    await handler(makeRequest({ key: 'ML-ABCD-EFGH-JK23' }), res);

    expect(res.statusCode).toBe(429);
    expect(res.payload?.error).toBe('RATE_LIMITED');
  });
});
