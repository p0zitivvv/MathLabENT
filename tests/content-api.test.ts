import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { VercelRequest, VercelResponse } from '@vercel/node';

const state = vi.hoisted(() => ({
  result: null as unknown,
  throws: false,
}));

vi.mock('../api/_lib/access.js', () => ({
  requirePlatformAccess: async () => {
    if (state.throws) throw new Error('sql failure with secret details');
    return state.result;
  },
}));

vi.mock('../api/_lib/data/sections.js', () => ({
  SECTIONS: [{ id: 'algebra', title: 'Алгебра' }],
}));

vi.mock('../api/_lib/data/topics/index.js', () => ({
  ALL_TOPICS: [{ id: 'topic-1', title: 'Тема 1' }],
  getTopicById: (id: string) => (id === 'topic-1' ? { id: 'topic-1', title: 'Тема 1' } : undefined),
}));

import handler from '../api/content/curriculum.js';

function makeRequest(options: { method?: string; topicId?: string } = {}): VercelRequest {
  return {
    method: options.method ?? 'GET',
    headers: {},
    query: options.topicId ? { topicId: options.topicId } : {},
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

describe('GET /api/content/curriculum access protection', () => {
  beforeEach(() => {
    state.result = { ok: true, source: 'account', userId: 'user-1' };
    state.throws = false;
  });

  it('rejects unauthenticated requests', async () => {
    state.result = {
      ok: false,
      status: 401,
      error: 'UNAUTHORIZED',
      message: 'Требуется вход в аккаунт MathLabENT.',
    };

    const res = makeResponse();
    await handler(makeRequest(), res);

    expect(res.statusCode).toBe(401);
    expect(res.payload?.error).toBe('UNAUTHORIZED');
    expect(res.payload).not.toHaveProperty('topics');
  });

  it('rejects authenticated accounts without an active access key', async () => {
    state.result = {
      ok: false,
      status: 403,
      error: 'ACCESS_NOT_FOUND',
      message: 'Доступ не найден. Активируйте ключ доступа.',
    };

    const res = makeResponse();
    await handler(makeRequest(), res);

    expect(res.statusCode).toBe(403);
    expect(res.payload?.error).toBe('ACCESS_NOT_FOUND');
    expect(res.payload).not.toHaveProperty('topics');
  });

  it('returns curriculum data to an account with active access', async () => {
    const res = makeResponse();
    await handler(makeRequest(), res);

    expect(res.statusCode).toBe(200);
    expect(res.payload?.sections).toHaveLength(1);
    expect(res.payload?.topics).toHaveLength(1);
  });

  it('returns a single topic only with access', async () => {
    const res = makeResponse();
    await handler(makeRequest({ topicId: 'topic-1' }), res);

    expect(res.statusCode).toBe(200);
    expect(res.payload?.topic).toMatchObject({ id: 'topic-1' });
  });

  it('returns 404 for an unknown topic', async () => {
    const res = makeResponse();
    await handler(makeRequest({ topicId: 'missing-topic' }), res);

    expect(res.statusCode).toBe(404);
    expect(res.payload?.error).toBe('NOT_FOUND');
  });

  it('does not leak internal errors', async () => {
    state.throws = true;

    const res = makeResponse();
    await handler(makeRequest(), res);

    expect(res.statusCode).toBe(500);
    expect(res.payload?.error).toBe('INTERNAL_ERROR');
    expect(JSON.stringify(res.payload)).not.toContain('secret details');
  });

  it('rejects non-GET methods', async () => {
    const res = makeResponse();
    await handler(makeRequest({ method: 'POST' }), res);

    expect(res.statusCode).toBe(405);
  });
});
