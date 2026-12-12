import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { VercelRequest, VercelResponse } from '@vercel/node';

const state = vi.hoisted(() => ({
  supabase: null as unknown,
}));

vi.mock('../api/_lib/env.js', () => ({
  getServerEnv: () => ({
    isProd: false,
    supabaseUrl: 'https://test.supabase.co',
    supabaseSecretKey: 'test-secret-key-0123456789',
    sessionSecret: 'test-session-secret-0123456789',
    keyHashSecret: 'test-key-hash-secret-0123456789',
    adminBootstrapSecret: 'correct-bootstrap-secret',
    rpId: 'localhost',
    rpName: 'MathLabENT Test',
    origin: 'http://localhost:5173',
    allowedOrigins: ['http://localhost:5173'],
  }),
}));

vi.mock('../api/_lib/supabase.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api/_lib/supabase.js')>();
  return {
    ...actual,
    getSupabaseAdmin: () => state.supabase,
  };
});

import handler from '../api/_lib/routes/admin/auth.js';
import { hashAdminPassword } from '../api/_lib/crypto.js';

interface FakeRow {
  [key: string]: unknown;
}

interface FakeOptions {
  bootstrap?: (args: {
    p_username: string;
    p_password_hash: string;
  }) => Promise<{ data: unknown; error: unknown }>;
  rateLimit?: (args: Record<string, unknown>) => Promise<{ data: unknown; error: unknown }>;
  adminRow?: FakeRow | null;
  selectError?: unknown;
  insertError?: unknown;
}

interface FakeSupabase {
  rpc: ReturnType<typeof vi.fn>;
  from: ReturnType<typeof vi.fn>;
  inserts: Array<{ table: string; row: FakeRow }>;
}

function makeFakeSupabase(options: FakeOptions = {}): FakeSupabase {
  const inserts: Array<{ table: string; row: FakeRow }> = [];

  const makeQuery = (table: string) => {
    let operation: 'select' | 'insert' | 'update' = 'select';
    let payload: FakeRow | null = null;
    let maybeSingle = false;

    const resolveQuery = async () => {
      if (operation === 'insert') {
        inserts.push({ table, row: payload ?? {} });
        return { data: null, error: options.insertError ?? null };
      }
      if (operation === 'update') {
        return { data: null, error: options.insertError ?? null };
      }
      if (table === 'admin_users') {
        if (options.selectError) return { data: null, error: options.selectError, count: null };
        if (maybeSingle) return { data: options.adminRow ?? null, error: null };
        return { data: options.adminRow ? [options.adminRow] : [], error: null };
      }
      return { data: maybeSingle ? null : [], error: null };
    };

    const builder: Record<string, unknown> = {
      select: () => builder,
      insert: (row: FakeRow) => {
        operation = 'insert';
        payload = row;
        return builder;
      },
      update: (row: FakeRow) => {
        operation = 'update';
        payload = row;
        return builder;
      },
      eq: () => builder,
      is: () => builder,
      limit: () => builder,
      maybeSingle: () => {
        maybeSingle = true;
        return Promise.resolve(resolveQuery());
      },
      single: () => Promise.resolve(resolveQuery()),
      then: (onFulfilled: (value: unknown) => unknown, onRejected?: (reason: unknown) => unknown) =>
        resolveQuery().then(onFulfilled, onRejected),
    };
    return builder;
  };

  return {
    inserts,
    rpc: vi.fn(async (name: string, args: Record<string, unknown>) => {
      if (name === 'check_rate_limit') {
        if (options.rateLimit) return options.rateLimit(args);
        return { data: [{ allowed: true, retry_after_seconds: 0 }], error: null };
      }
      if (name === 'bootstrap_first_admin' && options.bootstrap) {
        return options.bootstrap(
          args as { p_username: string; p_password_hash: string }
        );
      }
      return { data: null, error: { message: `Unexpected RPC: ${name}` } };
    }),
    from: vi.fn((table: string) => makeQuery(table)),
  };
}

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

function bootstrapBody(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    action: 'bootstrap',
    username: 'admin',
    password: 'strong-password-123',
    bootstrapSecret: 'correct-bootstrap-secret',
    ...overrides,
  };
}

function getBootstrapCalls(fake: FakeSupabase) {
  return fake.rpc.mock.calls.filter((call) => call[0] === 'bootstrap_first_admin');
}

function makeAtomicBootstrap() {
  let admins = 0;
  let tail: Promise<void> = Promise.resolve();

  return async (_args: { p_username: string; p_password_hash: string }) => {
    const task = tail.then(async () => {
      await new Promise((resolve) => setTimeout(resolve, 5));
      if (admins > 0) {
        return {
          data: [{ ok: false, error_code: 'ALREADY_BOOTSTRAPPED', admin_id: null }],
          error: null,
        };
      }
      admins += 1;
      return {
        data: [{ ok: true, error_code: null, admin_id: 'admin-1' }],
        error: null,
      };
    });
    tail = task.then(
      () => undefined,
      () => undefined
    );
    return task;
  };
}

describe('POST /api/admin/auth (bootstrap)', () => {
  beforeEach(() => {
    state.supabase = null;
  });

  it('creates the first administrator when the table is empty', async () => {
    const fake = makeFakeSupabase({
      bootstrap: async () => ({
        data: [{ ok: true, error_code: null, admin_id: 'admin-1' }],
        error: null,
      }),
    });
    state.supabase = fake;

    const res = makeResponse();
    await handler(makeRequest(bootstrapBody()), res);

    expect(res.statusCode).toBe(200);
    expect(res.payload?.ok).toBe(true);
    expect(res.payload?.username).toBe('admin');

    const calls = getBootstrapCalls(fake);
    expect(calls).toHaveLength(1);
    const args = calls[0][1] as { p_username: string; p_password_hash: string };
    expect(args.p_username).toBe('admin');
    expect(args.p_password_hash).toMatch(/^[0-9a-f]{32}:[0-9a-f]{128}$/);

    const sessionInserts = fake.inserts.filter((entry) => entry.table === 'admin_sessions');
    expect(sessionInserts).toHaveLength(1);
  });

  it('rejects an invalid bootstrap secret without touching the RPC', async () => {
    const fake = makeFakeSupabase();
    state.supabase = fake;

    const res = makeResponse();
    await handler(
      makeRequest(bootstrapBody({ bootstrapSecret: 'wrong-secret' })),
      res
    );

    expect(res.statusCode).toBe(403);
    expect(res.payload?.error).toBe('BOOTSTRAP_SECRET_INVALID');
    expect(getBootstrapCalls(fake)).toHaveLength(0);
  });

  it('returns ADMIN_ALREADY_EXISTS when an administrator exists', async () => {
    const fake = makeFakeSupabase({
      bootstrap: async () => ({
        data: [{ ok: false, error_code: 'ALREADY_BOOTSTRAPPED', admin_id: null }],
        error: null,
      }),
    });
    state.supabase = fake;

    const res = makeResponse();
    await handler(makeRequest(bootstrapBody()), res);

    expect(res.statusCode).toBe(409);
    expect(res.payload?.error).toBe('ADMIN_ALREADY_EXISTS');
  });

  it('maps a missing table to DATABASE_TABLE_NOT_FOUND', async () => {
    const fake = makeFakeSupabase({
      bootstrap: async () => ({
        data: null,
        error: {
          code: '42P01',
          message: 'relation "public.admin_users" does not exist',
        },
      }),
    });
    state.supabase = fake;

    const res = makeResponse();
    await handler(makeRequest(bootstrapBody()), res);

    expect(res.statusCode).toBe(503);
    expect(res.payload?.error).toBe('DATABASE_TABLE_NOT_FOUND');
  });

  it('maps a missing migration to DATABASE_MIGRATION_REQUIRED', async () => {
    const fake = makeFakeSupabase({
      bootstrap: async () => ({
        data: null,
        error: {
          code: 'PGRST202',
          message:
            'Could not find the function public.bootstrap_first_admin(p_password_hash, p_username) in the schema cache',
        },
      }),
    });
    state.supabase = fake;

    const res = makeResponse();
    await handler(makeRequest(bootstrapBody()), res);

    expect(res.statusCode).toBe(503);
    expect(res.payload?.error).toBe('DATABASE_MIGRATION_REQUIRED');
  });

  it('maps permission errors to DATABASE_PERMISSION_DENIED', async () => {
    const fake = makeFakeSupabase({
      bootstrap: async () => ({
        data: null,
        error: {
          code: '42501',
          message: 'permission denied for table admin_users',
        },
      }),
    });
    state.supabase = fake;

    const res = makeResponse();
    await handler(makeRequest(bootstrapBody()), res);

    expect(res.statusCode).toBe(503);
    expect(res.payload?.error).toBe('DATABASE_PERMISSION_DENIED');
  });

  it('maps connection failures to SUPABASE_UNAVAILABLE', async () => {
    const fake = makeFakeSupabase({
      bootstrap: async () => ({
        data: null,
        error: { message: 'TypeError: fetch failed', status: 0 },
      }),
    });
    state.supabase = fake;

    const res = makeResponse();
    await handler(makeRequest(bootstrapBody()), res);

    expect(res.statusCode).toBe(503);
    expect(res.payload?.error).toBe('SUPABASE_UNAVAILABLE');
  });

  it('rejects malformed JSON with INVALID_JSON', async () => {
    const fake = makeFakeSupabase();
    state.supabase = fake;

    const res = makeResponse();
    await handler(makeRequest('{"action":"bootstrap",'), res);

    expect(res.statusCode).toBe(400);
    expect(res.payload?.error).toBe('INVALID_JSON');
  });

  it('rejects INVALID_JSON when the runtime body getter throws', async () => {
    const fake = makeFakeSupabase();
    state.supabase = fake;

    const req = makeRequest(undefined);
    Object.defineProperty(req, 'body', {
      get() {
        throw new SyntaxError('Invalid JSON');
      },
    });

    const res = makeResponse();
    await handler(req, res);

    expect(res.statusCode).toBe(400);
    expect(res.payload?.error).toBe('INVALID_JSON');
  });

  it('allows only one of two concurrent bootstrap requests', async () => {
    const fake = makeFakeSupabase({ bootstrap: makeAtomicBootstrap() });
    state.supabase = fake;

    const first = makeResponse();
    const second = makeResponse();

    await Promise.all([
      handler(makeRequest(bootstrapBody()), first),
      handler(makeRequest(bootstrapBody()), second),
    ]);

    const statuses = [first.statusCode, second.statusCode].sort((a, b) => a - b);
    expect(statuses).toEqual([200, 409]);

    const errors = [first.payload?.error, second.payload?.error].filter(Boolean);
    expect(errors).toEqual(['ADMIN_ALREADY_EXISTS']);
    expect(getBootstrapCalls(fake)).toHaveLength(2);
  });
});

describe('POST /api/admin/auth (login)', () => {
  it('logs in an existing administrator with the correct password', async () => {
    const passwordHash = hashAdminPassword('strong-password-123');
    const fake = makeFakeSupabase({
      adminRow: {
        id: 'admin-1',
        username: 'admin',
        password_hash: passwordHash,
        role: 'superadmin',
      },
    });
    state.supabase = fake;

    const res = makeResponse();
    await handler(
      makeRequest({ action: 'login', username: 'admin', password: 'strong-password-123' }),
      res
    );

    expect(res.statusCode).toBe(200);
    expect(res.payload?.ok).toBe(true);
    expect(res.payload?.role).toBe('superadmin');
  });

  it('rejects a wrong password with INVALID_CREDENTIALS', async () => {
    const fake = makeFakeSupabase({
      adminRow: {
        id: 'admin-1',
        username: 'admin',
        password_hash: hashAdminPassword('strong-password-123'),
        role: 'superadmin',
      },
    });
    state.supabase = fake;

    const res = makeResponse();
    await handler(
      makeRequest({ action: 'login', username: 'admin', password: 'wrong-password' }),
      res
    );

    expect(res.statusCode).toBe(401);
    expect(res.payload?.error).toBe('INVALID_CREDENTIALS');
  });

  it('does not mask database errors as invalid credentials', async () => {
    const fake = makeFakeSupabase({
      selectError: { code: '42501', message: 'permission denied for table admin_users' },
    });
    state.supabase = fake;

    const res = makeResponse();
    await handler(
      makeRequest({ action: 'login', username: 'admin', password: 'strong-password-123' }),
      res
    );

    expect(res.statusCode).toBe(503);
    expect(res.payload?.error).toBe('DATABASE_PERMISSION_DENIED');
  });
});
