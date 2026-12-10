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
  const { data, error } = await supabase.rpc('admin_reset_key_device', {
    p_activation_key_id: keyId,
  });

  if (error || !data || !Array.isArray(data) || data.length === 0) {
    json(res, 500, { error: 'INTERNAL_ERROR', message: 'Не удалось сбросить привязку устройства.' });
    return;
  }

  const resRow = data[0] as { ok: boolean; error_code: string | null };
  if (!resRow.ok) {
    const status = resRow.error_code === 'NOT_FOUND' ? 404 : 400;
    const msg =
      resRow.error_code === 'KEY_REVOKED'
        ? 'Отозванный ключ нельзя сбросить.'
        : 'Ключ не найден.';
    json(res, status, { error: resRow.error_code || 'RESET_FAILED', message: msg });
    return;
  }

  await logAdminAction(admin.adminUserId, 'RESET_DEVICE_BINDING', keyId);

  json(res, 200, { ok: true, keyId, status: 'UNUSED' });
}
