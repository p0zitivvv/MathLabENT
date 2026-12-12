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
import { getSupabaseAdmin, logServerError } from '../../_lib/supabase.js';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PASSWORD_MIN_LENGTH = 8;
const PASSWORD_MAX_LENGTH = 128;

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
  const ipLimit = await checkRateLimit(`userreg:ip:${ip}`, 6, 600, 1800);
  if (ipLimit.error) {
    logServerError('user_register.rate_limit', ipLimit.error);
    fail(res, 503, 'DATABASE_ERROR', 'Сервис временно недоступен. Повторите попытку позже.');
    return;
  }
  if (!ipLimit.allowed) {
    fail(res, 429, 'RATE_LIMITED', 'Слишком много попыток регистрации. Повторите позже.');
    return;
  }

  const parsed = parseJsonBodyStrict<{
    email?: unknown;
    password?: unknown;
    passwordConfirm?: unknown;
    acceptedTerms?: unknown;
  }>(req);

  if (!parsed.ok) {
    fail(res, 400, 'VALIDATION_ERROR', 'Некорректный JSON в теле запроса.');
    return;
  }

  const body = parsed.value;
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  const passwordConfirm = typeof body.passwordConfirm === 'string' ? body.passwordConfirm : '';
  const acceptedTerms = body.acceptedTerms === true;

  if (!EMAIL_PATTERN.test(email) || email.length > 254) {
    fail(res, 400, 'VALIDATION_ERROR', 'Введите корректный email.');
    return;
  }
  if (password.length < PASSWORD_MIN_LENGTH || password.length > PASSWORD_MAX_LENGTH) {
    fail(
      res,
      400,
      'VALIDATION_ERROR',
      `Пароль должен содержать от ${PASSWORD_MIN_LENGTH} до ${PASSWORD_MAX_LENGTH} символов.`
    );
    return;
  }
  if (password !== passwordConfirm) {
    fail(res, 400, 'VALIDATION_ERROR', 'Пароли не совпадают.');
    return;
  }
  if (!acceptedTerms) {
    fail(res, 400, 'VALIDATION_ERROR', 'Необходимо принять условия использования.');
    return;
  }

  try {
    const supabase = getSupabaseAdmin();
    const { data: created, error: createError } = await supabase.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: {
        accepted_terms: true,
        accepted_terms_at: new Date().toISOString(),
      },
    });

    if (createError || !created.user) {
      const message = (createError?.message ?? '').toLowerCase();
      const errorCode = typeof createError?.code === 'string' ? createError.code : '';
      if (
        createError?.status === 422 ||
        errorCode === 'email_exists' ||
        errorCode === 'user_already_exists' ||
        message.includes('already') ||
        message.includes('exists') ||
        message.includes('registered')
      ) {
        fail(
          res,
          409,
          'EMAIL_ALREADY_REGISTERED',
          'Аккаунт с таким email уже существует. Войдите или восстановите пароль.'
        );
        return;
      }
      logServerError('user_register.create_user', createError);
      fail(res, 503, 'DATABASE_ERROR', 'Не удалось создать аккаунт. Повторите попытку позже.');
      return;
    }

    const user = {
      id: created.user.id,
      email: (created.user.email ?? email).toLowerCase(),
    };

    await ensureUserProfile(user);

    const signIn = await signInWithPassword(email, password);
    if (!signIn.ok) {
      logServerError(
        'user_register.sign_in',
        new Error(`Sign-in after registration failed: ${signIn.code}`)
      );
      fail(
        res,
        500,
        'AUTH_ERROR',
        'Аккаунт создан, но автоматический вход не удался. Войдите вручную.'
      );
      return;
    }

    const access = await getActiveAccess(user.id);
    setAuthCookies(req, res, signIn.tokens);

    json(res, 201, {
      ok: true,
      user,
      access,
    });
  } catch (error) {
    logServerError('user_register.unexpected', error);
    fail(res, 500, 'DATABASE_ERROR', 'Внутренняя ошибка сервера. Повторите попытку позже.');
  }
}
