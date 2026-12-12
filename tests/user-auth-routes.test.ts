import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { VercelRequest, VercelResponse } from '@vercel/node';

const state = vi.hoisted(() => ({
  signInResult: null as unknown,
  createUserResult: null as unknown,
  access: { active: false, activatedAt: null as string | null, expiresAt: null as string | null },
  profileOk: true,
  rateAllowed: true,
  originOk: true,
  setCookies: vi.fn(),
  clearCookies: vi.fn(),
  revokeSession: vi.fn(async () => undefined),
  ensureProfile: vi.fn(async () => true),
}));

vi.mock('../api/_lib/user-auth.js', () => ({
  USER_ACCESS_COOKIE: 'ml_user_access',
  USER_REFRESH_COOKIE: 'ml_user_refresh',
  signInWithPassword: async () => state.signInResult,
  setAuthCookies: state.setCookies,
  clearAuthCookies: state.clearCookies,
  revokeAuthSession: state.revokeSession,
  ensureUserProfile: state.ensureProfile,
  getActiveAccess: async () => state.access,
}));

vi.mock('../api/_lib/http.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api/_lib/http.js')>();
  return {
    ...actual,
    verifyOrigin: () => state.originOk,
    getClientIp: () => '127.0.0.1',
    checkRateLimit: async () => ({ allowed: state.rateAllowed, retryAfterSeconds: 0 }),
  };
});

vi.mock('../api/_lib/supabase.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api/_lib/supabase.js')>();
  return {
    ...actual,
    getSupabaseAdmin: () => ({
      auth: {
        admin: {
          createUser: async () => state.createUserResult,
        },
      },
    }),
  };
});

import registerHandler from '../api/_lib/routes/user/auth/register.js';
import loginHandler from '../api/_lib/routes/user/auth/login.js';
import logoutHandler from '../api/_lib/routes/user/auth/logout.js';

function makeRequest(body: unknown, options: { method?: string; cookie?: string } = {}): VercelRequest {
  return {
    method: options.method ?? 'POST',
    headers: {
      host: 'localhost:5173',
      origin: 'http://localhost:5173',
      'x-forwarded-for': '127.0.0.1',
      ...(options.cookie ? { cookie: options.cookie } : {}),
    },
    body,
  } as unknown as VercelRequest;
}

interface RecordedResponse extends VercelResponse {
  statusCode: number;
  payload: Record<string, unknown> | undefined;
  headers: Record<string, unknown>;
}

function makeResponse(): RecordedResponse {
  const headers: Record<string, unknown> = {};
  const res = {
    statusCode: 0,
    payload: undefined as Record<string, unknown> | undefined,
    headers,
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

function validRegistration(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    email: 'student@example.com',
    password: 'strong-password-123',
    passwordConfirm: 'strong-password-123',
    acceptedTerms: true,
    ...overrides,
  };
}

describe('account auth routes', () => {
  beforeEach(() => {
    state.signInResult = {
      ok: true,
      tokens: {
        accessToken: 'access-token',
        refreshToken: 'refresh-token',
        expiresIn: 3600,
        user: { id: 'user-1', email: 'student@example.com' },
      },
    };
    state.createUserResult = {
      data: { user: { id: 'user-1', email: 'student@example.com' } },
      error: null,
    };
    state.access = { active: false, activatedAt: null, expiresAt: null };
    state.rateAllowed = true;
    state.originOk = true;
    state.setCookies.mockClear();
    state.clearCookies.mockClear();
    state.revokeSession.mockClear();
    state.ensureProfile.mockClear();
  });

  describe('POST /api/user/auth/register', () => {
    it('creates an account, signs in and sets secure cookies', async () => {
      const res = makeResponse();
      await registerHandler(makeRequest(validRegistration()), res);

      expect(res.statusCode).toBe(201);
      expect(res.payload?.ok).toBe(true);
      expect(res.payload?.user).toMatchObject({ id: 'user-1', email: 'student@example.com' });
      expect(state.ensureProfile).toHaveBeenCalledOnce();
      expect(state.setCookies).toHaveBeenCalledOnce();
    });

    it('rejects a malformed email', async () => {
      const res = makeResponse();
      await registerHandler(makeRequest(validRegistration({ email: 'not-an-email' })), res);

      expect(res.statusCode).toBe(400);
      expect(res.payload?.error).toBe('VALIDATION_ERROR');
      expect(state.setCookies).not.toHaveBeenCalled();
    });

    it('rejects mismatched passwords', async () => {
      const res = makeResponse();
      await registerHandler(
        makeRequest(validRegistration({ passwordConfirm: 'different-password-123' })),
        res
      );

      expect(res.statusCode).toBe(400);
      expect(res.payload?.error).toBe('VALIDATION_ERROR');
    });

    it('requires acceptance of the terms', async () => {
      const res = makeResponse();
      await registerHandler(makeRequest(validRegistration({ acceptedTerms: false })), res);

      expect(res.statusCode).toBe(400);
      expect(res.payload?.error).toBe('VALIDATION_ERROR');
    });

    it('reports an existing account without leaking provider details', async () => {
      state.createUserResult = {
        data: { user: null },
        error: { message: 'User already registered', code: 'email_exists', status: 422 },
      };
      const res = makeResponse();
      await registerHandler(makeRequest(validRegistration()), res);

      expect(res.statusCode).toBe(409);
      expect(res.payload?.error).toBe('EMAIL_ALREADY_REGISTERED');
      expect(JSON.stringify(res.payload)).not.toContain('User already registered');
    });

    it('rate limits registration attempts', async () => {
      state.rateAllowed = false;
      const res = makeResponse();
      await registerHandler(makeRequest(validRegistration()), res);

      expect(res.statusCode).toBe(429);
      expect(res.payload?.error).toBe('RATE_LIMITED');
    });

    it('rejects non-POST methods', async () => {
      const res = makeResponse();
      await registerHandler(makeRequest(undefined, { method: 'GET' }), res);

      expect(res.statusCode).toBe(405);
    });
  });

  describe('POST /api/user/auth/login', () => {
    it('signs in and returns account access state', async () => {
      state.access = {
        active: true,
        activatedAt: '2026-01-01T00:00:00.000Z',
        expiresAt: null,
      };
      const res = makeResponse();
      await loginHandler(
        makeRequest({ email: 'Student@Example.com ', password: 'strong-password-123' }),
        res
      );

      expect(res.statusCode).toBe(200);
      expect(res.payload?.ok).toBe(true);
      expect(res.payload?.access).toMatchObject({ active: true });
      expect(state.setCookies).toHaveBeenCalledOnce();
    });

    it('returns a safe error for invalid credentials', async () => {
      state.signInResult = {
        ok: false,
        status: 401,
        code: 'INVALID_CREDENTIALS',
        message: 'Неверный email или пароль.',
      };
      const res = makeResponse();
      await loginHandler(
        makeRequest({ email: 'student@example.com', password: 'wrong-password' }),
        res
      );

      expect(res.statusCode).toBe(401);
      expect(res.payload?.error).toBe('INVALID_CREDENTIALS');
      expect(state.setCookies).not.toHaveBeenCalled();
    });

    it('rejects malformed JSON', async () => {
      const res = makeResponse();
      await loginHandler(makeRequest('{'), res);

      expect(res.statusCode).toBe(400);
      expect(res.payload?.error).toBe('VALIDATION_ERROR');
    });

    it('rate limits login attempts', async () => {
      state.rateAllowed = false;
      const res = makeResponse();
      await loginHandler(
        makeRequest({ email: 'student@example.com', password: 'strong-password-123' }),
        res
      );

      expect(res.statusCode).toBe(429);
      expect(res.payload?.error).toBe('RATE_LIMITED');
    });
  });

  describe('POST /api/user/auth/logout', () => {
    it('revokes the session and clears auth cookies', async () => {
      const res = makeResponse();
      await logoutHandler(
        makeRequest(undefined, { cookie: 'ml_user_access=some-access-token-value' }),
        res
      );

      expect(res.statusCode).toBe(200);
      expect(state.revokeSession).toHaveBeenCalledWith('some-access-token-value');
      expect(state.clearCookies).toHaveBeenCalledOnce();
    });

    it('rejects a foreign origin', async () => {
      state.originOk = false;
      const res = makeResponse();
      await logoutHandler(makeRequest(undefined), res);

      expect(res.statusCode).toBe(403);
      expect(state.clearCookies).not.toHaveBeenCalled();
    });

    it('rejects non-POST methods', async () => {
      const res = makeResponse();
      await logoutHandler(makeRequest(undefined, { method: 'GET' }), res);

      expect(res.statusCode).toBe(405);
    });
  });
});
