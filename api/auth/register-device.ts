import type { VercelRequest, VercelResponse } from '@vercel/node';
import { verifyRegistrationResponse } from '@simplewebauthn/server';
import type { RegistrationResponseJSON } from '@simplewebauthn/server';
import { createUserSession } from '../_lib/auth.js';
import { getServerEnv } from '../_lib/env.js';
import { checkRateLimit, getClientIp, json, parseJsonBody, verifyOrigin } from '../_lib/http.js';
import { getSupabaseAdmin } from '../_lib/supabase.js';

function extractChallengeFromResponse(response: RegistrationResponseJSON): string | null {
  try {
    const raw = response?.response?.clientDataJSON;
    if (!raw || typeof raw !== 'string') return null;
    const parsed = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8')) as {
      challenge?: string;
    };
    return typeof parsed.challenge === 'string' ? parsed.challenge : null;
  } catch {
    return null;
  }
}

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
  const ipLimit = await checkRateLimit(`regdev:ip:${ip}`, 15, 300, 900);
  if (!ipLimit.allowed) {
    json(res, 429, {
      error: 'RATE_LIMITED',
      message: 'Слишком много попыток регистрации устройства.',
    });
    return;
  }

  const body = parseJsonBody<{
    registrationResponse?: RegistrationResponseJSON;
    deviceLabel?: unknown;
  }>(req);

  const regResp = body.registrationResponse;
  if (!regResp || !regResp.id || !regResp.response) {
    json(res, 400, { error: 'INVALID_PAYLOAD', message: 'Некорректные данные регистрации устройства.' });
    return;
  }

  const challenge = extractChallengeFromResponse(regResp);
  if (!challenge) {
    json(res, 400, { error: 'INVALID_CHALLENGE', message: 'Отсутствует challenge подтверждения.' });
    return;
  }

  const rawLabel =
    typeof body.deviceLabel === 'string'
      ? body.deviceLabel.trim().slice(0, 64)
      : 'Основное устройство';

  try {
    const supabase = getSupabaseAdmin();

    // Atomic single-use challenge consumption
    const { data: consumedRows, error: chErr } = await supabase.rpc('consume_webauthn_challenge', {
      p_challenge: challenge,
      p_purpose: 'registration',
    });

    if (chErr || !consumedRows || !Array.isArray(consumedRows) || consumedRows.length === 0) {
      json(res, 400, {
        error: 'CHALLENGE_EXPIRED',
        message: 'Сессия регистрации устройства устарела или уже использована. Повторите ввод ключа.',
      });
      return;
    }

    const challengeRow = consumedRows[0] as {
      activation_key_id: string | null;
    };

    if (!challengeRow.activation_key_id) {
      json(res, 400, { error: 'INVALID_CHALLENGE', message: 'Неверный запрос регистрации.' });
      return;
    }

    const { rpId, allowedOrigins } = getServerEnv();

    const verification = await verifyRegistrationResponse({
      response: regResp,
      expectedChallenge: challenge,
      expectedOrigin: allowedOrigins,
      expectedRPID: rpId,
      requireUserVerification: false,
    });

    if (!verification.verified || !verification.registrationInfo) {
      json(res, 400, {
        error: 'WEBAUTHN_FAILED',
        message: 'Не удалось подтвердить подлинность устройства.',
      });
      return;
    }

    const { credential } = verification.registrationInfo;
    const publicKeyB64 = Buffer.from(credential.publicKey).toString('base64url');
    const transports = Array.isArray(credential.transports) ? credential.transports : null;

    // Atomic activation & device binding in PostgreSQL
    const { data: bindRes, error: bindErr } = await supabase.rpc('activate_key_and_bind_device', {
      p_activation_key_id: challengeRow.activation_key_id,
      p_credential_id: credential.id,
      p_public_key: publicKeyB64,
      p_counter: credential.counter,
      p_transports: transports,
      p_device_label: rawLabel || 'Основное устройство',
    });

    if (bindErr || !bindRes || !Array.isArray(bindRes) || bindRes.length === 0) {
      json(res, 500, { error: 'INTERNAL_ERROR', message: 'Ошибка при привязке устройства к ключу.' });
      return;
    }

    const result = bindRes[0] as { ok: boolean; error_code: string | null; device_id: string | null };
    if (!result.ok || !result.device_id) {
      const code = result.error_code || 'KEY_ALREADY_USED';
      const status = code === 'KEY_REVOKED' ? 403 : 409;
      const msg =
        code === 'KEY_REVOKED'
          ? 'Ключ доступа был отозван.'
          : 'Этот ключ уже активирован на другом устройстве.';
      json(res, status, { error: code, message: msg });
      return;
    }

    const { expiresAt } = await createUserSession(
      req,
      res,
      result.device_id,
      challengeRow.activation_key_id
    );

    json(res, 200, {
      ok: true,
      deviceLabel: rawLabel || 'Основное устройство',
      expiresAt,
    });
  } catch {
    json(res, 500, {
      error: 'WEBAUTHN_ERROR',
      message: 'Ошибка проверки устройства. Попробуйте снова.',
    });
  }
}
