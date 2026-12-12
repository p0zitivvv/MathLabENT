import type { VercelRequest, VercelResponse } from '@vercel/node';
import { clearAuthCookies, revokeAuthSession, USER_ACCESS_COOKIE } from '../../_lib/user-auth.js';
import { json, parseCookies, verifyOrigin } from '../../_lib/http.js';

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  if (req.method !== 'POST') {
    json(res, 405, { error: 'METHOD_NOT_ALLOWED', message: 'Метод не поддерживается.' });
    return;
  }

  if (!verifyOrigin(req)) {
    json(res, 403, { error: 'FORBIDDEN_ORIGIN', message: 'Запрос отклонён: недопустимый источник.' });
    return;
  }

  const cookies = parseCookies(req);
  const accessToken = cookies[USER_ACCESS_COOKIE];
  if (accessToken) {
    await revokeAuthSession(accessToken);
  }

  clearAuthCookies(req, res);
  json(res, 200, { ok: true });
}
