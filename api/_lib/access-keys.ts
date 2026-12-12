import crypto from 'node:crypto';
import { getServerEnv } from './env.js';

const ACCESS_KEY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ACCESS_KEY_PATTERN = /^ML-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/;

export function normalizeAccessKey(rawKey: string): string {
  return rawKey.trim().toUpperCase().replace(/\s+/g, '');
}

export function isValidAccessKeyFormat(normalizedKey: string): boolean {
  return ACCESS_KEY_PATTERN.test(normalizedKey);
}

export function generateAccessKey(): string {
  // 12 characters from a 32-char unambiguous alphabet = 60 bits of entropy.
  const chars: string[] = [];
  for (let i = 0; i < 12; i++) {
    chars.push(ACCESS_KEY_ALPHABET[crypto.randomInt(0, ACCESS_KEY_ALPHABET.length)]);
  }
  return `ML-${chars.slice(0, 4).join('')}-${chars.slice(4, 8).join('')}-${chars
    .slice(8, 12)
    .join('')}`;
}

export function makeAccessKeyHint(plainKey: string): string {
  const normalized = normalizeAccessKey(plainKey);
  return `ML-••••-••••-${normalized.slice(-4)}`;
}

export function hashAccessKey(plainKey: string): string {
  const { keyHashSecret } = getServerEnv();
  return crypto
    .createHmac('sha256', keyHashSecret)
    .update(normalizeAccessKey(plainKey))
    .digest('hex');
}
