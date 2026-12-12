import type { VercelRequest, VercelResponse } from '@vercel/node';
import { getServerEnv } from './env.js';
import { appendCookie, clearCookie, parseCookies } from './http.js';
import { getSupabaseAdmin, logServerError } from './supabase.js';

export const USER_ACCESS_COOKIE = 'ml_user_access';
export const USER_REFRESH_COOKIE = 'ml_user_refresh';

const ACCESS_COOKIE_MAX_AGE_FALLBACK = 60 * 60;
const REFRESH_COOKIE_MAX_AGE = 60 * 60 * 24 * 30;

export interface AuthUser {
  id: string;
  email: string;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  user: AuthUser;
}

export interface AccountSession {
  user: AuthUser;
  access: AccessState;
}

export interface AccessState {
  active: boolean;
  activatedAt: string | null;
  expiresAt: string | null;
}

export type AuthTokenResult =
  | { ok: true; tokens: AuthTokens }
  | { ok: false; status: number; code: string; message: string };

interface RawTokenResponse {
  access_token?: unknown;
  refresh_token?: unknown;
  expires_in?: unknown;
  user?: {
    id?: unknown;
    email?: unknown;
  };
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function parseTokenResponse(raw: unknown): AuthTokens | null {
  if (!raw || typeof raw !== 'object') return null;
  const body = raw as RawTokenResponse;
  const accessToken = asString(body.access_token);
  const refreshToken = asString(body.refresh_token);
  const userId = asString(body.user?.id);
  if (!accessToken || !refreshToken || !userId) return null;
  const expiresIn =
    typeof body.expires_in === 'number' && Number.isFinite(body.expires_in)
      ? Math.max(60, Math.floor(body.expires_in))
      : ACCESS_COOKIE_MAX_AGE_FALLBACK;
  return {
    accessToken,
    refreshToken,
    expiresIn,
    user: {
      id: userId,
      email: asString(body.user?.email).toLowerCase(),
    },
  };
}

async function requestAuthToken(
  grantType: 'password' | 'refresh_token',
  payload: Record<string, string>
): Promise<AuthTokenResult> {
  const { supabaseUrl, supabasePublishableKey } = getServerEnv();
  if (!supabasePublishableKey) {
    return {
      ok: false,
      status: 503,
      code: 'AUTH_NOT_CONFIGURED',
      message: 'Сервер не настроен для пользовательского входа. Обратитесь к администратору.',
    };
  }

  try {
    const res = await fetch(`${supabaseUrl}/auth/v1/token?grant_type=${grantType}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: supabasePublishableKey,
      },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      return {
        ok: false,
        status: 401,
        code: grantType === 'password' ? 'INVALID_CREDENTIALS' : 'INVALID_SESSION',
        message:
          grantType === 'password'
            ? 'Неверный email или пароль.'
            : 'Сессия истекла. Войдите снова.',
      };
    }

    const parsed = parseTokenResponse(await res.json());
    if (!parsed) {
      logServerError('user_auth.token_response', new Error('Unexpected token response'), {
        grantType,
      });
      return {
        ok: false,
        status: 503,
        code: 'AUTH_UNAVAILABLE',
        message: 'Сервис входа временно недоступен. Повторите попытку позже.',
      };
    }

    return { ok: true, tokens: parsed };
  } catch (error) {
    logServerError('user_auth.request_token', error, { grantType });
    return {
      ok: false,
      status: 503,
      code: 'AUTH_UNAVAILABLE',
      message: 'Сервис входа временно недоступен. Повторите попытку позже.',
    };
  }
}

export function signInWithPassword(email: string, password: string): Promise<AuthTokenResult> {
  return requestAuthToken('password', { email, password });
}

export function refreshAuthSession(refreshToken: string): Promise<AuthTokenResult> {
  return requestAuthToken('refresh_token', { refresh_token: refreshToken });
}

export function setAuthCookies(
  req: VercelRequest,
  res: VercelResponse,
  tokens: AuthTokens
): void {
  appendCookie(req, res, USER_ACCESS_COOKIE, tokens.accessToken, tokens.expiresIn);
  appendCookie(req, res, USER_REFRESH_COOKIE, tokens.refreshToken, REFRESH_COOKIE_MAX_AGE);
}

export function clearAuthCookies(req: VercelRequest, res: VercelResponse): void {
  clearCookie(req, res, USER_ACCESS_COOKIE);
  clearCookie(req, res, USER_REFRESH_COOKIE);
}

export async function getUserFromAccessToken(token: string): Promise<AuthUser | null> {
  if (!token || token.length < 20) return null;
  try {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase.auth.getUser(token);
    if (error || !data.user) return null;
    return {
      id: data.user.id,
      email: (data.user.email ?? '').toLowerCase(),
    };
  } catch (error) {
    logServerError('user_auth.get_user', error);
    return null;
  }
}

export async function ensureUserProfile(user: AuthUser): Promise<boolean> {
  try {
    const supabase = getSupabaseAdmin();
    const { error } = await supabase
      .from('user_profiles')
      .upsert({ id: user.id, email: user.email }, { onConflict: 'id' });
    if (error) {
      logServerError('user_auth.ensure_profile', error);
      return false;
    }
    return true;
  } catch (error) {
    logServerError('user_auth.ensure_profile.unexpected', error);
    return false;
  }
}

export async function getActiveAccess(userId: string): Promise<AccessState> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('user_access')
    .select('id, status, activated_at, expires_at')
    .eq('user_id', userId)
    .eq('status', 'active')
    .limit(50);

  if (error) throw error;

  const now = Date.now();
  const activeRow = (data ?? []).find((row) => {
    if (!row.expires_at) return true;
    const expiresMs = new Date(String(row.expires_at)).getTime();
    return Number.isFinite(expiresMs) && expiresMs > now;
  });

  if (!activeRow) {
    return { active: false, activatedAt: null, expiresAt: null };
  }

  return {
    active: true,
    activatedAt: activeRow.activated_at ? String(activeRow.activated_at) : null,
    expiresAt: activeRow.expires_at ? String(activeRow.expires_at) : null,
  };
}

export async function requireAccountSession(
  req: VercelRequest,
  res: VercelResponse
): Promise<{ user: AuthUser; access: AccessState } | null> {
  const cookies = parseCookies(req);
  const accessToken = cookies[USER_ACCESS_COOKIE];
  if (accessToken) {
    const user = await getUserFromAccessToken(accessToken);
    if (user) {
      return { user, access: await getActiveAccess(user.id) };
    }
  }

  const refreshToken = cookies[USER_REFRESH_COOKIE];
  if (!refreshToken) {
    if (accessToken) clearCookie(req, res, USER_ACCESS_COOKIE);
    return null;
  }

  const refreshed = await refreshAuthSession(refreshToken);
  if (!refreshed.ok) {
    clearAuthCookies(req, res);
    return null;
  }

  setAuthCookies(req, res, refreshed.tokens);
  return {
    user: refreshed.tokens.user,
    access: await getActiveAccess(refreshed.tokens.user.id),
  };
}

export async function revokeAuthSession(accessToken: string): Promise<void> {
  const { supabaseUrl, supabasePublishableKey } = getServerEnv();
  if (!accessToken || !supabasePublishableKey) return;
  try {
    await fetch(`${supabaseUrl}/auth/v1/logout`, {
      method: 'POST',
      headers: {
        apikey: supabasePublishableKey,
        Authorization: `Bearer ${accessToken}`,
      },
    });
  } catch (error) {
    logServerError('user_auth.logout', error);
  }
}
