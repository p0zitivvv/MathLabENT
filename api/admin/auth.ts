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
  parseJsonBody,
  verifyOrigin,
} from '../_lib/http.js';
import { getSupabaseAdmin } from '../_lib/supabase.js';

function timingSafeEqualStr(a: string, b: string): boolean {
  const ba = Buffer.from(a, 'utf8');
  const bb = Buffer.from(b, 'utf8');
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  const supabase = getSupabaseAdmin();

  if (req.method === 'GET') {
    try {
      const { count } = await supabase
        .from('admin_users')
        .select('id', { count: 'exact', head: true });
      const needsBootstrap = (count ?? 0) === 0;

      const admin = await requireAdminSession(req);
      if (!admin) {
        json(res, 200, { authenticated: false, needsBootstrap });
        return;
      }

      json(res, 200, {
        authenticated: true,
        username: admin.username,
        role: admin.role,
        expiresAt: admin.expiresAt,
        needsBootstrap: false,
      });
      return;
    } catch {
      json(res, 500, { error: 'INTERNAL_ERROR' });
      return;
    }
  }

  if (req.method === 'DELETE') {
    if (!verifyOrigin(req)) {
      json(res, 403, { error: 'FORBIDDEN_ORIGIN' });
      return;
    }
    const cookies = parseCookies(req);
    const token = cookies[ADMIN_SESSION_COOKIE];
    if (token) {
      await supabase
        .from('admin_sessions')
        .update({ revoked_at: new Date().toISOString() })
        .eq('token_hash', hashSessionToken(token))
        .is('revoked_at', null);
    }
    clearCookie(req, res, ADMIN_SESSION_COOKIE);
    json(res, 200, { ok: true });
    return;
  }

  if (req.method !== 'POST') {
    json(res, 405, { error: 'METHOD_NOT_ALLOWED' });
    return;
  }

  if (!verifyOrigin(req)) {
    json(res, 403, { error: 'FORBIDDEN_ORIGIN' });
    return;
  }

  const ip = getClientIp(req);
  const ipLimit = await checkRateLimit(`admin:ip:${ip}`, 10, 600, 1200);
  if (!ipLimit.allowed) {
    json(res, 429, {
      error: 'RATE_LIMITED',
      message: 'Слишком много попыток входа. Повторите позже.',
    });
    return;
  }

  const body = parseJsonBody<{
    action?: string;
    username?: string;
    password?: string;
    bootstrapSecret?: string;
  }>(req);

  const username = typeof body.username === 'string' ? body.username.trim() : '';
  const password = typeof body.password === 'string' ? body.password : '';

  if (body.action === 'bootstrap') {
    const { adminBootstrapSecret } = getServerEnv();
    const provided = typeof body.bootstrapSecret === 'string' ? body.bootstrapSecret.trim() : '';

    if (!adminBootstrapSecret) {
      json(res, 403, {
        error: 'BOOTSTRAP_DISABLED',
        message: 'ADMIN_BOOTSTRAP_SECRET не настроен на сервере.',
      });
      return;
    }

    if (!provided || !timingSafeEqualStr(provided, adminBootstrapSecret)) {
      json(res, 403, { error: 'INVALID_BOOTSTRAP_SECRET', message: 'Неверный секрет инициализации.' });
      return;
    }

    if (username.length < 3 || password.length < 10) {
      json(res, 400, {
        error: 'VALIDATION_ERROR',
        message: 'Логин от 3 символов, пароль не менее 10 символов.',
      });
      return;
    }

    const { count } = await supabase
      .from('admin_users')
      .select('id', { count: 'exact', head: true });

    if ((count ?? 0) > 0) {
      json(res, 409, {
        error: 'ALREADY_BOOTSTRAPPED',
        message: 'Администратор уже создан. Используйте обычный вход.',
      });
      return;
    }

    const { data: created, error: insErr } = await supabase
      .from('admin_users')
      .insert({
        username,
        password_hash: hashAdminPassword(password),
        role: 'superadmin',
      })
      .select('id, username, role')
      .single();

    if (insErr || !created) {
      json(res, 500, { error: 'INTERNAL_ERROR', message: 'Не удалось создать администратора.' });
      return;
    }

    const { expiresAt } = await createAdminSession(req, res, created.id);
    await logAdminAction(created.id, 'ADMIN_BOOTSTRAP', created.id, { username: created.username });
    json(res, 200, { ok: true, username: created.username, role: created.role, expiresAt });
    return;
  }

  // Standard Admin Login
  if (!username || !password) {
    json(res, 400, { error: 'VALIDATION_ERROR', message: 'Введите логин и пароль.' });
    return;
  }

  const { data: adminUser, error } = await supabase
    .from('admin_users')
    .select('id, username, password_hash, role')
    .eq('username', username)
    .maybeSingle();

  if (error || !adminUser || !verifyAdminPassword(password, adminUser.password_hash)) {
    json(res, 401, { error: 'INVALID_CREDENTIALS', message: 'Неверный логин или пароль.' });
    return;
  }

  const { expiresAt } = await createAdminSession(req, res, adminUser.id);
  await logAdminAction(adminUser.id, 'ADMIN_LOGIN', adminUser.id);
  json(res, 200, { ok: true, username: adminUser.username, role: adminUser.role, expiresAt });
}
