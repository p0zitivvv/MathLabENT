import type { VercelRequest, VercelResponse } from '@vercel/node';
import { requireUserSession as requireLegacySession } from '../../_lib/auth.js';
import { ensureUserProfile, requireAccountSession } from '../../_lib/user-auth.js';
import { json } from '../../_lib/http.js';
import { logServerError } from '../../_lib/supabase.js';

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  if (req.method !== 'GET') {
    json(res, 405, { error: 'METHOD_NOT_ALLOWED', message: 'Метод не поддерживается.' });
    return;
  }

  try {
    const account = await requireAccountSession(req, res);
    if (account) {
      await ensureUserProfile(account.user);
      json(res, 200, {
        authenticated: true,
        source: 'account',
        user: account.user,
        access: account.access,
      });
      return;
    }

    const legacy = await requireLegacySession(req, res);
    if (legacy) {
      json(res, 200, {
        authenticated: true,
        source: 'legacy',
        user: null,
        access: {
          active: true,
          activatedAt: null,
          expiresAt: legacy.expiresAt,
        },
        deviceLabel: legacy.deviceLabel,
      });
      return;
    }

    json(res, 200, { authenticated: false });
  } catch (error) {
    logServerError('user_session.unexpected', error);
    json(res, 500, { authenticated: false, error: 'DATABASE_ERROR' });
  }
}
