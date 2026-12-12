import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { VercelRequest, VercelResponse } from '@vercel/node';

const state = vi.hoisted(() => ({
  admin: null as
    | {
        sessionId: string;
        adminUserId: string;
        username: string;
        role: string;
        expiresAt: string;
      }
    | null,
  insertCalls: [] as Array<{ table: string; rows: Array<Record<string, unknown>> }>,
  rpcCalls: [] as Array<{ name: string; args: Record<string, unknown> }>,
  insertError: null as unknown,
  rpcResult: null as unknown,
  originOk: true,
}));

vi.mock('../api/_lib/auth.js', () => ({
  requireAdminSession: async () => state.admin,
  logAdminAction: async () => undefined,
}));

vi.mock('../api/_lib/env.js', () => ({
  getServerEnv: () => ({
    keyHashSecret: 'test-key-hash-secret-0123456789',
  }),
}));

vi.mock('../api/_lib/http.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api/_lib/http.js')>();
  return {
    ...actual,
    verifyOrigin: () => state.originOk,
  };
});

vi.mock('../api/_lib/supabase.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api/_lib/supabase.js')>();
  return {
    ...actual,
    getSupabaseAdmin: () => ({
      from: (table: string) => ({
        insert: (rows: Array<Record<string, unknown>>) => {
          state.insertCalls.push({ table, rows });
          return {
            select: async () => {
              if (state.insertError) return { data: null, error: state.insertError };
              return {
                data: rows.map((row, index) => ({
                  id: `key-${index}`,
                  key_hint: row.key_hint,
                  status: row.status,
                  created_at: '2026-01-01T00:00:00.000Z',
                  expires_at: row.expires_at,
                  note: row.note,
                })),
                error: null,
              };
            },
          };
        },
      }),
      rpc: async (name: string, args: Record<string, unknown>) => {
        state.rpcCalls.push({ name, args });
        return state.rpcResult;
      },
    }),
  };
});

import accessKeysHandler from '../api/_lib/routes/admin/access-keys.js';
import revokeHandler from '../api/_lib/routes/admin/access-keys/revoke.js';
import { hashAccessKey, makeAccessKeyHint } from '../api/_lib/access-keys.js';

function makeRequest(body: unknown, options: { method?: string } = {}): VercelRequest {
  return {
    method: options.method ?? 'POST',
    headers: {
      host: 'localhost:5173',
      origin: 'http://localhost:5173',
    },
    query: {},
    body,
  } as unknown as VercelRequest;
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

function validAdmin() {
  return {
    sessionId: 'session-1',
    adminUserId: 'admin-1',
    username: 'admin',
    role: 'superadmin',
    expiresAt: '2099-01-01T00:00:00.000Z',
  };
}

describe('admin access key management API', () => {
  beforeEach(() => {
    state.admin = validAdmin();
    state.insertCalls = [];
    state.rpcCalls = [];
    state.insertError = null;
    state.rpcResult = { data: [{ ok: true, error_code: null }], error: null };
    state.originOk = true;
  });

  it('requires an admin session for listing keys', async () => {
    state.admin = null;
    const res = makeResponse();
    await accessKeysHandler(makeRequest(undefined, { method: 'GET' }), res);

    expect(res.statusCode).toBe(401);
    expect(res.payload?.error).toBe('ADMIN_UNAUTHORIZED');
  });

  it('requires an admin session for key generation', async () => {
    state.admin = null;
    const res = makeResponse();
    await accessKeysHandler(makeRequest({ count: 1 }), res);

    expect(res.statusCode).toBe(401);
    expect(res.payload?.error).toBe('ADMIN_UNAUTHORIZED');
    expect(state.insertCalls).toHaveLength(0);
  });

  it('generates ML-XXXX-XXXX-XXXX keys and stores only hashes', async () => {
    const res = makeResponse();
    await accessKeysHandler(
      makeRequest({ count: 60, note: 'Группа 11А', validityDays: 30 }),
      res
    );

    expect(res.statusCode).toBe(201);
    const createdKeys = res.payload?.keys as Array<Record<string, unknown>>;
    expect(createdKeys).toHaveLength(50);
    expect(state.insertCalls).toHaveLength(1);
    expect(state.insertCalls[0].table).toBe('access_keys');
    expect(state.insertCalls[0].rows).toHaveLength(50);

    const plainKeys = createdKeys.map((row) => String(row.plainKey));
    expect(new Set(plainKeys).size).toBe(50);
    for (const plainKey of plainKeys) {
      expect(plainKey).toMatch(/^ML-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
    }

    const insertedRows = state.insertCalls[0].rows;
    createdKeys.forEach((created, index) => {
      const plainKey = String(created.plainKey);
      const row = insertedRows[index];
      expect(row.key_hash).toBe(hashAccessKey(plainKey));
      expect(row.key_hint).toBe(makeAccessKeyHint(plainKey));
      expect(String(row.key_hint).endsWith(plainKey.slice(-4))).toBe(true);
      expect(String(row.key_hash)).not.toContain(plainKey);
    });

    for (const row of insertedRows) {
      expect(row.status).toBe('unused');
      expect(row.created_by).toBe('admin-1');
      expect(String(row.key_hash)).toMatch(/^[0-9a-f]{64}$/);
      expect(String(row.key_hash)).not.toBe(String(row.key_hint));
      expect(typeof row.expires_at).toBe('string');
      expect(row).not.toHaveProperty('plainKey');
      expect(row).not.toHaveProperty('plain_key');
    }
  });

  it('clamps the requested key count to at least one', async () => {
    const res = makeResponse();
    await accessKeysHandler(makeRequest({ count: 0 }), res);

    expect(res.statusCode).toBe(201);
    expect(state.insertCalls[0].rows).toHaveLength(1);
  });

  it('rejects malformed JSON instead of generating keys', async () => {
    const res = makeResponse();
    await accessKeysHandler(makeRequest('{'), res);

    expect(res.statusCode).toBe(400);
    expect(res.payload?.error).toBe('VALIDATION_ERROR');
    expect(state.insertCalls).toHaveLength(0);
  });

  it('does not leak database errors when generation fails', async () => {
    state.insertError = { code: 'XX000', message: 'internal sql failure with secret details' };
    const res = makeResponse();
    await accessKeysHandler(makeRequest({ count: 1 }), res);

    expect(res.statusCode).toBe(500);
    expect(res.payload?.error).toBe('DATABASE_ERROR');
    expect(JSON.stringify(res.payload)).not.toContain('secret details');
  });

  it('requires an admin session for revoking keys', async () => {
    state.admin = null;
    const res = makeResponse();
    await revokeHandler(
      makeRequest({ keyId: '11111111-1111-1111-1111-111111111111' }),
      res
    );

    expect(res.statusCode).toBe(401);
    expect(res.payload?.error).toBe('ADMIN_UNAUTHORIZED');
  });

  it('revokes a key through the atomic RPC', async () => {
    const res = makeResponse();
    await revokeHandler(
      makeRequest({ keyId: '11111111-1111-1111-1111-111111111111' }),
      res
    );

    expect(res.statusCode).toBe(200);
    expect(res.payload).toMatchObject({ ok: true, status: 'revoked' });
    expect(state.rpcCalls).toHaveLength(1);
    expect(state.rpcCalls[0].name).toBe('revoke_access_key');
    expect(state.rpcCalls[0].args).toEqual({
      p_access_key_id: '11111111-1111-1111-1111-111111111111',
      p_admin_id: 'admin-1',
    });
  });

  it('rejects a malformed key identifier', async () => {
    const res = makeResponse();
    await revokeHandler(makeRequest({ keyId: 'not-a-uuid' }), res);

    expect(res.statusCode).toBe(400);
    expect(state.rpcCalls).toHaveLength(0);
  });

  it('maps a missing key to 404', async () => {
    state.rpcResult = { data: [{ ok: false, error_code: 'NOT_FOUND' }], error: null };
    const res = makeResponse();
    await revokeHandler(
      makeRequest({ keyId: '11111111-1111-1111-1111-111111111111' }),
      res
    );

    expect(res.statusCode).toBe(404);
    expect(res.payload?.error).toBe('NOT_FOUND');
  });

  it('rejects revoke requests from a foreign origin', async () => {
    state.originOk = false;
    const res = makeResponse();
    await revokeHandler(
      makeRequest({ keyId: '11111111-1111-1111-1111-111111111111' }),
      res
    );

    expect(res.statusCode).toBe(403);
    expect(state.rpcCalls).toHaveLength(0);
  });
});
