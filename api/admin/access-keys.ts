import type { VercelRequest, VercelResponse } from '@vercel/node';
import {
  generateAccessKey,
  hashAccessKey,
  makeAccessKeyHint,
} from '../_lib/access-keys.js';
import { logAdminAction, requireAdminSession } from '../_lib/auth.js';
import { json, parseJsonBodyStrict, verifyOrigin } from '../_lib/http.js';
import { getSupabaseAdmin, logServerError } from '../_lib/supabase.js';

interface AccessKeyRow {
  id: string;
  key_hint: string;
  status: string;
  created_at: string;
  activated_at: string | null;
  activated_by: string | null;
  expires_at: string | null;
  revoked_at: string | null;
  note: string | null;
}

interface UserAccessRow {
  access_key_id: string;
  user_id: string;
  status: string;
  activated_at: string | null;
  expires_at: string | null;
}

interface ActivationLogRow {
  id: string;
  user_id: string | null;
  access_key_id: string | null;
  action: string;
  created_at: string;
}

interface ProfileRow {
  id: string;
  email: string;
}

interface KeyHintRow {
  id: string;
  key_hint: string;
}

function fail(res: VercelResponse, status: number, error: string, message: string): void {
  json(res, status, { error, message });
}

async function loadAdminKeys(req: VercelRequest, res: VercelResponse): Promise<void> {
  const supabase = getSupabaseAdmin();
  const statusFilter =
    typeof req.query.status === 'string' ? req.query.status.trim().toLowerCase() : '';
  const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';

  try {
    const [totalRes, unusedRes, activatedRes, revokedRes] = await Promise.all([
      supabase.from('access_keys').select('id', { count: 'exact', head: true }),
      supabase
        .from('access_keys')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'unused'),
      supabase
        .from('access_keys')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'activated'),
      supabase
        .from('access_keys')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'revoked'),
    ]);

    let keysQuery = supabase
      .from('access_keys')
      .select(
        'id, key_hint, status, created_at, activated_at, activated_by, expires_at, revoked_at, note'
      )
      .order('created_at', { ascending: false })
      .limit(500);

    if (statusFilter === 'unused' || statusFilter === 'activated' || statusFilter === 'revoked') {
      keysQuery = keysQuery.eq('status', statusFilter);
    }

    const { data: keyData, error: keysError } = await keysQuery;
    if (keysError) {
      logServerError('admin_access_keys.list', keysError);
      fail(res, 500, 'DATABASE_ERROR', 'Не удалось загрузить ключи доступа.');
      return;
    }

    const keyRows = (keyData ?? []) as AccessKeyRow[];
    const keyIds = keyRows.map((row) => row.id);

    let accessRows: UserAccessRow[] = [];
    if (keyIds.length > 0) {
      const { data: accessData, error: accessError } = await supabase
        .from('user_access')
        .select('access_key_id, user_id, status, activated_at, expires_at')
        .in('access_key_id', keyIds);
      if (accessError) {
        logServerError('admin_access_keys.access_list', accessError);
        fail(res, 500, 'DATABASE_ERROR', 'Не удалось загрузить привязки ключей.');
        return;
      }
      accessRows = (accessData ?? []) as UserAccessRow[];
    }

    const { data: logData, error: logsError } = await supabase
      .from('activation_logs')
      .select('id, user_id, access_key_id, action, created_at')
      .order('created_at', { ascending: false })
      .limit(100);

    if (logsError) {
      logServerError('admin_access_keys.logs', logsError);
      fail(res, 500, 'DATABASE_ERROR', 'Не удалось загрузить историю активаций.');
      return;
    }
    const logRows = (logData ?? []) as ActivationLogRow[];

    const accessByKey = new Map<string, UserAccessRow>();
    for (const row of accessRows) accessByKey.set(row.access_key_id, row);

    const profileIds = new Set<string>();
    for (const row of keyRows) if (row.activated_by) profileIds.add(row.activated_by);
    for (const row of accessRows) profileIds.add(row.user_id);
    for (const row of logRows) if (row.user_id) profileIds.add(row.user_id);

    const profileMap = new Map<string, string>();
    if (profileIds.size > 0) {
      const { data: profileData, error: profileError } = await supabase
        .from('user_profiles')
        .select('id, email')
        .in('id', Array.from(profileIds));
      if (profileError) {
        logServerError('admin_access_keys.profiles', profileError);
        fail(res, 500, 'DATABASE_ERROR', 'Не удалось загрузить аккаунты пользователей.');
        return;
      }
      for (const row of (profileData ?? []) as ProfileRow[]) {
        profileMap.set(row.id, row.email);
      }
    }

    const logKeyIds = Array.from(
      new Set(logRows.map((row) => row.access_key_id).filter((id): id is string => Boolean(id)))
    );
    const hintMap = new Map<string, string>();
    for (const row of keyRows) hintMap.set(row.id, row.key_hint);
    const missingHintIds = logKeyIds.filter((id) => !hintMap.has(id));
    if (missingHintIds.length > 0) {
      const { data: hintData, error: hintError } = await supabase
        .from('access_keys')
        .select('id, key_hint')
        .in('id', missingHintIds);
      if (hintError) {
        logServerError('admin_access_keys.log_hints', hintError);
      } else {
        for (const row of (hintData ?? []) as KeyHintRow[]) hintMap.set(row.id, row.key_hint);
      }
    }

    const mappedKeys = keyRows.map((row) => {
      const access = accessByKey.get(row.id) ?? null;
      const accountId = access?.user_id ?? row.activated_by ?? null;
      return {
        id: row.id,
        keyHint: row.key_hint,
        status: row.status,
        createdAt: row.created_at,
        activatedAt: row.activated_at,
        expiresAt: row.expires_at,
        revokedAt: row.revoked_at,
        note: row.note,
        access: access
          ? {
              status: access.status,
              activatedAt: access.activated_at,
              expiresAt: access.expires_at,
            }
          : null,
        account: accountId
          ? { id: accountId, email: profileMap.get(accountId) ?? null }
          : null,
      };
    });

    const filteredKeys = search
      ? mappedKeys.filter((row) => {
          const email = row.account?.email?.toLowerCase() ?? '';
          const note = (row.note ?? '').toLowerCase();
          return (
            row.keyHint.toLowerCase().includes(search) ||
            email.includes(search) ||
            note.includes(search)
          );
        })
      : mappedKeys;

    const logs = logRows.map((row) => ({
      id: row.id,
      action: row.action,
      createdAt: row.created_at,
      keyHint: row.access_key_id ? hintMap.get(row.access_key_id) ?? null : null,
      userEmail: row.user_id ? profileMap.get(row.user_id) ?? null : null,
    }));

    json(res, 200, {
      keys: filteredKeys,
      logs,
      stats: {
        totalKeys: totalRes.count ?? 0,
        unusedKeys: unusedRes.count ?? 0,
        activatedKeys: activatedRes.count ?? 0,
        revokedKeys: revokedRes.count ?? 0,
      },
    });
  } catch (error) {
    logServerError('admin_access_keys.unexpected', error);
    fail(res, 500, 'DATABASE_ERROR', 'Внутренняя ошибка сервера.');
  }
}

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  const admin = await requireAdminSession(req);
  if (!admin) {
    fail(res, 401, 'ADMIN_UNAUTHORIZED', 'Требуется вход администратора.');
    return;
  }

  if (req.method === 'GET') {
    await loadAdminKeys(req, res);
    return;
  }

  if (req.method === 'POST') {
    if (!verifyOrigin(req)) {
      fail(res, 403, 'FORBIDDEN_ORIGIN', 'Запрос отклонён: недопустимый источник.');
      return;
    }

    const parsed = parseJsonBodyStrict<{
      count?: unknown;
      note?: unknown;
      validityDays?: unknown;
    }>(req);
    if (!parsed.ok) {
      fail(res, 400, 'VALIDATION_ERROR', 'Некорректный JSON в теле запроса.');
      return;
    }

    const body = parsed.value;
    const rawCount = typeof body.count === 'number' ? Math.floor(body.count) : 1;
    const count = Math.min(50, Math.max(1, rawCount));
    const note = typeof body.note === 'string' ? body.note.trim().slice(0, 80) : null;
    const rawDays = typeof body.validityDays === 'number' ? Math.floor(body.validityDays) : 0;
    const validityDays = Math.min(3650, Math.max(0, rawDays));

    const expiresAt =
      validityDays > 0
        ? new Date(Date.now() + validityDays * 24 * 60 * 60 * 1000).toISOString()
        : null;

    try {
      const generatedPlainKeys: string[] = [];
      const rowsToInsert = Array.from({ length: count }, () => {
        const plainKey = generateAccessKey();
        generatedPlainKeys.push(plainKey);
        return {
          key_hash: hashAccessKey(plainKey),
          key_hint: makeAccessKeyHint(plainKey),
          status: 'unused',
          expires_at: expiresAt,
          created_by: admin.adminUserId,
          note,
        };
      });

      const supabase = getSupabaseAdmin();
      const { data: inserted, error } = await supabase
        .from('access_keys')
        .insert(rowsToInsert)
        .select('id, key_hint, status, created_at, expires_at, note');

      if (error || !inserted) {
        logServerError('admin_access_keys.generate', error);
        fail(res, 500, 'DATABASE_ERROR', 'Не удалось сгенерировать ключи доступа.');
        return;
      }

      await logAdminAction(admin.adminUserId, 'GENERATE_ACCESS_KEYS', null, {
        count,
        validityDays: validityDays || null,
        hasNote: Boolean(note),
      });

      const createdKeys = inserted.map((row, index) => ({
        id: row.id,
        plainKey: generatedPlainKeys[index],
        keyHint: row.key_hint,
        status: row.status,
        createdAt: row.created_at,
        expiresAt: row.expires_at,
        note: row.note,
      }));

      json(res, 201, { keys: createdKeys });
    } catch (error) {
      logServerError('admin_access_keys.generate_unexpected', error);
      fail(res, 500, 'DATABASE_ERROR', 'Внутренняя ошибка сервера.');
    }
    return;
  }

  fail(res, 405, 'METHOD_NOT_ALLOWED', 'Метод не поддерживается.');
}
