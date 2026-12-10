import type { VercelRequest, VercelResponse } from '@vercel/node';
import { getServerEnv } from './env.js';
import { getSupabaseAdmin } from './supabase.js';

export const USER_SESSION_COOKIE = 'ml_session';
export const ADMIN_SESSION_COOKIE = 'ml_admin_session';

export function json(res: VercelResponse, status: number, body: unknown): void {
  res.status(status).setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

export function parseCookies(req: VercelRequest): Record<string, string> {
  const header = req.headers.cookie;
  if (!header) return {};
  const result: Record<string, string> = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        result[key] = decodeURIComponent(val);
      } catch {
        result[key] = val;
      }
    }
  }
  return result;
}

function isHttpsRequest(req: VercelRequest): boolean {
  const proto = req.headers['x-forwarded-proto'];
  if (typeof proto === 'string' && proto.split(',')[0].trim() === 'https') return true;
  const { isProd, origin } = getServerEnv();
  return isProd || origin.startsWith('https://');
}

export function appendCookie(
  req: VercelRequest,
  res: VercelResponse,
  name: string,
  value: string,
  maxAgeSeconds: number
): void {
  const securePart = isHttpsRequest(req) ? '; Secure' : '';
  const cookie = `${name}=${encodeURIComponent(
    value
  )}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSeconds}${securePart}`;
  const prev = res.getHeader('Set-Cookie');
  if (!prev) {
    res.setHeader('Set-Cookie', cookie);
  } else if (Array.isArray(prev)) {
    res.setHeader('Set-Cookie', [...prev, cookie]);
  } else {
    res.setHeader('Set-Cookie', [String(prev), cookie]);
  }
}

export function clearCookie(req: VercelRequest, res: VercelResponse, name: string): void {
  appendCookie(req, res, name, '', 0);
}

export function verifyOrigin(req: VercelRequest): boolean {
  const { allowedOrigins } = getServerEnv();
  const host = req.headers.host;
  const dynamicAllowed = new Set(allowedOrigins);
  if (host) {
    dynamicAllowed.add(`https://${host}`);
    dynamicAllowed.add(`http://${host}`);
  }

  const origin = req.headers.origin;
  if (origin) {
    return dynamicAllowed.has(origin);
  }

  const referer = req.headers.referer;
  if (referer) {
    try {
      const refOrigin = new URL(referer).origin;
      return dynamicAllowed.has(refOrigin);
    } catch {
      return false;
    }
  }

  // Require Origin or Referer on browser state-changing requests
  const secFetchSite = req.headers['sec-fetch-site'];
  if (secFetchSite === 'same-origin') return true;
  return false;
}

export function getClientIp(req: VercelRequest): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim().slice(0, 64);
  }
  const realIp = req.headers['x-real-ip'];
  if (typeof realIp === 'string' && realIp.trim()) {
    return realIp.trim().slice(0, 64);
  }
  return 'unknown';
}

export async function checkRateLimit(
  bucketKey: string,
  maxAttempts: number,
  windowSeconds: number,
  blockSeconds: number
): Promise<{ allowed: boolean; retryAfterSeconds: number }> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase.rpc('check_rate_limit', {
    p_bucket_key: bucketKey,
    p_max_attempts: maxAttempts,
    p_window_seconds: windowSeconds,
    p_block_seconds: blockSeconds,
  });

  if (error || !data || !Array.isArray(data) || data.length === 0) {
    // Fail closed on security checks if DB error happens unexpectedly
    return { allowed: false, retryAfterSeconds: 60 };
  }

  return {
    allowed: Boolean(data[0].allowed),
    retryAfterSeconds: Number(data[0].retry_after_seconds || 0),
  };
}

export function parseJsonBody<T = Record<string, unknown>>(req: VercelRequest): T {
  if (!req.body) return {} as T;
  if (typeof req.body === 'string') {
    try {
      return JSON.parse(req.body) as T;
    } catch {
      return {} as T;
    }
  }
  return req.body as T;
}
