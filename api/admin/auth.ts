import crypto from 'node:crypto';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { createAdminSession, logAdminAction, requireAdminSession } from '../_lib/auth.js';
import { hashAdminPassword, hashSessionToken, verifyAdminPassword } from '../_lib/crypto.js';
import { getServerEnv } from '../_lib/env.js';
import {
  ADMIN_SESSION_COOKIE,
  checkRateLimit,
  clearCookie,
  getClientIp,
  json,
  parseCookies,
  parseJsonBodyStrict,
  verifyOrigin,
} from '../_lib/http.js';
import {
  classifySupabaseError,
  getSupabaseAdmin,
  logServerError,
} from '../_lib/supabase.js';

const USERNAME_MIN_LENGTH = 3;
const USERNAME_MAX_LENGTH = 64;
const PASSWORD_MIN_LENGTH = 10;
const PASSWORD_MAX_LENGTH = 256;
const USERNAME_PATTERN = /^[\p{L}\p{N}._-]+$/u;

const SUPABASE_ERROR_MESSAGES: Record<string, { status: number; error: string; message: string }> = {
  SUPABASE_AUTH_FAILED: {
    status: 503,
    error: 'SUPABASE_AUTH_FAILED',
    message: 'Сервер не может авторизоваться в Supabase. Проверьте SUPABASE_SECRET_KEY.',
  },
  DATABASE_TABLE_NOT_FOUND: {
    status: 503,
    error: 'DATABASE_TABLE_NOT_FOUND',
    message: 'В базе данных отсутствует необходимая таблица. Примените SQL-миграции Supabase.',
  },
  DATABASE_PERMISSION_DENIED: {
    status: 503,
    error: 'DATABASE_PERMISSION_DENIED',
    message:
      'У серверного ключа Supabase нет прав доступа к таблицам. Примените supabase/migrations/002_fix_service_role_grants_and_bootstrap.sql.',
  },
  DATABASE_MIGRATION_REQUIRED: {
    status: 503,
    error: 'DATABASE_MIGRATION_REQUIRED',
    message:
      'Не применена миграция базы данных. Примените supabase/migrations/002_fix_service_role_grants_and_bootstrap.sql.',
  },
  SUPABASE_UNAVAILABLE: {
    status: 503,
    error: 'SUPABASE_UNAVAILABLE',
    message: 'База данных временно недоступна. Повторите попытку позже.',
  },
};

function timingSafeEqualStr(a: string, b: string): boolean {
  const ha = crypto.createHash('sha256').update(a, 'utf8').digest();
  const hb = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(ha, hb);
}

function fail(res: VercelResponse, status: number, error: string, message: string): void {
  json(res, status, { error, message });
}

function failFromSupabase(
  res: VercelResponse,
  stage: string,
  cause: unknown,
  fallbackMessage: string
): void {
  const info = classifySupabaseError(cause);
  logServerError(stage, cause);
  const known = SUPABASE_ERROR_MESSAGES[info.kind];
  if (known) {
    fail(res, known.status, known.error, known.message);
    return;
  }
  fail(res, 500, 'INTERNAL_ERROR', fallbackMessage);
}

function logUnexpected(stage: string, error: unknown): void {
  if (error instanceof Error && error.message.startsWith('Missing required environment variable')) {
    logServerError(stage, error, { reason: 'missing_environment_variable' });
    return;
  }
  logServerError(stage, error);
}

async function hasAnyAdmin(supabase: ReturnType<typeof getSupabaseAdmin>): Promise<{
  ok: true;
  hasAdmins: boolean;
} | {
  ok: false;
  error: unknown;
}> {
  const { data, error } = await supabase.from('admin_users').select('id').limit(1);
  if (error) return { ok: false, error };
  return { ok: true, hasAdmins: Array.isArray(data) && data.length > 0 };
}

function validateBootstrapInput(
  username: string,
  password: string
): { ok: true } | { ok: false; message: string } {
  if (username.length < USERNAME_MIN_LENGTH || username.length > USERNAME_MAX_LENGTH) {
    return {
      ok: false,
      message: `Логин должен содержать от ${USERNAME_MIN_LENGTH} до ${USERNAME_MAX_LENGTH} символов.`,
    };
  }
  if (!USERNAME_PATTERN.test(username)) {
    return {
      ok: false,
      message: 'Логин может содержать только буквы, цифры, точку, дефис и подчёркивание.',
    };
  }
  if (password.length < PASSWORD_MIN_LENGTH) {
    return { ok: false, message: `Пароль должен содержать не менее ${PASSWORD_MIN_LENGTH} символов.` };
  }
  if (password.length > PASSWORD_MAX_LENGTH) {
    return { ok: false, message: `Пароль должен содержать не более ${PASSWORD_MAX_LENGTH} символов.` };
  }
  return { ok: true };
}

async function handleBootstrap(
  req: VercelRequest,
  res: VercelResponse,
  username: string,
  password: string,
  rawBootstrapSecret: unknown
): Promise<void> {
  const { adminBootstrapSecret } = getServerEnv();
  const provided =
    typeof rawBootstrapSecret === 'string' ? rawBootstrapSecret.trim() : '';

  if (!adminBootstrapSecret) {
    fail(
      res,
      503,
      'BOOTSTRAP_DISABLED',
      'Инициализация администратора отключена: ADMIN_BOOTSTRAP_SECRET не настроен на сервере.'
    );
    return;
  }

  if (!provided || !timingSafeEqualStr(provided, adminBootstrapSecret)) {
    fail(res, 403, 'BOOTSTRAP_SECRET_INVALID', 'Неверный секрет инициализации.');
    return;
  }

  const validation = validateBootstrapInput(username, password);
  if (!validation.ok) {
    fail(res, 400, 'VALIDATION_ERROR', validation.message);
    return;
  }

  const supabase = getSupabaseAdmin();
  const passwordHash = hashAdminPassword(password);

  const { data, error } = await supabase.rpc('bootstrap_first_admin', {
    p_username: username,
    p_password_hash: passwordHash,
  });

  if (error) {
    failFromSupabase(
      res,
      'admin_auth.bootstrap_rpc',
      error,
      'Не удалось создать администратора.'
    );
    return;
  }

  const rows = Array.isArray(data) ? data : data ? [data] : [];
  const row = rows[0] as
    | { ok?: unknown; error_code?: unknown; admin_id?: unknown }
    | undefined;

  if (!row || typeof row !== 'object') {
    logServerError(
      'admin_auth.bootstrap_rpc',
      new Error('Unexpected bootstrap_first_admin response'),
      { reason: 'empty_rpc_result' }
    );
    fail(res, 500, 'ADMIN_CREATION_FAILED', 'Не удалось создать администратора.');
    return;
  }

  if (row.ok !== true) {
    switch (row.error_code) {
      case 'ALREADY_BOOTSTRAPPED':
        fail(
          res,
          409,
          'ADMIN_ALREADY_EXISTS',
          'Администратор уже создан. Войдите с логином и паролем.'
        );
        return;
      case 'INVALID_USERNAME':
        fail(res, 400, 'VALIDATION_ERROR', 'Некорректный логин администратора.');
        return;
      case 'INVALID_PASSWORD_HASH':
        logServerError(
          'admin_auth.bootstrap_rpc',
          new Error('bootstrap_first_admin rejected the password hash'),
          { reason: 'invalid_password_hash' }
        );
        fail(res, 500, 'ADMIN_CREATION_FAILED', 'Не удалось создать администратора.');
        return;
      default:
        logServerError(
          'admin_auth.bootstrap_rpc',
          new Error(`bootstrap_first_admin returned ${String(row.error_code)}`),
          { reason: 'unexpected_error_code' }
        );
        fail(res, 500, 'ADMIN_CREATION_FAILED', 'Не удалось создать администратора.');
        return;
    }
  }

  const adminId = typeof row.admin_id === 'string' ? row.admin_id : '';
  if (!adminId) {
    logServerError(
      'admin_auth.bootstrap_rpc',
      new Error('bootstrap_first_admin returned success without admin_id'),
      { reason: 'missing_admin_id' }
    );
    fail(res, 500, 'ADMIN_CREATION_FAILED', 'Не удалось создать администратора.');
    return;
  }

  try {
    const { expiresAt } = await createAdminSession(req, res, adminId);
    await logAdminAction(adminId, 'ADMIN_BOOTSTRAP', adminId, {
      role: 'superadmin',
    });
    json(res, 200, {
      ok: true,
      username,
      role: 'superadmin',
      expiresAt,
    });
  } catch (sessionError) {
    logServerError('admin_auth.bootstrap_session', sessionError, {
      reason: 'admin_created_session_failed',
    });
    fail(
      res,
      500,
      'ADMIN_SESSION_FAILED',
      'Администратор создан, но сессия не открылась. Войдите с логином и паролем.'
    );
  }
}

async function handleLogin(
  req: VercelRequest,
  res: VercelResponse,
  username: string,
  password: string
): Promise<void> {
  if (!username || !password) {
    fail(res, 400, 'VALIDATION_ERROR', 'Введите логин и пароль.');
    return;
  }
  if (username.length > USERNAME_MAX_LENGTH || password.length > PASSWORD_MAX_LENGTH) {
    fail(res, 400, 'VALIDATION_ERROR', 'Слишком длинный логин или пароль.');
    return;
  }

  const supabase = getSupabaseAdmin();
  const { data: adminUser, error } = await supabase
    .from('admin_users')
    .select('id, username, password_hash, role')
    .eq('username', username)
    .maybeSingle();

  if (error) {
    failFromSupabase(
      res,
      'admin_auth.login_lookup',
      error,
      'Не удалось проверить учётные данные.'
    );
    return;
  }

  if (
    !adminUser ||
    typeof adminUser.password_hash !== 'string' ||
    !verifyAdminPassword(password, adminUser.password_hash)
  ) {
    fail(res, 401, 'INVALID_CREDENTIALS', 'Неверный логин или пароль.');
    return;
  }

  try {
    const { expiresAt } = await createAdminSession(req, res, adminUser.id);
    await logAdminAction(adminUser.id, 'ADMIN_LOGIN', adminUser.id);
    json(res, 200, {
      ok: true,
      username: adminUser.username,
      role: adminUser.role,
      expiresAt,
    });
  } catch (sessionError) {
    logServerError('admin_auth.login_session', sessionError);
    fail(res, 500, 'SESSION_CREATION_FAILED', 'Не удалось открыть сессию. Повторите попытку.');
  }
}

async function handleGet(req: VercelRequest, res: VercelResponse): Promise<void> {
  const supabase = getSupabaseAdmin();
  const admins = await hasAnyAdmin(supabase);
  if (!admins.ok) {
    failFromSupabase(
      res,
      'admin_auth.get_admin_count',
      admins.error,
      'Не удалось проверить состояние администраторов.'
    );
    return;
  }

  const admin = await requireAdminSession(req);
  if (!admin) {
    json(res, 200, { authenticated: false, needsBootstrap: !admins.hasAdmins });
    return;
  }

  json(res, 200, {
    authenticated: true,
    username: admin.username,
    role: admin.role,
    expiresAt: admin.expiresAt,
    needsBootstrap: false,
  });
}

async function handleDelete(req: VercelRequest, res: VercelResponse): Promise<void> {
  if (!verifyOrigin(req)) {
    fail(res, 403, 'FORBIDDEN_ORIGIN', 'Запрос отклонён: недопустимый источник.');
    return;
  }

  const supabase = getSupabaseAdmin();
  const cookies = parseCookies(req);
  const token = cookies[ADMIN_SESSION_COOKIE];
  if (token) {
    const { error } = await supabase
      .from('admin_sessions')
      .update({ revoked_at: new Date().toISOString() })
      .eq('token_hash', hashSessionToken(token))
      .is('revoked_at', null);
    if (error) {
      logServerError('admin_auth.logout', error);
    }
  }
  clearCookie(req, res, ADMIN_SESSION_COOKIE);
  json(res, 200, { ok: true });
}

async function handlePost(req: VercelRequest, res: VercelResponse): Promise<void> {
  if (!verifyOrigin(req)) {
    fail(res, 403, 'FORBIDDEN_ORIGIN', 'Запрос отклонён: недопустимый источник.');
    return;
  }

  const ip = getClientIp(req);
  const ipLimit = await checkRateLimit(`admin:ip:${ip}`, 10, 600, 1200);
  if (ipLimit.error) {
    const known = SUPABASE_ERROR_MESSAGES[ipLimit.error.kind];
    logServerError('admin_auth.rate_limit', ipLimit.error);
    if (known) {
      fail(res, known.status, known.error, known.message);
    } else {
      fail(res, 503, 'SERVICE_UNAVAILABLE', 'Сервис временно недоступен. Повторите попытку позже.');
    }
    return;
  }
  if (!ipLimit.allowed) {
    fail(
      res,
      429,
      'RATE_LIMITED',
      'Слишком много попыток входа. Повторите позже.'
    );
    return;
  }

  const parsed = parseJsonBodyStrict<{
    action?: string;
    username?: string;
    password?: string;
    bootstrapSecret?: string;
  }>(req);

  if (!parsed.ok) {
    fail(res, 400, 'INVALID_JSON', 'Некорректный JSON в теле запроса.');
    return;
  }

  const body = parsed.value;
  const username = typeof body.username === 'string' ? body.username.trim() : '';
  const password = typeof body.password === 'string' ? body.password : '';

  if (body.action === 'bootstrap') {
    await handleBootstrap(req, res, username, password, body.bootstrapSecret);
    return;
  }

  await handleLogin(req, res, username, password);
}

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  try {
    if (req.method === 'GET') {
      await handleGet(req, res);
      return;
    }

    if (req.method === 'DELETE') {
      await handleDelete(req, res);
      return;
    }

    if (req.method !== 'POST') {
      fail(res, 405, 'METHOD_NOT_ALLOWED', 'Метод не поддерживается.');
      return;
    }

    await handlePost(req, res);
  } catch (error) {
    logUnexpected('admin_auth.unhandled', error);
    const isMissingEnv =
      error instanceof Error &&
      error.message.startsWith('Missing required environment variable');
    if (isMissingEnv) {
      fail(
        res,
        503,
        'SERVER_CONFIG_ERROR',
        'Сервер настроен не полностью. Обратитесь к администратору.'
      );
      return;
    }
    fail(res, 500, 'INTERNAL_ERROR', 'Внутренняя ошибка сервера.');
  }
}
