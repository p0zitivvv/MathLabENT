import type { VercelRequest, VercelResponse } from '@vercel/node';
import { generateAuthenticationOptions } from '@simplewebauthn/server';
import { getServerEnv } from '../../_lib/env.js';
import { checkRateLimit, getClientIp, json, verifyOrigin } from '../../_lib/http.js';
import { getSupabaseAdmin } from '../../_lib/supabase.js';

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
  const ipLimit = await checkRateLimit(`loginopt:ip:${ip}`, 20, 300, 600);
  if (!ipLimit.allowed) {
    json(res, 429, {
      error: 'RATE_LIMITED',
      message: 'Слишком много запросов подтверждения устройства.',
    });
    return;
  }

  try {
    const { rpId } = getServerEnv();
    const options = await generateAuthenticationOptions({
      rpID: rpId,
      timeout: 120_000,
      userVerification: 'preferred',
    });

    const supabase = getSupabaseAdmin();
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();
    const { error } = await supabase.from('webauthn_challenges').insert({
      challenge: options.challenge,
      purpose: 'authentication',
      expires_at: expiresAt,
    });

    if (error) {
      json(res, 500, { error: 'INTERNAL_ERROR', message: 'Не удалось создать challenge входа.' });
      return;
    }

    json(res, 200, { options });
  } catch {
    json(res, 500, { error: 'INTERNAL_ERROR', message: 'Ошибка генерации параметров входа.' });
  }
}
