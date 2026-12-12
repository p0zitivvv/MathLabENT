import type { VercelRequest, VercelResponse } from '@vercel/node';
import {
  ensureUserProfile,
  getActiveAccess,
  setAuthCookies,
  signInWithPassword,
} from '../../_lib/user-auth.js';
import {
  checkRateLimit,
  getClientIp,
  json,
  parseJsonBodyStrict,
  verifyOrigin,
} from '../../_lib/http.js';
import { logServerError } from '../../_lib/supabase.js';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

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
  const ipLimit = await checkRateLimit(`userlogin:ip:${ip}`, 15, 600, 1200);
  if (ipLimit.error) {
    logServerError('user_login.rate_limit', ipLimit.error);
    fail(res, 503, 'DATABASE_ERROR', 'Сервис временно недоступен. Повторите попытку позже.');
    return;
  }
  if (!ipLimit.allowed) {
    fail(res, 429, 'RATE_LIMITED', 'Слишком много попыток входа. Повторите позже.');
    return;
  }

  const parsed = parseJsonBodyStrict<{ email?: unknown; password?: unknown }>(req);
  if (!parsed.ok) {
    fail(res, 400, 'VALIDATION_ERROR', 'Некорректный JSON в теле запроса.');
    return;
  }

  const email = typeof parsed.value.email === 'string' ? parsed.value.email.trim().toLowerCase() : '';
  const password = typeof parsed.value.password === 'string' ? parsed.value.password : '';

  if (!EMAIL_PATTERN.test(email) || !password) {
    fail(res, 400, 'VALIDATION_ERROR', 'Введите email и пароль.');
    return;
  }
  if (password.length > 256) {
    fail(res, 400, 'VALIDATION_ERROR', 'Слишком длинный пароль.');
    return;
  }

  try {
    const signIn = await signInWithPassword(email, password);
    if (!signIn.ok) {
      fail(res, signIn.status, signIn.code, signIn.message);
      return;
    }

    const user = signIn.tokens.user;
    await ensureUserProfile(user);
    const access = await getActiveAccess(user.id);
    setAuthCookies(req, res, signIn.tokens);

    json(res, 200, {
      ok: true,
      user,
      access,
    });
  } catch (error) {
    logServerError('user_login.unexpected', error);
    fail(res, 500, 'DATABASE_ERROR', 'Внутренняя ошибка сервера. Повторите попытку позже.');
  }
}
