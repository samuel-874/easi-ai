-- ============================================================
-- 003_security_hardening.sql
-- Run in Supabase SQL Editor (Dashboard > SQL Editor > New query)
-- Enforces atomic ledger operations, non-negative balances,
-- idempotent transactions, and locked-down Row Level Security.
-- ============================================================

-- 1. BALANCE & REFERENCE CONSTRAINTS
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'balance_non_negative'
  ) THEN
    ALTER TABLE public.profiles ADD CONSTRAINT balance_non_negative CHECK (balance >= 0);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'unique_transaction_reference'
  ) THEN
    -- Ensure all existing empty or blank references are populated with unique IDs before constraint
    UPDATE public.transactions
    SET reference = 'LEGACY-' || id::text
    WHERE reference IS NULL OR trim(reference) = '';

    ALTER TABLE public.transactions ADD CONSTRAINT unique_transaction_reference UNIQUE (reference);
  END IF;
END $$;

-- 2. ROW LEVEL SECURITY (RLS) HARDENING
-- Drop insecure open client update / insert policies
DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;
DROP POLICY IF EXISTS "profiles_update_safe" ON public.profiles;
DROP POLICY IF EXISTS "transactions_insert_own" ON public.transactions;

-- Allow users to update ONLY non-financial profile fields
CREATE POLICY "profiles_update_safe" ON public.profiles
  FOR UPDATE USING (auth.uid() = id)
  WITH CHECK (
    auth.uid() = id AND
    balance IS NOT DISTINCT FROM (SELECT p.balance FROM public.profiles p WHERE p.id = auth.uid()) AND
    pin_hash IS NOT DISTINCT FROM (SELECT p.pin_hash FROM public.profiles p WHERE p.id = auth.uid()) AND
    account_number IS NOT DISTINCT FROM (SELECT p.account_number FROM public.profiles p WHERE p.id = auth.uid()) AND
    tier IS NOT DISTINCT FROM (SELECT p.tier FROM public.profiles p WHERE p.id = auth.uid()) AND
    bank_name IS NOT DISTINCT FROM (SELECT p.bank_name FROM public.profiles p WHERE p.id = auth.uid()) AND
    paystack_customer_code IS NOT DISTINCT FROM (SELECT p.paystack_customer_code FROM public.profiles p WHERE p.id = auth.uid())
  );

-- Transactions can only be inserted via backend service role / SECURITY DEFINER functions
-- Users can only SELECT their own transactions (already handled by transactions_select_own)


-- 3. ATOMIC DEBIT FUNCTION (Prevents Race Conditions & Negative Balances)
CREATE OR REPLACE FUNCTION public.execute_atomic_debit(
  p_user_id UUID,
  p_amount NUMERIC(15,2),
  p_fee NUMERIC(10,2),
  p_name TEXT,
  p_bank TEXT,
  p_account_number TEXT,
  p_reference TEXT,
  p_narration TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_current_balance NUMERIC(15,2);
  v_total_deduction NUMERIC(15,2);
  v_new_balance NUMERIC(15,2);
  v_now TIMESTAMPTZ := now();
  v_exists BOOLEAN;
BEGIN
  -- Idempotency check on reference
  SELECT EXISTS(SELECT 1 FROM public.transactions WHERE reference = p_reference) INTO v_exists;
  IF v_exists THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Transaction with this reference already exists'
    );
  END IF;

  v_total_deduction := p_amount + coalesce(p_fee, 0);

  -- Lock user profile row to eliminate concurrency race conditions (TOCTOU)
  SELECT balance INTO v_current_balance
  FROM public.profiles
  WHERE id = p_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'User profile not found');
  END IF;

  IF v_current_balance < v_total_deduction THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Insufficient balance',
      'available', v_current_balance,
      'required', v_total_deduction
    );
  END IF;

  v_new_balance := v_current_balance - v_total_deduction;

  -- Atomic balance update
  UPDATE public.profiles
  SET balance = v_new_balance
  WHERE id = p_user_id;

  -- Insert ledger record
  INSERT INTO public.transactions (
    user_id, type, name, bank, account_number, amount,
    category, category_icon, category_color, date, date_iso,
    reference, narration, balance_after, status, fee
  ) VALUES (
    p_user_id, 'debit', p_name, p_bank, p_account_number, p_amount,
    'Transfer', 'arrow-up-circle', '#6C63FF',
    to_char(v_now, 'Mon DD, HH12:MI AM'), v_now,
    p_reference, p_narration, v_new_balance, 'pending', p_fee
  );

  RETURN jsonb_build_object(
    'success', true,
    'balance_after', v_new_balance,
    'reference', p_reference
  );
END;
$$;


-- 4. ATOMIC CREDIT FUNCTION (Idempotent Webhook Processing)
CREATE OR REPLACE FUNCTION public.execute_atomic_credit(
  p_user_id UUID,
  p_gross_amount NUMERIC(15,2),
  p_fee NUMERIC(10,2),
  p_sender_name TEXT,
  p_bank TEXT,
  p_reference TEXT,
  p_narration TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_current_balance NUMERIC(15,2);
  v_net_amount NUMERIC(15,2);
  v_new_balance NUMERIC(15,2);
  v_now TIMESTAMPTZ := now();
  v_exists BOOLEAN;
BEGIN
  -- Idempotency check: if reference already processed, return success without double crediting
  SELECT EXISTS(SELECT 1 FROM public.transactions WHERE reference = p_reference) INTO v_exists;
  IF v_exists THEN
    SELECT balance INTO v_current_balance FROM public.profiles WHERE id = p_user_id;
    RETURN jsonb_build_object(
      'success', true,
      'message', 'Transaction reference already processed',
      'balance_after', v_current_balance
    );
  END IF;

  v_net_amount := GREATEST(0, p_gross_amount - coalesce(p_fee, 0));

  -- Lock row for update
  SELECT balance INTO v_current_balance
  FROM public.profiles
  WHERE id = p_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'User profile not found');
  END IF;

  v_new_balance := v_current_balance + v_net_amount;

  UPDATE public.profiles
  SET balance = v_new_balance
  WHERE id = p_user_id;

  INSERT INTO public.transactions (
    user_id, type, name, bank, amount,
    category, category_icon, category_color, date, date_iso,
    reference, narration, balance_after, status, fee
  ) VALUES (
    p_user_id, 'credit', p_sender_name, p_bank, p_gross_amount,
    'Transfer', 'arrow-down-circle', '#00E5A0',
    to_char(v_now, 'Mon DD, HH12:MI AM'), v_now,
    p_reference, p_narration, v_new_balance, 'success', p_fee
  );

  RETURN jsonb_build_object(
    'success', true,
    'balance_after', v_new_balance,
    'reference', p_reference
  );
END;
$$;


-- 5. ATOMIC REFUND FUNCTION (Reverses failed or reversed transfers)
CREATE OR REPLACE FUNCTION public.execute_atomic_refund(
  p_reference TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_tx RECORD;
  v_current_balance NUMERIC(15,2);
  v_refund_amount NUMERIC(15,2);
  v_new_balance NUMERIC(15,2);
BEGIN
  -- Find transaction
  SELECT id, user_id, amount, fee, status INTO v_tx
  FROM public.transactions
  WHERE reference = p_reference
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Transaction not found');
  END IF;

  -- Only refund if not already failed/reversed
  IF v_tx.status = 'failed' OR v_tx.status = 'reversed' THEN
    RETURN jsonb_build_object('success', true, 'message', 'Transaction already refunded/reversed');
  END IF;

  v_refund_amount := v_tx.amount + coalesce(v_tx.fee, 0);

  -- Lock user profile
  SELECT balance INTO v_current_balance
  FROM public.profiles
  WHERE id = v_tx.user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'User profile not found');
  END IF;

  v_new_balance := v_current_balance + v_refund_amount;

  UPDATE public.profiles
  SET balance = v_new_balance
  WHERE id = v_tx.user_id;

  UPDATE public.transactions
  SET status = 'reversed'
  WHERE id = v_tx.id;

  RETURN jsonb_build_object(
    'success', true,
    'refund_amount', v_refund_amount,
    'balance_after', v_new_balance
  );
END;
$$;
