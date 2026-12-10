import type { VercelRequest, VercelResponse } from '@vercel/node';
import { generateRegistrationOptions } from '@simplewebauthn/server';
import { hashActivationKey, normalizeActivationKey } from '../_lib/crypto.js';
import { getServerEnv } from '../_lib/env.js';
import { checkRateLimit, getClientIp, json, parseJsonBody, verifyOrigin } from '../_lib/http.js';
import { getSupabaseAdmin } from '../_lib/supabase.js';

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  if (req.method !== 'POST') {
    json(res, 405, { error: 'METHOD_NOT_ALLOWED' });
    return;
  }

  if (!verifyOrigin(req)) {
    json(res, 403, { error: 'FORBIDDEN_ORIGIN' });
    return;
  }

  const ip = getClientIp(req);
  const ipLimit = await checkRateLimit(`activate:ip:${ip}`, 12, 300, 900);
  if (!ipLimit.allowed) {
    json(res, 429, {
      error: 'RATE_LIMITED',
      retryAfterSeconds: ipLimit.retryAfterSeconds,
      message: 'Слишком много попыток проверки ключа. Подождите несколько минут.',
    });
    return;
  }

  const body = parseJsonBody<{ key?: unknown }>(req);
  const rawKey = typeof body.key === 'string' ? body.key : '';
  const normalized = normalizeActivationKey(rawKey);

  if (normalized.length < 12 || normalized.length > 64) {
    json(res, 400, {
      error: 'INVALID_KEY',
      message: 'Неверный формат ключа доступа.',
    });
    return;
  }

  const keyHash = hashActivationKey(normalized);
  const keyLimit = await checkRateLimit(`activate:key:${keyHash.slice(0, 16)}`, 8, 300, 900);
  if (!keyLimit.allowed) {
    json(res, 429, {
      error: 'RATE_LIMITED',
      retryAfterSeconds: keyLimit.retryAfterSeconds,
      message: 'Превышено число попыток для этого ключа. Повторите позже.',
    });
    return;
  }

  try {
    const supabase = getSupabaseAdmin();
    const { data: keyRow, error } = await supabase
      .from('activation_keys')
      .select('id, status, device_id')
      .eq('key_hash', keyHash)
      .maybeSingle();

    if (error) {
      json(res, 500, { error: 'INTERNAL_ERROR', message: 'Ошибка сервера при проверке ключа.' });
      return;
    }

    if (!keyRow) {
      json(res, 404, {
        error: 'INVALID_KEY',
        message: 'Ключ не найден. Проверьте правильность ввода.',
      });
      return;
    }

    if (keyRow.status === 'REVOKED') {
      json(res, 403, {
        error: 'KEY_REVOKED',
        message: 'Этот ключ доступа был отозван администратором.',
      });
      return;
    }

    if (keyRow.status !== 'UNUSED' || keyRow.device_id) {
      json(res, 409, {
        error: 'KEY_ALREADY_USED',
        message: 'Этот ключ уже активирован и привязан к другому устройству.',
      });
      return;
    }

    const { rpId, rpName } = getServerEnv();
    const userIdBytes = new TextEncoder().encode(keyRow.id);

    const options = await generateRegistrationOptions({
      rpName,
      rpID: rpId,
      userName: `key-${keyRow.id.slice(0, 8)}@mathlabent`,
      userDisplayName: 'Устройство MathLabENT',
      userID: userIdBytes,
      attestationType: 'none',
      timeout: 120_000,
      authenticatorSelection: {
        residentKey: 'required',
        requireResidentKey: true,
        userVerification: 'preferred',
      },
    });

    const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();
    const { error: chErr } = await supabase.from('webauthn_challenges').insert({
      challenge: options.challenge,
      purpose: 'registration',
      activation_key_id: keyRow.id,
      webauthn_user_id: options.user.id,
      expires_at: expiresAt,
    });

    if (chErr) {
      json(res, 500, { error: 'INTERNAL_ERROR', message: 'Не удалось создать запрос подтверждения устройства.' });
      return;
    }

    json(res, 200, {
      status: 'REQUIRES_DEVICE_REGISTRATION',
      options,
    });
  } catch {
    json(res, 500, { error: 'INTERNAL_ERROR', message: 'Ошибка сервера при активации.' });
  }
}
