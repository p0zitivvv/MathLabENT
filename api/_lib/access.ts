import type { VercelRequest, VercelResponse } from '@vercel/node';
import { requireUserSession as requireLegacySession } from './auth.js';
import { logServerError } from './supabase.js';
import { requireAccountSession } from './user-auth.js';

export type PlatformAccessResult =
  | { ok: true; source: 'account' | 'legacy'; userId: string | null }
  | { ok: false; status: number; error: string; message: string };

function databaseUnavailable(): PlatformAccessResult {
  return {
    ok: false,
    status: 503,
    error: 'DATABASE_ERROR',
    message: 'Сервис доступа временно недоступен. Повторите попытку позже.',
  };
}

export async function requirePlatformAccess(
  req: VercelRequest,
  res: VercelResponse
): Promise<PlatformAccessResult> {
  let account: Awaited<ReturnType<typeof requireAccountSession>>;
  try {
    account = await requireAccountSession(req, res);
  } catch (error) {
    logServerError('platform_access.account', error);
    return databaseUnavailable();
  }

  if (account?.access.active) {
    return { ok: true, source: 'account', userId: account.user.id };
  }

  let legacySession: Awaited<ReturnType<typeof requireLegacySession>>;
  try {
    legacySession = await requireLegacySession(req, res);
  } catch (error) {
    logServerError('platform_access.legacy', error);
    return databaseUnavailable();
  }

  if (legacySession) {
    return { ok: true, source: 'legacy', userId: null };
  }

  if (account) {
    return {
      ok: false,
      status: 403,
      error: 'ACCESS_NOT_FOUND',
      message: 'Доступ не найден. Активируйте ключ доступа.',
    };
  }

  return {
    ok: false,
    status: 401,
    error: 'UNAUTHORIZED',
    message: 'Требуется вход в аккаунт MathLabENT.',
  };
}
