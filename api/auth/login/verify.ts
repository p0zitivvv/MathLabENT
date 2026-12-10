import type { VercelRequest, VercelResponse } from '@vercel/node';
import { verifyAuthenticationResponse } from '@simplewebauthn/server';
import type { AuthenticationResponseJSON, WebAuthnCredential } from '@simplewebauthn/server';
import { createUserSession } from '../../_lib/auth.js';
import { getServerEnv } from '../../_lib/env.js';
import { checkRateLimit, getClientIp, json, parseJsonBody, verifyOrigin } from '../../_lib/http.js';
import { getSupabaseAdmin } from '../../_lib/supabase.js';

function extractChallenge(response: AuthenticationResponseJSON): string | null {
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
  const ipLimit = await checkRateLimit(`loginver:ip:${ip}`, 20, 300, 600);
  if (!ipLimit.allowed) {
    json(res, 429, { error: 'RATE_LIMITED', message: 'Слишком много попыток входа.' });
    return;
  }

  const body = parseJsonBody<{ authenticationResponse?: AuthenticationResponseJSON }>(req);
  const authResp = body.authenticationResponse;

  if (!authResp || !authResp.id || !authResp.response) {
    json(res, 400, { error: 'INVALID_PAYLOAD', message: 'Некорректные данные passkey.' });
    return;
  }

  const challenge = extractChallenge(authResp);
  if (!challenge) {
    json(res, 400, { error: 'INVALID_CHALLENGE', message: 'Не найден challenge подтверждения.' });
    return;
  }

  try {
    const supabase = getSupabaseAdmin();

    // Atomic single-use challenge check
    const { data: consumedRows, error: chErr } = await supabase.rpc('consume_webauthn_challenge', {
      p_challenge: challenge,
      p_purpose: 'authentication',
    });

    if (chErr || !consumedRows || !Array.isArray(consumedRows) || consumedRows.length === 0) {
      json(res, 400, {
        error: 'CHALLENGE_EXPIRED',
        message: 'Запрос входа устарел или уже использован. Попробуйте снова.',
      });
      return;
    }

    const { data: device, error: devErr } = await supabase
      .from('devices')
      .select(
        `
        id,
        activation_key_id,
        credential_id,
        public_key,
        counter,
        transports,
        device_label,
        activation_keys:activation_key_id ( id, status, device_id )
      `
      )
      .eq('credential_id', authResp.id)
      .maybeSingle();

    if (devErr || !device) {
      json(res, 401, {
        error: 'DEVICE_NOT_FOUND',
        message: 'Устройство не зарегистрировано или привязка была сброшена. Активируйте ключ доступа.',
      });
      return;
    }

    const keyRow = Array.isArray(device.activation_keys)
      ? device.activation_keys[0]
      : device.activation_keys;

    if (!keyRow || keyRow.status === 'REVOKED') {
      json(res, 403, {
        error: 'KEY_REVOKED',
        message: 'Ключ доступа, связанный с этим устройством, отозван администратором.',
      });
      return;
    }

    if (keyRow.status !== 'ACTIVATED' || keyRow.device_id !== device.id) {
      json(res, 403, {
        error: 'DEVICE_UNBOUND',
        message: 'Привязка устройства была сброшена. Введите ключ активации заново.',
      });
      return;
    }

    const { rpId, allowedOrigins } = getServerEnv();
    const publicKeyBytes = new Uint8Array(Buffer.from(device.public_key, 'base64url'));

    const verification = await verifyAuthenticationResponse({
      response: authResp,
      expectedChallenge: challenge,
      expectedOrigin: allowedOrigins,
      expectedRPID: rpId,
      credential: {
        id: device.credential_id,
        publicKey: publicKeyBytes,
        counter: Number(device.counter),
        transports: (device.transports as WebAuthnCredential['transports']) ?? undefined,
      },
      requireUserVerification: false,
    });

    if (!verification.verified) {
      json(res, 401, {
        error: 'PASSKEY_INVALID',
        message: 'Не удалось подтвердить устройство через passkey.',
      });
      return;
    }

    await supabase
      .from('devices')
      .update({
        counter: verification.authenticationInfo.newCounter,
        last_used_at: new Date().toISOString(),
      })
      .eq('id', device.id);

    const { expiresAt } = await createUserSession(req, res, device.id, device.activation_key_id);

    json(res, 200, {
      ok: true,
      deviceLabel: device.device_label,
      expiresAt,
    });
  } catch {
    json(res, 500, {
      error: 'WEBAUTHN_ERROR',
      message: 'Ошибка проверки passkey.',
    });
  }
}
