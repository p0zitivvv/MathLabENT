import type { VercelRequest, VercelResponse } from '@vercel/node';
import { hashSessionToken } from '../_lib/crypto.js';
import { USER_SESSION_COOKIE, clearCookie, json, parseCookies, verifyOrigin } from '../_lib/http.js';
import { getSupabaseAdmin } from '../_lib/supabase.js';

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  if (req.method !== 'POST') {
    json(res, 405, { error: 'METHOD_NOT_ALLOWED' });
    return;
  }

  if (!verifyOrigin(req)) {
    json(res, 403, { error: 'FORBIDDEN_ORIGIN' });
    return;
  }

  try {
    const cookies = parseCookies(req);
    const token = cookies[USER_SESSION_COOKIE];
    if (token) {
      const supabase = getSupabaseAdmin();
      const tokenHash = hashSessionToken(token);
      await supabase
        .from('sessions')
        .update({ revoked_at: new Date().toISOString() })
        .eq('token_hash', tokenHash)
        .is('revoked_at', null);
    }

    clearCookie(req, res, USER_SESSION_COOKIE);
    json(res, 200, { ok: true });
  } catch {
    clearCookie(req, res, USER_SESSION_COOKIE);
    json(res, 200, { ok: true });
  }
}
