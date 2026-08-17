// supabase/functions/resolve-bank-account/index.ts
import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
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

    const secretKey = Deno.env.get('PAYSTACK_SECRET_KEY');
    if (!secretKey) {
      return new Response(JSON.stringify({ error: 'Paystack secret key missing' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const url = new URL(req.url);
    let action = url.searchParams.get('action');
    let accountNumber = url.searchParams.get('account_number');
    let bankCode = url.searchParams.get('bank_code');

    if (req.method === 'POST') {
      try {
        const body = await req.json();
        action = body.action || action;
        accountNumber = body.accountNumber || body.account_number || accountNumber;
        bankCode = body.bankCode || body.bank_code || bankCode;
      } catch {
        // ignore parse error
      }
    }

    // ── Action: Get Banks ──────────────────────────────────────────────────
    if (action === 'banks') {
      const res = await fetch('https://api.paystack.co/bank?country=nigeria', {
        headers: {
          Authorization: `Bearer ${secretKey}`,
        },
      });
      const data = await res.json();
      return new Response(JSON.stringify(data), {
        status: res.ok ? 200 : 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // ── Action: Resolve Account ────────────────────────────────────────────
    let accountNumber = url.searchParams.get('account_number');
    let bankCode = url.searchParams.get('bank_code');

    if (req.method === 'POST') {
      try {
        const body = await req.json();
        accountNumber = body.accountNumber || body.account_number || accountNumber;
        bankCode = body.bankCode || body.bank_code || bankCode;
      } catch {
        // ignore parse error
      }
    }

    if (!accountNumber || !bankCode) {
      return new Response(
        JSON.stringify({ error: 'account_number and bank_code are required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const attemptResolve = async (code: string) => {
      const res = await fetch(
        `https://api.paystack.co/bank/resolve?account_number=${encodeURIComponent(accountNumber!)}&bank_code=${encodeURIComponent(code)}`,
        { headers: { Authorization: `Bearer ${secretKey}` } }
      );
      const data = await res.json();
      return { res, data };
    };

    // Perform initial resolve
    let { res: resolveRes, data: resolveData } = await attemptResolve(bankCode);

    // If in test mode and we hit the daily limit error, retry with test bank code 001
    const isTestMode = Deno.env.get('MODE')?.toLowerCase() === 'test';
    if (
      isTestMode &&
      !resolveRes.ok &&
      resolveData &&
      resolveData.status === false &&
      typeof resolveData.message === 'string' &&
      resolveData.message.includes('Test mode daily limit of 3 live bank resolves exceeded')
    ) {
      // Retry with test bank code 001
      const retry = await attemptResolve('001');
      resolveRes = retry.res;
      resolveData = retry.data;
    }

    return new Response(JSON.stringify(resolveData), {
      status: resolveRes.ok ? 200 : 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (e: any) {
    return new Response(
      JSON.stringify({ success: false, error: e.message }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
