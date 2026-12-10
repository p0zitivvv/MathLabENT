import type { VercelRequest, VercelResponse } from '@vercel/node';
import { logAdminAction, requireAdminSession } from '../_lib/auth.js';
import { json, parseJsonBody, verifyOrigin } from '../_lib/http.js';
import { getSupabaseAdmin } from '../_lib/supabase.js';

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  const admin = await requireAdminSession(req);
  if (!admin) {
    json(res, 401, { error: 'ADMIN_UNAUTHORIZED', message: 'Требуется вход администратора.' });
    return;
  }

  const supabase = getSupabaseAdmin();

  if (req.method === 'POST') {
    if (!verifyOrigin(req)) {
      json(res, 403, { error: 'FORBIDDEN_ORIGIN' });
      return;
    }

    const body = parseJsonBody<{ action?: string; sessionId?: string }>(req);
    if (body.action === 'revoke_session' && typeof body.sessionId === 'string' && body.sessionId.trim()) {
      const sessionId = body.sessionId.trim();
      await supabase
        .from('sessions')
        .update({ revoked_at: new Date().toISOString() })
        .eq('id', sessionId)
        .is('revoked_at', null);

      await logAdminAction(admin.adminUserId, 'REVOKE_USER_SESSION', sessionId);
      json(res, 200, { ok: true });
      return;
    }

    json(res, 400, { error: 'VALIDATION_ERROR' });
    return;
  }

  if (req.method !== 'GET') {
    json(res, 405, { error: 'METHOD_NOT_ALLOWED' });
    return;
  }

  try {
    const nowIso = new Date().toISOString();
    const [
      { count: totalKeys },
      { count: unusedKeys },
      { count: activatedKeys },
      { count: revokedKeys },
      { count: totalDevices },
      { data: activeSessions },
      { data: recentLogs },
    ] = await Promise.all([
      supabase.from('activation_keys').select('id', { count: 'exact', head: true }),
      supabase.from('activation_keys').select('id', { count: 'exact', head: true }).eq('status', 'UNUSED'),
      supabase.from('activation_keys').select('id', { count: 'exact', head: true }).eq('status', 'ACTIVATED'),
      supabase.from('activation_keys').select('id', { count: 'exact', head: true }).eq('status', 'REVOKED'),
      supabase.from('devices').select('id', { count: 'exact', head: true }),
      supabase
        .from('sessions')
        .select(
          `
          id,
          created_at,
          expires_at,
          last_seen_at,
          devices:device_id ( id, device_label ),
          activation_keys:activation_key_id ( id, key_hint )
        `
        )
        .is('revoked_at', null)
        .gt('expires_at', nowIso)
        .order('last_seen_at', { ascending: false })
        .limit(100),
      supabase
        .from('admin_audit_logs')
        .select('id, action, target_id, metadata, created_at')
        .order('created_at', { ascending: false })
        .limit(30),
    ]);

    const sessions = (activeSessions ?? []).map((s) => {
      const dev = Array.isArray(s.devices) ? s.devices[0] : s.devices;
      const key = Array.isArray(s.activation_keys) ? s.activation_keys[0] : s.activation_keys;
      return {
        id: s.id,
        createdAt: s.created_at,
        expiresAt: s.expires_at,
        lastSeenAt: s.last_seen_at,
        deviceLabel: dev?.device_label ?? 'Устройство',
        keyHint: key?.key_hint ?? '—',
      };
    });

    json(res, 200, {
      stats: {
        totalKeys: totalKeys ?? 0,
        unusedKeys: unusedKeys ?? 0,
        activatedKeys: activatedKeys ?? 0,
        revokedKeys: revokedKeys ?? 0,
        totalDevices: totalDevices ?? 0,
        activeSessions: sessions.length,
      },
      sessions,
      auditLogs: recentLogs ?? [],
    });
  } catch {
    json(res, 500, { error: 'INTERNAL_ERROR', message: 'Ошибка загрузки статистики.' });
  }
}
