import type { VercelRequest, VercelResponse } from '@vercel/node';
import { logAdminAction, requireAdminSession } from '../../_lib/auth.js';
import { json, parseJsonBody, verifyOrigin } from '../../_lib/http.js';
import { getSupabaseAdmin, logServerError } from '../../_lib/supabase.js';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface RevokeRow {
  ok?: unknown;
  error_code?: unknown;
}

function fail(res: VercelResponse, status: number, error: string, message: string): void {
  json(res, status, { error, message });
}

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  if (req.method !== 'POST') {
    fail(res, 405, 'METHOD_NOT_ALLOWED', 'Метод не поддерживается.');
    return;
  }

  if (!verifyOrigin(req)) {
    fail(res, 403, 'FORBIDDEN_ORIGIN', 'Запрос отклонён: недопустимый источник.');
    return;
  }

  const admin = await requireAdminSession(req);
  if (!admin) {
    fail(res, 401, 'ADMIN_UNAUTHORIZED', 'Требуется вход администратора.');
    return;
  }

  const body = parseJsonBody<{ keyId?: unknown }>(req);
  const keyId = typeof body.keyId === 'string' ? body.keyId.trim() : '';
  if (!UUID_PATTERN.test(keyId)) {
    fail(res, 400, 'VALIDATION_ERROR', 'Некорректный идентификатор ключа.');
    return;
  }

  try {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase.rpc('revoke_access_key', {
      p_access_key_id: keyId,
      p_admin_id: admin.adminUserId,
    });

    if (error) {
      logServerError('admin_access_keys.revoke_rpc', error);
      fail(res, 500, 'DATABASE_ERROR', 'Не удалось отозвать ключ.');
      return;
    }

    const rows = Array.isArray(data) ? data : data ? [data] : [];
    const row = rows[0] as RevokeRow | undefined;

    if (!row || row.ok !== true) {
      const code = typeof row?.error_code === 'string' ? row.error_code : 'DATABASE_ERROR';
      if (code === 'NOT_FOUND') {
        fail(res, 404, 'NOT_FOUND', 'Ключ не найден.');
        return;
      }
      fail(res, 500, 'DATABASE_ERROR', 'Не удалось отозвать ключ.');
      return;
    }

    await logAdminAction(admin.adminUserId, 'REVOKE_ACCESS_KEY', keyId);
    json(res, 200, { ok: true, keyId, status: 'revoked' });
  } catch (error) {
    logServerError('admin_access_keys.revoke_unexpected', error);
    fail(res, 500, 'DATABASE_ERROR', 'Внутренняя ошибка сервера.');
  }
}
