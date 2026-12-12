function requireEnv(name: string): string {
  const val = process.env[name];
  if (!val || !val.trim()) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return val.trim();
}

export function getServerEnv() {
  const isProd = process.env.VERCEL_ENV === 'production' || process.env.NODE_ENV === 'production';
  const vercelUrl = process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : '';

  const origin =
    process.env.WEBAUTHN_ORIGIN?.trim() ||
    (vercelUrl ? vercelUrl : 'http://localhost:5173');

  let rpId = process.env.WEBAUTHN_RP_ID?.trim() || '';
  if (!rpId) {
    try {
      rpId = new URL(origin).hostname;
    } catch {
      rpId = 'localhost';
    }
  }

  return {
    isProd,
    supabaseUrl: requireEnv('SUPABASE_URL'),
    supabaseSecretKey: requireEnv('SUPABASE_SECRET_KEY'),
    supabasePublishableKey: process.env.SUPABASE_PUBLISHABLE_KEY?.trim() || '',
    sessionSecret: requireEnv('SESSION_SECRET'),
    keyHashSecret: requireEnv('KEY_HASH_SECRET'),
    adminBootstrapSecret: process.env.ADMIN_BOOTSTRAP_SECRET?.trim() || '',
    rpId,
    rpName: process.env.WEBAUTHN_RP_NAME?.trim() || 'MathLabENT 2026',
    origin,
    allowedOrigins: Array.from(
      new Set(
        [
          origin,
          process.env.WEBAUTHN_ORIGIN?.trim(),
          vercelUrl,
          !isProd ? 'http://localhost:5173' : '',
          !isProd ? 'http://localhost:3000' : '',
        ].filter((v): v is string => Boolean(v))
      )
    ),
  };
}
