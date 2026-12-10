import type { VercelRequest, VercelResponse } from '@vercel/node';
import { logAdminAction, requireAdminSession } from '../../_lib/auth.js';
import { json, parseJsonBody, verifyOrigin } from '../../_lib/http.js';
import { getSupabaseAdmin } from '../../_lib/supabase.js';

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  if (req.method !== 'POST') {
    json(res, 405, { error: 'METHOD_NOT_ALLOWED' });
    return;
  }

  if (!verifyOrigin(req)) {
    json(res, 403, { error: 'FORBIDDEN_ORIGIN' });
    return;
  }

  const admin = await requireAdminSession(req);
  if (!admin) {
    json(res, 401, { error: 'ADMIN_UNAUTHORIZED', message: 'Требуется вход администратора.' });
    return;
  }

  const body = parseJsonBody<{ keyId?: unknown }>(req);
  const keyId = typeof body.keyId === 'string' ? body.keyId.trim() : '';
  if (!keyId) {
    json(res, 400, { error: 'VALIDATION_ERROR', message: 'Не указан идентификатор ключа.' });
    return;
  }

  const supabase = getSupabaseAdmin();
  const nowIso = new Date().toISOString();

  const { data: updated, error } = await supabase
    .from('activation_keys')
    .update({ status: 'REVOKED', revoked_at: nowIso })
    .eq('id', keyId)
    .select('id, status')
    .maybeSingle();

  if (error || !updated) {
    json(res, 404, { error: 'NOT_FOUND', message: 'Ключ не найден.' });
    return;
  }

  // Immediately terminate all active sessions associated with this key
  await supabase
    .from('sessions')
    .update({ revoked_at: nowIso })
    .eq('activation_key_id', keyId)
    .is('revoked_at', null);

  await logAdminAction(admin.adminUserId, 'REVOKE_KEY', keyId);

  json(res, 200, { ok: true, keyId, status: 'REVOKED' });
}
