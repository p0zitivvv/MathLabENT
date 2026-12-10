import type { VercelRequest, VercelResponse } from '@vercel/node';
import { requireUserSession } from '../_lib/auth.js';
import { USER_SESSION_COOKIE, clearCookie, json, parseCookies } from '../_lib/http.js';

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  if (req.method !== 'GET') {
    json(res, 405, { error: 'METHOD_NOT_ALLOWED' });
    return;
  }

  try {
    const session = await requireUserSession(req, res);
    if (!session) {
      const cookies = parseCookies(req);
      if (cookies[USER_SESSION_COOKIE]) {
        clearCookie(req, res, USER_SESSION_COOKIE);
      }
      json(res, 200, { authenticated: false });
      return;
    }

    json(res, 200, {
      authenticated: true,
      deviceLabel: session.deviceLabel,
      expiresAt: session.expiresAt,
    });
  } catch {
    json(res, 500, { authenticated: false, error: 'SESSION_CHECK_ERROR' });
  }
}
