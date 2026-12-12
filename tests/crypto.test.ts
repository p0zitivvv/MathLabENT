import { describe, expect, it } from 'vitest';
import {
  generateActivationKey,
  hashAdminPassword,
  normalizeActivationKey,
  verifyAdminPassword,
} from '../api/_lib/crypto.js';

describe('legacy device activation keys', () => {
  it('keeps the MLENT format and stays separate from account keys', () => {
    for (let i = 0; i < 100; i++) {
      const key = generateActivationKey();
      expect(key).toMatch(/^MLENT-[A-Z0-9]{5}-[A-Z0-9]{5}-[A-Z0-9]{5}-[A-Z0-9]{5}$/);
      expect(key.startsWith('ML-')).toBe(false);
      expect(normalizeActivationKey(key.toLowerCase())).toBe(key);
    }
  });
});

describe('admin password hashing', () => {
  it('hashes with scrypt and verifies the original password', () => {
    const hash = hashAdminPassword('strong-password-123');
    expect(hash).toMatch(/^[0-9a-f]{32}:[0-9a-f]{128}$/);
    expect(verifyAdminPassword('strong-password-123', hash)).toBe(true);
  });

  it('rejects a wrong password', () => {
    const hash = hashAdminPassword('strong-password-123');
    expect(verifyAdminPassword('strong-password-124', hash)).toBe(false);
  });

  it('rejects malformed stored hashes without throwing', () => {
    expect(verifyAdminPassword('strong-password-123', 'not-a-hash')).toBe(false);
    expect(verifyAdminPassword('strong-password-123', '')).toBe(false);
    expect(verifyAdminPassword('strong-password-123', 'abcd:1234')).toBe(false);
  });
});
