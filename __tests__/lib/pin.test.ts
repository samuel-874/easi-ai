import { hashPin, verifyPin } from '@/lib/pin';

describe('PIN Security Utilities (lib/pin.ts)', () => {
  describe('hashPin', () => {
    it('should compute standard SHA-256 hex string of 64 characters', () => {
      const hash = hashPin('123456');
      expect(hash).toBe('8d969eef6ecad3c29a3a629280e686cf0c3f5d5a86aff3ca12020c923adc6c92');
      expect(hash).toHaveLength(64);
      expect(/^[0-9a-f]{64}$/.test(hash)).toBe(true);
    });

    it('should produce deterministic hash across repeated calls', () => {
      const hash1 = hashPin('987654');
      const hash2 = hashPin('987654');
      expect(hash1).toBe(hash2);
    });

    it('should produce different hashes for different inputs (collision resistance)', () => {
      const hash1 = hashPin('111111');
      const hash2 = hashPin('222222');
      expect(hash1).not.toBe(hash2);
    });

    it('should trim surrounding whitespace from PIN before hashing', () => {
      const hashPadded = hashPin('  1234  ');
      const hashClean = hashPin('1234');
      expect(hashPadded).toBe(hashClean);
    });

    it('should hash 4-digit and 6-digit PINs correctly', () => {
      const hash4 = hashPin('0000');
      const hash6 = hashPin('000000');
      expect(hash4).toBe('9af15b336e6a9619928537df30b2e6a2376569fcf9d7e773eccede65606529a0');
      expect(hash6).toBe('91b4d142823f7d20c5f08df69122de43f35f057a988d9619f6d3138485c9a203');
      expect(hash6).toHaveLength(64);
      expect(hash4).not.toBe(hash6);
    });
  });

  describe('verifyPin', () => {
    it('should return true for identical plaintext PINs (backward compatibility)', () => {
      expect(verifyPin('123456', '123456')).toBe(true);
      expect(verifyPin('4321', '4321')).toBe(true);
    });

    it('should return true when entered plaintext matches stored SHA-256 hash', () => {
      const storedHash = hashPin('123456');
      expect(verifyPin('123456', storedHash)).toBe(true);
    });

    it('should be case-insensitive for stored hex hashes', () => {
      const storedHash = hashPin('123456').toUpperCase();
      expect(verifyPin('123456', storedHash)).toBe(true);
    });

    it('should return false for incorrect PIN against plaintext or hash', () => {
      expect(verifyPin('123456', '654321')).toBe(false);
      expect(verifyPin('123456', hashPin('654321'))).toBe(false);
      expect(verifyPin('0000', hashPin('1111'))).toBe(false);
    });

    it('should trim whitespace when verifying entered and stored PINs', () => {
      expect(verifyPin('  123456  ', '123456')).toBe(true);
      expect(verifyPin('123456', '  ' + hashPin('123456') + '  ')).toBe(true);
    });

    it('should safely return false for null, undefined, or empty values', () => {
      expect(verifyPin(null, '123456')).toBe(false);
      expect(verifyPin('123456', null)).toBe(false);
      expect(verifyPin(undefined, '123456')).toBe(false);
      expect(verifyPin('123456', undefined)).toBe(false);
      expect(verifyPin('', '123456')).toBe(false);
      expect(verifyPin('123456', '')).toBe(false);
      expect(verifyPin('   ', '   ')).toBe(false);
    });
  });
});
