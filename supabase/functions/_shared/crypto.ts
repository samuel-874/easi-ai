// supabase/functions/_shared/crypto.ts
// Standardized Cryptographic Utilities for Supabase Edge Functions (Deno)

/**
 * Deterministically and securely hashes a transaction PIN using SHA-256.
 * Exactly matches client-side lib/pin.ts and lib/crypto.ts.
 */
export async function hashPin(pin: string): Promise<string> {
  const cleanPin = pin.trim();
  if (!cleanPin) return '';
  const encoder = new TextEncoder();
  const data = encoder.encode(cleanPin);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Constant-time string equality check to mitigate timing side-channel attacks on HMAC verification.
 */
export function timingSafeEqualHex(a: string, b: string): boolean {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  if (a.length !== b.length) return false;
  let result = 0;
  for (let i = 0; i < a.length; i++) {
    result |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return result === 0;
}
