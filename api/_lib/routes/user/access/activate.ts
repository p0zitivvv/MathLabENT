import type { VercelRequest, VercelResponse } from '@vercel/node';
import {
  hashAccessKey,
  isValidAccessKeyFormat,
  normalizeAccessKey,
} from '../../../access-keys.js';
import {
  checkRateLimit,
  getClientIp,
  json,
  parseJsonBodyStrict,
  verifyOrigin,
} from '../../../http.js';
import { ensureUserProfile, requireAccountSession } from '../../../user-auth.js';
import { getSupabaseAdmin, logServerError } from '../../../supabase.js';

interface ActivationRow {
  ok?: unknown;
  error_code?: unknown;
  access_id?: unknown;
  access_expires_at?: unknown;
}

const ERROR_RESPONSES: Record<
  string,
  { status: number; error: string; message: string }
> = {
  INVALID_KEY: {
    status: 404,
    error: 'INVALID_KEY',
    message: 'Ключ не найден. Проверьте правильность ввода.',
  },
  KEY_ALREADY_ACTIVATED: {
    status: 409,
    error: 'KEY_ALREADY_ACTIVATED',
    message: 'Этот ключ уже был активирован ранее.',
  },
  KEY_REVOKED: {
    status: 403,
    error: 'KEY_REVOKED',
    message: 'Этот ключ отозван и не может быть активирован.',
  },
  KEY_EXPIRED: {
    status: 410,
    error: 'KEY_EXPIRED',
    message: 'Срок действия этого ключа истёк.',
  },
  UNAUTHORIZED: {
    status: 401,
    error: 'UNAUTHORIZED',
    message: 'Войдите в аккаунт, чтобы активировать ключ.',
  },
};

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

  const ip = getClientIp(req);
  const ipLimit = await checkRateLimit(`accessact:ip:${ip}`, 12, 300, 900);
  if (ipLimit.error) {
    logServerError('access_activate.rate_limit', ipLimit.error);
    fail(res, 503, 'DATABASE_ERROR', 'Сервис временно недоступен. Повторите попытку позже.');
    return;
  }
  if (!ipLimit.allowed) {
    fail(res, 429, 'RATE_LIMITED', 'Слишком много попыток активации. Повторите позже.');
    return;
  }

  const parsed = parseJsonBodyStrict<{ key?: unknown }>(req);
  if (!parsed.ok) {
    fail(res, 400, 'INVALID_KEY', 'Некорректный запрос активации.');
    return;
  }

  const rawKey = typeof parsed.value.key === 'string' ? parsed.value.key : '';
  const normalizedKey = normalizeAccessKey(rawKey);
  if (normalizedKey.startsWith('MLENT-')) {
    fail(
      res,
      400,
      'LEGACY_KEY',
      'Это legacy-ключ устройства. Он активируется на странице /activate, а не в аккаунте.'
    );
    return;
  }
  if (!isValidAccessKeyFormat(normalizedKey)) {
    fail(res, 400, 'INVALID_KEY', 'Неверный формат ключа. Используйте формат ML-XXXX-XXXX-XXXX.');
    return;
  }

  try {
    const account = await requireAccountSession(req, res);
    if (!account) {
      fail(res, 401, 'UNAUTHORIZED', 'Войдите в аккаунт, чтобы активировать ключ.');
      return;
    }

    const keyHash = hashAccessKey(normalizedKey);
    const keyLimit = await checkRateLimit(`accessact:key:${keyHash.slice(0, 16)}`, 8, 300, 900);
    if (keyLimit.error) {
      logServerError('access_activate.key_rate_limit', keyLimit.error);
      fail(res, 503, 'DATABASE_ERROR', 'Сервис временно недоступен. Повторите попытку позже.');
      return;
    }
    if (!keyLimit.allowed) {
      fail(res, 429, 'RATE_LIMITED', 'Слишком много попыток для этого ключа. Повторите позже.');
      return;
    }

    const profileReady = await ensureUserProfile(account.user);
    if (!profileReady) {
      fail(res, 500, 'DATABASE_ERROR', 'Не удалось проверить аккаунт. Повторите попытку позже.');
      return;
    }

    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase.rpc('activate_access_key', {
      p_key_hash: keyHash,
      p_user_id: account.user.id,
    });

    if (error) {
      logServerError('access_activate.rpc', error);
      fail(res, 500, 'DATABASE_ERROR', 'Не удалось активировать ключ. Повторите попытку позже.');
      return;
    }

    const rows = Array.isArray(data) ? data : data ? [data] : [];
    const row = rows[0] as ActivationRow | undefined;

    if (!row || row.ok !== true) {
      const code = typeof row?.error_code === 'string' ? row.error_code : 'DATABASE_ERROR';
      const known = ERROR_RESPONSES[code];
      if (known) {
        fail(res, known.status, known.error, known.message);
        return;
      }
      logServerError(
        'access_activate.rpc_result',
        new Error(`Unexpected activation result: ${code}`)
      );
      fail(res, 500, 'DATABASE_ERROR', 'Не удалось активировать ключ. Повторите попытку позже.');
      return;
    }

    json(res, 200, {
      ok: true,
      message: 'Доступ успешно активирован.',
      access: {
        active: true,
        activatedAt: new Date().toISOString(),
        expiresAt:
          typeof row.access_expires_at === 'string' ? row.access_expires_at : null,
      },
    });
  } catch (error) {
    logServerError('access_activate.unexpected', error);
    fail(res, 500, 'DATABASE_ERROR', 'Внутренняя ошибка сервера. Повторите попытку позже.');
  }
}
