// supabase/functions/transfer/index.ts
import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { calculateTransferFeeBreakdown } from '../_shared/fee.ts';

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
      return new Response(JSON.stringify({ error: 'PAYSTACK_SECRET_KEY is not configured' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // ── Auth ──────────────────────────────────────────────────────────────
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

    // ── Step 5 / Verification Endpoint ────────────────────────────────────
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
    const { recipientAccountNumber, recipientBankCode, recipientName, amount, reason } = body;

    if (!recipientAccountNumber || !recipientBankCode || !amount || amount <= 0) {
      return new Response(JSON.stringify({ error: 'Valid recipientAccountNumber, recipientBankCode, and positive amount are required' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { transferFee, stampDuty, totalFee: fee } = calculateTransferFeeBreakdown(amount);
    const totalDeduction = amount + fee;

    const adminSupabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    );

    // ── Step 0: Check User Balance ───────────────────────────────────────
    const { data: profile, error: profileErr } = await adminSupabase
      .from('profiles')
      .select('balance, first_name, last_name')
      .eq('id', user.id)
      .single();

    if (profileErr || !profile) {
      return new Response(JSON.stringify({ error: 'User profile not found' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (profile.balance < totalDeduction) {
      const feeExplanation = stampDuty > 0
        ? `₦${fee.toFixed(2)} (₦${transferFee.toFixed(2)} transfer fee + ₦${stampDuty.toFixed(2)} stamp duty)`
        : `₦${fee.toFixed(2)} fee`;

      return new Response(
        JSON.stringify({
          error: `Insufficient balance. Available: ₦${profile.balance.toLocaleString('en-NG')}, Required: ₦${totalDeduction.toLocaleString('en-NG')} (includes ${feeExplanation})`,
        }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // ── Step 1 & 2: Resolve Bank Account ─────────────────────────────────
    const resolveRes = await fetch(
      `https://api.paystack.co/bank/resolve?account_number=${encodeURIComponent(recipientAccountNumber)}&bank_code=${encodeURIComponent(recipientBankCode)}`,
      {
        headers: { Authorization: `Bearer ${paystackSecret}` },
      }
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

    // ── Step 3: Create Transfer Recipient ─────────────────────────────────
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
      return new Response(
        JSON.stringify({ error: recipientData.message ?? 'Failed to create transfer recipient' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const recipientCode = recipientData.data.recipient_code;

    // ── Step 4: Initiate Transfer with Unique Reference ───────────────────
    const uniqueReference = body.reference || `TRF-${Date.now()}-${Math.random().toString(36).substring(2, 7).toUpperCase()}`;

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
      return new Response(
        JSON.stringify({ error: transferData.message || 'Paystack transfer initiation failed' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // ── Deduct Balance & Record Transaction ──────────────────────────────
    const newBalance = profile.balance - totalDeduction;

    // Update user balance in Supabase DB
    await adminSupabase
      .from('profiles')
      .update({ balance: newBalance })
      .eq('id', user.id);

    const now = new Date();
    const initialStatus = transferData.data?.status || 'pending';

    await adminSupabase.from('transactions').insert({
      user_id: user.id,
      type: 'debit',
      name: verifiedAccountName,
      bank: recipientBankCode,
      account_number: recipientAccountNumber,
      amount,
      category: 'Transfer',
      category_icon: 'arrow-up-circle',
      category_color: '#6C63FF',
      date: now.toLocaleDateString('en-NG', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }),
      date_iso: now.toISOString(),
      reference: uniqueReference,
      narration: reason ?? `Transfer to ${verifiedAccountName}`,
      balance_after: newBalance,
      status: initialStatus,
      fee,
    });

    return new Response(
      JSON.stringify({
        success: true,
        data: {
          ...transferData.data,
          verified_account_name: verifiedAccountName,
          recipient_code: recipientCode,
          reference: uniqueReference,
          balance_after: newBalance,
        },
        message: transferData.message,
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (e: any) {
    return new Response(
      JSON.stringify({ success: false, error: e.message }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
