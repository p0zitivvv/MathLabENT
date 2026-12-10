import type { VercelRequest, VercelResponse } from '@vercel/node';
import { logAdminAction, requireAdminSession } from '../_lib/auth.js';
import { generateActivationKey, hashActivationKey, makeKeyHint } from '../_lib/crypto.js';
import { json, parseJsonBody, verifyOrigin } from '../_lib/http.js';
import { getSupabaseAdmin } from '../_lib/supabase.js';

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  const admin = await requireAdminSession(req);
  if (!admin) {
    json(res, 401, { error: 'ADMIN_UNAUTHORIZED', message: 'Требуется вход администратора.' });
    return;
  }

  const supabase = getSupabaseAdmin();

  if (req.method === 'GET') {
    const statusFilter = typeof req.query.status === 'string' ? req.query.status.toUpperCase() : '';
    let query = supabase
      .from('activation_keys')
      .select(
        `
        id,
        key_hint,
        status,
        created_at,
        activated_at,
        revoked_at,
        device_id,
        note,
        devices:device_id ( id, device_label, created_at, last_used_at )
      `
      )
      .order('created_at', { ascending: false })
      .limit(250);

    if (statusFilter === 'UNUSED' || statusFilter === 'ACTIVATED' || statusFilter === 'REVOKED') {
      query = query.eq('status', statusFilter);
    }

    const { data, error } = await query;
    if (error) {
      json(res, 500, { error: 'INTERNAL_ERROR', message: 'Ошибка загрузки ключей.' });
      return;
    }

    const keys = (data ?? []).map((row) => {
      const dev = Array.isArray(row.devices) ? row.devices[0] : row.devices;
      return {
        id: row.id,
        keyHint: row.key_hint,
        status: row.status,
        createdAt: row.created_at,
        activatedAt: row.activated_at,
        revokedAt: row.revoked_at,
        note: row.note,
        device: dev
          ? {
              id: dev.id,
              label: dev.device_label,
              createdAt: dev.created_at,
              lastUsedAt: dev.last_used_at,
            }
          : null,
      };
    });

    json(res, 200, { keys });
    return;
  }

  if (req.method === 'POST') {
    if (!verifyOrigin(req)) {
      json(res, 403, { error: 'FORBIDDEN_ORIGIN' });
      return;
    }

    const body = parseJsonBody<{ count?: unknown; note?: unknown }>(req);
    const rawCount = typeof body.count === 'number' ? Math.floor(body.count) : 1;
    const count = Math.min(50, Math.max(1, rawCount));
    const note = typeof body.note === 'string' ? body.note.trim().slice(0, 80) : null;

    const generatedPlainKeys: string[] = [];
    const rowsToInsert: {
      key_hash: string;
      key_hint: string;
      status: 'UNUSED';
      note: string | null;
    }[] = [];

    for (let i = 0; i < count; i++) {
      const plainKey = generateActivationKey();
      generatedPlainKeys.push(plainKey);
      rowsToInsert.push({
        key_hash: hashActivationKey(plainKey),
        key_hint: makeKeyHint(plainKey),
        status: 'UNUSED',
        note,
      });
    }

    const { data: inserted, error } = await supabase
      .from('activation_keys')
      .insert(rowsToInsert)
      .select('id, key_hint, status, created_at, note');

    if (error || !inserted) {
      json(res, 500, { error: 'INTERNAL_ERROR', message: 'Не удалось сгенерировать ключи.' });
      return;
    }

    await logAdminAction(admin.adminUserId, 'GENERATE_KEYS', null, { count, note });

    // Plain keys are returned ONCE here so the admin can save/copy them; never stored or recoverable later
    const createdKeys = inserted.map((row, idx) => ({
      id: row.id,
      plainKey: generatedPlainKeys[idx],
      keyHint: row.key_hint,
      status: row.status,
      createdAt: row.created_at,
      note: row.note,
    }));

    json(res, 201, { keys: createdKeys });
    return;
  }

  json(res, 405, { error: 'METHOD_NOT_ALLOWED' });
}
