import { describe, expect, it } from 'vitest';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { createApiRouter, resolveRoutePath } from '../api/_lib/router.js';
import { json } from '../api/_lib/http.js';
import adminRouter, { routes as adminRoutes } from '../api/admin/index.js';
import { routes as authRoutes } from '../api/auth/index.js';
import { routes as userRoutes } from '../api/user/index.js';

function makeRequest(url: string): VercelRequest {
  return { url, method: 'GET', headers: {}, query: {} } as unknown as VercelRequest;
}

interface RecordedResponse extends VercelResponse {
  statusCode: number;
  payload: unknown;
}

function makeResponse(): RecordedResponse {
  const res = {
    statusCode: 0,
    payload: undefined as unknown,
    status(code: number) {
      res.statusCode = code;
      return res;
    },
    setHeader() {
      return res;
    },
    end(chunk?: string) {
      res.payload = chunk ? JSON.parse(chunk) : undefined;
      return res;
    },
  };
  return res as unknown as RecordedResponse;
}

describe('API URL router', () => {
  it('extracts nested route paths while ignoring query strings and trailing slashes', () => {
    expect(resolveRoutePath(makeRequest('/api/admin/access-keys/revoke?x=1'), '/api/admin')).toBe(
      'access-keys/revoke'
    );
    expect(resolveRoutePath(makeRequest('/api/user/auth/session/'), '/api/user')).toBe(
      'auth/session'
    );
    expect(resolveRoutePath(makeRequest('http://example.com/api/auth/login/options'), '/api/auth')).toBe(
      'login/options'
    );
    expect(resolveRoutePath(makeRequest('/api/admin'), '/api/admin')).toBe('');
    expect(resolveRoutePath(makeRequest('/other/route'), '/api/admin')).toBe('');
  });

  it('keeps every admin endpoint', () => {
    expect(Object.keys(adminRoutes).sort()).toEqual(
      [
        'auth',
        'keys',
        'keys/revoke',
        'stats',
        'access-keys',
        'access-keys/revoke',
        'devices/reset',
      ].sort()
    );
  });

  it('keeps every legacy auth endpoint', () => {
    expect(Object.keys(authRoutes).sort()).toEqual(
      [
        'activate',
        'register-device',
        'session',
        'logout',
        'login/options',
        'login/verify',
      ].sort()
    );
  });

  it('keeps every user account endpoint', () => {
    expect(Object.keys(userRoutes).sort()).toEqual(
      ['auth/register', 'auth/login', 'auth/logout', 'auth/session', 'access/activate'].sort()
    );
  });

  it('dispatches to the handler matching the nested URL path', async () => {
    const calls: string[] = [];
    const router = createApiRouter('/api/admin', {
      auth: (_req, res) => {
        calls.push('auth');
        json(res, 200, { ok: true });
      },
      'access-keys/revoke': (_req, res) => {
        calls.push('access-keys/revoke');
        json(res, 200, { ok: true });
      },
    });

    const authResponse = makeResponse();
    await router(makeRequest('/api/admin/auth?status=unused'), authResponse);
    expect(authResponse.statusCode).toBe(200);
    expect(calls).toEqual(['auth']);

    const revokeResponse = makeResponse();
    await router(makeRequest('/api/admin/access-keys/revoke'), revokeResponse);
    expect(revokeResponse.statusCode).toBe(200);
    expect(calls).toEqual(['auth', 'access-keys/revoke']);
  });

  it('returns a JSON 404 for unknown routes', async () => {
    const response = makeResponse();
    await adminRouter(makeRequest('/api/admin/unknown'), response);

    expect(response.statusCode).toBe(404);
    expect(response.payload).toMatchObject({ error: 'NOT_FOUND' });
  });
});
