import type { VercelRequest, VercelResponse } from '@vercel/node';
import { generateSessionToken, hashSessionToken } from './crypto.js';
import { ADMIN_SESSION_COOKIE, USER_SESSION_COOKIE, appendCookie, parseCookies } from './http.js';
import { getSupabaseAdmin, logServerError } from './supabase.js';

const USER_SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days
const USER_SESSION_SLIDE_THRESHOLD_MS = 1000 * 60 * 60 * 24 * 3; // refresh if < 3 days left
const ADMIN_SESSION_TTL_SECONDS = 60 * 60 * 8; // 8 hours

export interface AuthenticatedUserSession {
  sessionId: string;
  deviceId: string;
  activationKeyId: string;
  deviceLabel: string;
  expiresAt: string;
}

export interface AuthenticatedAdminSession {
  sessionId: string;
  adminUserId: string;
  username: string;
  role: string;
  expiresAt: string;
}

export async function createUserSession(
  req: VercelRequest,
  res: VercelResponse,
  deviceId: string,
  activationKeyId: string
): Promise<{ expiresAt: string }> {
  const supabase = getSupabaseAdmin();
  const token = generateSessionToken();
  const tokenHash = hashSessionToken(token);
  const expiresAt = new Date(Date.now() + USER_SESSION_TTL_SECONDS * 1000).toISOString();

  const { error } = await supabase.from('sessions').insert({
    device_id: deviceId,
    activation_key_id: activationKeyId,
    token_hash: tokenHash,
    expires_at: expiresAt,
  });

  if (error) {
    logServerError('create_user_session.insert', error);
    throw new Error('Failed to create user session');
  }

  appendCookie(req, res, USER_SESSION_COOKIE, token, USER_SESSION_TTL_SECONDS);
  return { expiresAt };
}

export async function requireUserSession(
  req: VercelRequest,
  res?: VercelResponse
): Promise<AuthenticatedUserSession | null> {
  const cookies = parseCookies(req);
  const token = cookies[USER_SESSION_COOKIE];
  if (!token || token.length < 20) return null;

  const supabase = getSupabaseAdmin();
  const tokenHash = hashSessionToken(token);

  const { data: session, error } = await supabase
    .from('sessions')
    .select(
      `
      id,
      device_id,
      activation_key_id,
      expires_at,
      revoked_at,
      devices:device_id ( id, device_label ),
      activation_keys:activation_key_id ( id, status, device_id )
    `
    )
    .eq('token_hash', tokenHash)
    .is('revoked_at', null)
    .maybeSingle();

  if (error) {
    logServerError('require_user_session.select', error);
    return null;
  }
  if (!session) return null;

  const now = Date.now();
  const expMs = new Date(session.expires_at).getTime();
  if (!Number.isFinite(expMs) || expMs <= now) {
    return null;
  }

  const keyRow = Array.isArray(session.activation_keys)
    ? session.activation_keys[0]
    : session.activation_keys;
  const deviceRow = Array.isArray(session.devices) ? session.devices[0] : session.devices;

  if (!keyRow || !deviceRow) return null;
  if (keyRow.status !== 'ACTIVATED') return null;
  if (keyRow.device_id !== session.device_id) return null;

  let currentExpiresAt = session.expires_at;

  // Rolling extension if session is valid and nearing expiry
  if (expMs - now < USER_SESSION_SLIDE_THRESHOLD_MS) {
    const nextExp = new Date(now + USER_SESSION_TTL_SECONDS * 1000).toISOString();
    await supabase
      .from('sessions')
      .update({ expires_at: nextExp, last_seen_at: new Date(now).toISOString() })
      .eq('id', session.id);
    currentExpiresAt = nextExp;
    if (res) {
      appendCookie(req, res, USER_SESSION_COOKIE, token, USER_SESSION_TTL_SECONDS);
    }
  } else {
    // Update last_seen_at asynchronously/lightweight
    await supabase
      .from('sessions')
      .update({ last_seen_at: new Date(now).toISOString() })
      .eq('id', session.id);
  }

  return {
    sessionId: session.id,
    deviceId: session.device_id,
    activationKeyId: session.activation_key_id,
    deviceLabel: deviceRow.device_label,
    expiresAt: currentExpiresAt,
  };
}

export async function createAdminSession(
  req: VercelRequest,
  res: VercelResponse,
  adminUserId: string
): Promise<{ expiresAt: string }> {
  const supabase = getSupabaseAdmin();
  const token = generateSessionToken();
  const tokenHash = hashSessionToken(token);
  const expiresAt = new Date(Date.now() + ADMIN_SESSION_TTL_SECONDS * 1000).toISOString();

  const { error } = await supabase.from('admin_sessions').insert({
    admin_user_id: adminUserId,
    token_hash: tokenHash,
    expires_at: expiresAt,
  });

  if (error) {
    logServerError('create_admin_session.insert', error);
    throw new Error('Failed to create admin session');
  }

  appendCookie(req, res, ADMIN_SESSION_COOKIE, token, ADMIN_SESSION_TTL_SECONDS);
  return { expiresAt };
}

export async function requireAdminSession(
  req: VercelRequest
): Promise<AuthenticatedAdminSession | null> {
  const cookies = parseCookies(req);
  const token = cookies[ADMIN_SESSION_COOKIE];
  if (!token || token.length < 20) return null;

  const supabase = getSupabaseAdmin();
  const tokenHash = hashSessionToken(token);

  const { data: session, error } = await supabase
    .from('admin_sessions')
    .select(
      `
      id,
      admin_user_id,
      expires_at,
      revoked_at,
      admin_users:admin_user_id ( id, username, role )
    `
    )
    .eq('token_hash', tokenHash)
    .is('revoked_at', null)
    .maybeSingle();

  if (error) {
    logServerError('require_admin_session.select', error);
    return null;
  }
  if (!session) return null;
  if (new Date(session.expires_at).getTime() <= Date.now()) return null;

  const adminUser = Array.isArray(session.admin_users)
    ? session.admin_users[0]
    : session.admin_users;
  if (!adminUser) return null;

  return {
    sessionId: session.id,
    adminUserId: adminUser.id,
    username: adminUser.username,
    role: adminUser.role,
    expiresAt: session.expires_at,
  };
}

export async function logAdminAction(
  adminUserId: string | null,
  action: string,
  targetId: string | null = null,
  metadata: Record<string, unknown> = {}
): Promise<void> {
  try {
    const supabase = getSupabaseAdmin();
    const { error } = await supabase.from('admin_audit_logs').insert({
      admin_user_id: adminUserId,
      action,
      target_id: targetId,
      metadata,
    });
    if (error) {
      logServerError('log_admin_action.insert', error, { action });
    }
  } catch (error) {
    // Audit logging should not crash primary handler if log insert fails
    logServerError('log_admin_action.unexpected', error, { action });
  }
}
