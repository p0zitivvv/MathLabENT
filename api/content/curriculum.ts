import type { VercelRequest, VercelResponse } from '@vercel/node';
import { requireUserSession } from '../_lib/auth.js';
import { SECTIONS } from '../_lib/data/sections.js';
import { ALL_TOPICS, getTopicById } from '../_lib/data/topics/index.js';
import { json } from '../_lib/http.js';

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  if (req.method !== 'GET') {
    json(res, 405, { error: 'METHOD_NOT_ALLOWED' });
    return;
  }

  try {
    const session = await requireUserSession(req, res);
    if (!session) {
      json(res, 401, { error: 'UNAUTHORIZED', message: 'Требуется активация доступа.' });
      return;
    }

    const topicIdParam = typeof req.query.topicId === 'string' ? req.query.topicId.trim() : '';
    if (topicIdParam) {
      const topic = getTopicById(topicIdParam);
      if (!topic) {
        json(res, 404, { error: 'NOT_FOUND', message: 'Тема не найдена.' });
        return;
      }
      json(res, 200, { topic });
      return;
    }

    json(res, 200, {
      sections: SECTIONS,
      topics: ALL_TOPICS,
    });
  } catch {
    json(res, 500, { error: 'INTERNAL_ERROR', message: 'Ошибка загрузки учебных материалов.' });
  }
}
