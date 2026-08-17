import {
  calculateDepositFee,
  calculateTransferFeeBreakdown,
  calculateTransferFee,
  calculateFee,
  DEPOSIT_FEE_PERCENTAGE,
  DEPOSIT_FEE_CAP,
  TRANSFER_FEE_TIER_1,
  TRANSFER_FEE_TIER_2,
  TRANSFER_FEE_TIER_3,
  STAMP_DUTY_THRESHOLD,
  STAMP_DUTY_FEE,
} from '@/lib/fee';

describe('Fee Calculation Utilities (lib/fee.ts)', () => {
  describe('Deposit Fee Calculation (calculateDepositFee)', () => {
    it('should calculate 1.5% fee on incoming deposits below the cap', () => {
      expect(calculateDepositFee(1000)).toBe(15);
      expect(calculateDepositFee(5000)).toBe(75);
      expect(calculateDepositFee(10000)).toBe(150);
      expect(calculateDepositFee(20000)).toBe(300);
    });

    it('should cap the deposit fee at ₦340 max for large deposits', () => {
      // 1.5% of ₦30,000 is ₦450 -> should cap at ₦340
      expect(calculateDepositFee(30000)).toBe(DEPOSIT_FEE_CAP);
      // 1.5% of ₦100,000 is ₦1,500 -> should cap at ₦340
      expect(calculateDepositFee(100000)).toBe(DEPOSIT_FEE_CAP);
      // 1.5% of ₦1,000,000 is ₦15,000 -> should cap at ₦340
      expect(calculateDepositFee(1000000)).toBe(DEPOSIT_FEE_CAP);
    });

    it('should handle decimal amounts and round correctly to 2 decimal places', () => {
      // 1.5% of ₦1,234.56 = 18.5184 -> rounded to 18.52
      expect(calculateDepositFee(1234.56)).toBe(18.52);
    });

    it('should return 0 for zero, negative, or invalid amounts', () => {
      expect(calculateDepositFee(0)).toBe(0);
      expect(calculateDepositFee(-500)).toBe(0);
      expect(calculateDepositFee(NaN)).toBe(0);
      expect(calculateDepositFee(null as any)).toBe(0);
      expect(calculateDepositFee(undefined as any)).toBe(0);
    });
  });

  describe('Transfer Fee Breakdown (calculateTransferFeeBreakdown)', () => {
    it('should calculate Tier 1 fee (₦10) without stamp duty for amounts ≤ ₦5,000', () => {
      const breakdown1 = calculateTransferFeeBreakdown(1000);
      expect(breakdown1).toEqual({
        transferFee: TRANSFER_FEE_TIER_1,
        stampDuty: 0,
        totalFee: 10,
      });

      const breakdownBoundary = calculateTransferFeeBreakdown(5000);
      expect(breakdownBoundary).toEqual({
        transferFee: TRANSFER_FEE_TIER_1,
        stampDuty: 0,
        totalFee: 10,
      });
    });

    it('should calculate Tier 2 fee (₦25) without stamp duty for ₦5,001 to ₦9,999', () => {
      const breakdown1 = calculateTransferFeeBreakdown(5001);
      expect(breakdown1).toEqual({
        transferFee: TRANSFER_FEE_TIER_2,
        stampDuty: 0,
        totalFee: 25,
      });

      const breakdown2 = calculateTransferFeeBreakdown(9999);
      expect(breakdown2).toEqual({
        transferFee: TRANSFER_FEE_TIER_2,
        stampDuty: 0,
        totalFee: 25,
      });
    });

    it('should include ₦60 stamp duty (EMTL) for Tier 2 transfers ≥ ₦10,000', () => {
      const breakdownThreshold = calculateTransferFeeBreakdown(STAMP_DUTY_THRESHOLD);
      expect(breakdownThreshold).toEqual({
        transferFee: TRANSFER_FEE_TIER_2,
        stampDuty: STAMP_DUTY_FEE,
        totalFee: 85, // 25 + 60
      });

      const breakdownBoundary = calculateTransferFeeBreakdown(50000);
      expect(breakdownBoundary).toEqual({
        transferFee: TRANSFER_FEE_TIER_2,
        stampDuty: STAMP_DUTY_FEE,
        totalFee: 85, // 25 + 60
      });
    });

    it('should calculate Tier 3 fee (₦60) with ₦60 stamp duty for amounts > ₦50,000', () => {
      const breakdownBoundary = calculateTransferFeeBreakdown(50001);
      expect(breakdownBoundary).toEqual({
        transferFee: TRANSFER_FEE_TIER_3,
        stampDuty: STAMP_DUTY_FEE,
        totalFee: 120, // 60 + 60
      });

      const breakdownLarge = calculateTransferFeeBreakdown(500000);
      expect(breakdownLarge).toEqual({
        transferFee: TRANSFER_FEE_TIER_3,
        stampDuty: STAMP_DUTY_FEE,
        totalFee: 120, // 60 + 60
      });
    });

    it('should return all zeros for invalid, zero, or negative transfer amounts', () => {
      const zeroBreakdown = calculateTransferFeeBreakdown(0);
      expect(zeroBreakdown).toEqual({ transferFee: 0, stampDuty: 0, totalFee: 0 });

      const negBreakdown = calculateTransferFeeBreakdown(-1000);
      expect(negBreakdown).toEqual({ transferFee: 0, stampDuty: 0, totalFee: 0 });

      const nanBreakdown = calculateTransferFeeBreakdown(NaN);
      expect(nanBreakdown).toEqual({ transferFee: 0, stampDuty: 0, totalFee: 0 });
    });
  });

  describe('calculateTransferFee & calculateFee alias', () => {
    it('should match the totalFee from calculateTransferFeeBreakdown', () => {
      expect(calculateTransferFee(2500)).toBe(10);
      expect(calculateTransferFee(7000)).toBe(25);
      expect(calculateTransferFee(15000)).toBe(85);
      expect(calculateTransferFee(75000)).toBe(120);
    });

    it('should maintain backward compatibility alias calculateFee', () => {
      expect(calculateFee).toBe(calculateTransferFee);
      expect(calculateFee(15000)).toBe(85);
    });
  });
});
