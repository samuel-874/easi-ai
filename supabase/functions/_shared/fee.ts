// supabase/functions/_shared/fee.ts
// Standard fee calculation for Easi AI transactions (Deposits & Outgoing Transfers)

// ── Money Coming IN (DVA Deposit) ──────────────────────────────────────────
export const DEPOSIT_FEE_PERCENTAGE = 0.015; // 1.5%
export const DEPOSIT_FEE_CAP = 340; // ₦340 max fee

/**
 * Calculates platform fee for incoming DVA deposits:
 * 1.5% of deposit amount in NGN, capped at ₦340 (no stamp duty).
 *
 * @param amount - Deposit amount in Naira (NGN)
 * @returns Fee in Naira rounded to 2 decimal places
 */
export function calculateDepositFee(amount: number): number {
  if (!amount || amount <= 0 || isNaN(amount)) return 0;
  const rawFee = amount * DEPOSIT_FEE_PERCENTAGE;
  const cappedFee = Math.min(rawFee, DEPOSIT_FEE_CAP);
  return Math.round(cappedFee * 100) / 100;
}

// ── Money Going OUT (Paystack Transfer) ────────────────────────────────────
export const TRANSFER_FEE_TIER_1 = 10; // ≤ ₦5,000 → ₦10
export const TRANSFER_FEE_TIER_2 = 25; // ₦5,001 – ₦50,000 → ₦25
export const TRANSFER_FEE_TIER_3 = 60; // > ₦50,000 → ₦60

export const STAMP_DUTY_THRESHOLD = 10000; // ₦10,000+ attracts stamp duty
export const STAMP_DUTY_FEE = 60; // ₦60 stamp duty

export interface TransferFeeBreakdown {
  transferFee: number;
  stampDuty: number;
  totalFee: number;
}

/**
 * Calculates itemized fee breakdown for outgoing transfers:
 * - Base transfer fee based on tiered amount:
 *   • ≤ ₦5,000 → ₦10
 *   • ₦5,001 – ₦50,000 → ₦25
 *   • > ₦50,000 → ₦60
 * - Stamp duty (EMTL):
 *   • Transfers of ₦10,000 and above attract ₦60 stamp duty.
 *
 * @param amount - Transfer amount in Naira (NGN)
 * @returns Object with transferFee, stampDuty, and totalFee
 */
export function calculateTransferFeeBreakdown(amount: number): TransferFeeBreakdown {
  if (!amount || amount <= 0 || isNaN(amount)) {
    return { transferFee: 0, stampDuty: 0, totalFee: 0 };
  }

  let transferFee = 0;
  if (amount <= 5000) {
    transferFee = TRANSFER_FEE_TIER_1;
  } else if (amount <= 50000) {
    transferFee = TRANSFER_FEE_TIER_2;
  } else {
    transferFee = TRANSFER_FEE_TIER_3;
  }

  const stampDuty = amount >= STAMP_DUTY_THRESHOLD ? STAMP_DUTY_FEE : 0;
  const totalFee = transferFee + stampDuty;

  return {
    transferFee,
    stampDuty,
    totalFee,
  };
}

/**
 * Calculates total fee for outgoing transfer (transfer fee + stamp duty).
 *
 * @param amount - Transfer amount in Naira (NGN)
 * @returns Total fee in Naira
 */
export function calculateTransferFee(amount: number): number {
  return calculateTransferFeeBreakdown(amount).totalFee;
}

// Backward compatibility alias for calculateFee:
// Defaults to transfer fee calculation in transfer contexts.
export const calculateFee = calculateTransferFee;

