import { describe, expect, it, vi } from 'vitest';

vi.mock('../api/_lib/env.js', () => ({
  getServerEnv: () => ({
    keyHashSecret: 'test-key-hash-secret-0123456789',
  }),
}));

import {
  generateAccessKey,
  hashAccessKey,
  isValidAccessKeyFormat,
  makeAccessKeyHint,
  normalizeAccessKey,
} from '../api/_lib/access-keys.js';

describe('account access keys', () => {
  it('generates keys in ML-XXXX-XXXX-XXXX format', () => {
    const key = generateAccessKey();
    expect(key).toMatch(/^ML-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
    expect(isValidAccessKeyFormat(key)).toBe(true);
  });

  it('generates unique cryptographically random keys', () => {
    const keys = new Set(Array.from({ length: 300 }, () => generateAccessKey()));
    expect(keys.size).toBe(300);
  });

  it('round-trips generated keys through format, hint and HMAC verification', () => {
    for (let i = 0; i < 100; i++) {
      const key = generateAccessKey();
      expect(key.startsWith('ML-')).toBe(true);
      expect(key.startsWith('MLENT-')).toBe(false);
      expect(isValidAccessKeyFormat(normalizeAccessKey(key.toLowerCase()))).toBe(true);
      expect(makeAccessKeyHint(key)).toBe(`ML-••••-••••-${key.slice(-4)}`);
      expect(hashAccessKey(key.toLowerCase())).toBe(hashAccessKey(key));
    }
  });

  it('normalizes lowercase and whitespace input', () => {
    expect(normalizeAccessKey(' ml-abcd-efgh-jk23 ')).toBe('ML-ABCD-EFGH-JK23');
    expect(isValidAccessKeyFormat(normalizeAccessKey('ml-abcd-efgh-jk23'))).toBe(true);
  });

  it('rejects malformed keys', () => {
    expect(isValidAccessKeyFormat('ML-ABCD-EFGH')).toBe(false);
    expect(isValidAccessKeyFormat('ML-ABCD-EFGH-IJKL-MNOP')).toBe(false);
    expect(isValidAccessKeyFormat('AB-ABCD-EFGH-JK23')).toBe(false);
    expect(isValidAccessKeyFormat('MLENT-ABCDE-FGHJK-MNPQR-STUVW')).toBe(false);
    expect(isValidAccessKeyFormat('')).toBe(false);
  });

  it('hashes deterministically and never stores the plain key', () => {
    const key = 'ML-ABCD-EFGH-JK23';
    const hash = hashAccessKey(key);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hashAccessKey('ml-abcd-efgh-jk23')).toBe(hash);
    expect(hashAccessKey('ML-ABCD-EFGH-JK24')).not.toBe(hash);
    expect(hash).not.toContain('ABCD');
  });

  it('builds a masked hint with only the last four characters', () => {
    expect(makeAccessKeyHint('ML-ABCD-EFGH-JK23')).toBe('ML-••••-••••-JK23');
  });
});
