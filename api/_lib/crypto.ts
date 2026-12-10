import crypto from 'node:crypto';
import { getServerEnv } from './env.js';

const KEY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function normalizeActivationKey(rawKey: string): string {
  return rawKey.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
}

export function generateActivationKey(): string {
  // 20 characters from 32-char unambiguous alphabet = 100 bits of cryptographic entropy
  const groups: string[] = [];
  for (let g = 0; g < 4; g++) {
    let part = '';
    for (let i = 0; i < 5; i++) {
      part += KEY_ALPHABET[crypto.randomInt(0, KEY_ALPHABET.length)];
    }
    groups.push(part);
  }
  return `MLENT-${groups.join('-')}`;
}

export function makeKeyHint(plainKey: string): string {
  const norm = normalizeActivationKey(plainKey);
  const tail = norm.slice(-4);
  return `MLENT-•••••-•••••-•••••-•${tail}`;
}

export function hashActivationKey(plainKey: string): string {
  const { keyHashSecret } = getServerEnv();
  const normalized = normalizeActivationKey(plainKey);
  return crypto.createHmac('sha256', keyHashSecret).update(normalized).digest('hex');
}

export function generateSessionToken(): string {
  return crypto.randomBytes(32).toString('base64url');
}

export function hashSessionToken(token: string): string {
  const { sessionSecret } = getServerEnv();
  return crypto.createHmac('sha256', sessionSecret).update(token).digest('hex');
}

export function hashAdminPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyAdminPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}
