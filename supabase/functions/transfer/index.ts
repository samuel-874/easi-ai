// supabase/functions/transfer/index.ts
import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { calculateTransferFeeBreakdown } from '../_shared/fee.ts';
import { hashPin } from '../_shared/crypto.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const paystackSecret = Deno.env.get('PAYSTACK_SECRET_KEY');
    if (!paystackSecret) {
      return new Response(JSON.stringify({ error: 'Payment gateway configuration error' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // ── Auth Check ────────────────────────────────────────────────────────
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_ANON_KEY')!,
      {
        global: {
          headers: { Authorization: req.headers.get('Authorization')! },
        },
      }
    );

    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const url = new URL(req.url);
    const action = url.searchParams.get('action');

    // ── Verification Endpoint ─────────────────────────────────────────────
    if (action === 'verify' || req.method === 'GET') {
      const ref = url.searchParams.get('reference');
      if (!ref) {
        return new Response(JSON.stringify({ error: 'Reference is required for verification' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const verifyRes = await fetch(`https://api.paystack.co/transfer/verify/${encodeURIComponent(ref)}`, {
        headers: { Authorization: `Bearer ${paystackSecret}` },
      });

      const verifyData = await verifyRes.json();

      if (verifyData.status && verifyData.data?.status) {
        const adminSupabase = createClient(
          Deno.env.get('SUPABASE_URL')!,
          Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
        );
        await adminSupabase
          .from('transactions')
          .update({ status: verifyData.data.status })
          .eq('reference', ref);
      }

      return new Response(JSON.stringify(verifyData), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const body = await req.json();
    const { recipientAccountNumber, recipientBankCode, amount, reason, pin } = body;

    // ── Step 0: Input & Parameter Validation ──────────────────────────────
    if (!recipientAccountNumber || !recipientBankCode || !amount || amount <= 0) {
      return new Response(
        JSON.stringify({ error: 'Valid recipient account number, bank code, and positive amount are required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // ── Step 1: Mandatory PIN Authorization & Verification ────────────────
    if (!pin || typeof pin !== 'string' || pin.trim().length !== 6) {
      return new Response(
        JSON.stringify({ error: 'A valid 6-digit transaction PIN is required to authorize this transfer.' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const adminSupabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    );

    const { data: profile, error: profileErr } = await adminSupabase
      .from('profiles')
      .select('id, balance, pin_hash')
      .eq('id', user.id)
      .single();

    if (profileErr || !profile) {
      return new Response(JSON.stringify({ error: 'User account profile not found' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (!profile.pin_hash) {
      return new Response(
        JSON.stringify({ error: 'No transaction PIN configured. Please set up your transaction PIN in Settings.' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const enteredPinHash = await hashPin(pin.trim());
    if (enteredPinHash !== profile.pin_hash) {
      return new Response(
        JSON.stringify({ error: 'Incorrect transaction PIN. Please verify your PIN and try again.' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // ── Step 2: Resolve Bank Account with Paystack ─────────────────────────
    const resolveRes = await fetch(
      `https://api.paystack.co/bank/resolve?account_number=${encodeURIComponent(recipientAccountNumber)}&bank_code=${encodeURIComponent(recipientBankCode)}`,
      { headers: { Authorization: `Bearer ${paystackSecret}` } }
    );

    const resolveData = await resolveRes.json();
    if (!resolveData.status || !resolveData.data?.account_name) {
      return new Response(
        JSON.stringify({
          error: resolveData.message || 'Could not resolve bank account details. Please verify account number and bank.',
        }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const verifiedAccountName = resolveData.data.account_name;

    // ── Step 3: Fee Breakdown & Cryptographic Server Reference ────────────
    const { transferFee, stampDuty, totalFee: fee } = calculateTransferFeeBreakdown(amount);
    const uniqueReference = `TRF-${Date.now()}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;

    // ── Step 4: Atomic Balance Deduction & Ledger Hold ─────────────────────
    const { data: debitResult, error: debitErr } = await adminSupabase.rpc('execute_atomic_debit', {
      p_user_id: user.id,
      p_amount: amount,
      p_fee: fee,
      p_name: verifiedAccountName,
      p_bank: recipientBankCode,
      p_account_number: recipientAccountNumber,
      p_reference: uniqueReference,
      p_narration: reason ?? `Transfer to ${verifiedAccountName}`,
    });

    if (debitErr || !debitResult?.success) {
      const errorMsg = debitResult?.error || debitErr?.message || 'Transaction could not be processed';
      return new Response(
        JSON.stringify({ error: errorMsg }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const balanceAfterDebit = debitResult.balance_after;

    // ── Step 5: Create Transfer Recipient on Paystack ─────────────────────
    let recipientCode: string;
    try {
      const recipientRes = await fetch('https://api.paystack.co/transferrecipient', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${paystackSecret}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          type: 'nuban',
          name: verifiedAccountName,
          account_number: recipientAccountNumber,
          bank_code: recipientBankCode,
          currency: 'NGN',
        }),
      });

      const recipientData = await recipientRes.json();
      if (!recipientData.status || !recipientData.data?.recipient_code) {
        throw new Error(recipientData.message || 'Failed to create transfer recipient on gateway');
      }
      recipientCode = recipientData.data.recipient_code;
    } catch (rcpErr: any) {
      // Reversal on gateway failure
      await adminSupabase.rpc('execute_atomic_refund', { p_reference: uniqueReference });
      return new Response(
        JSON.stringify({ error: rcpErr.message || 'Transfer recipient registration failed. Your balance has been restored.' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // ── Step 6: Dispatch Transfer to Paystack ──────────────────────────────
    try {
      const transferRes = await fetch('https://api.paystack.co/transfer', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${paystackSecret}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          source: 'balance',
          amount: Math.round(amount * 100), // Convert NGN to kobo
          recipient: recipientCode,
          reference: uniqueReference,
          reason: reason ?? `Transfer to ${verifiedAccountName}`,
        }),
      });

      const transferData = await transferRes.json();

      if (!transferData.status) {
        // Atomic refund if Paystack rejects the transfer
        await adminSupabase.rpc('execute_atomic_refund', { p_reference: uniqueReference });
        return new Response(
          JSON.stringify({ error: transferData.message || 'Transfer initiation failed by gateway. Your balance has been restored.' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      const initialStatus = transferData.data?.status || 'pending';
      await adminSupabase
        .from('transactions')
        .update({ status: initialStatus })
        .eq('reference', uniqueReference);

      return new Response(
        JSON.stringify({
          success: true,
          data: {
            ...transferData.data,
            verified_account_name: verifiedAccountName,
            recipient_code: recipientCode,
            reference: uniqueReference,
            balance_after: balanceAfterDebit,
          },
          message: transferData.message,
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    } catch (trfErr: any) {
      // Network failure / unexpected error — refund user
      await adminSupabase.rpc('execute_atomic_refund', { p_reference: uniqueReference });
      return new Response(
        JSON.stringify({ error: 'Transfer network error. Your balance has been restored.' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }
  } catch (e: any) {
    return new Response(
      JSON.stringify({ success: false, error: 'An internal error occurred during transfer processing.' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
