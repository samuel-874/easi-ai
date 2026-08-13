// supabase/functions/create-virtual-account/index.ts
import { serve } from "https://deno.land/std@0.177.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

async function hashPin(pin: string) {
  const encoder = new TextEncoder();
  const data = encoder.encode(pin);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    console.log("[create-virtual-account] request received", {
      method: req.method,
      hasAuthHeader: Boolean(req.headers.get("Authorization")),
    });

    // ── Auth ──────────────────────────────────────────────────────────────
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      {
        global: {
          headers: { Authorization: req.headers.get("Authorization")! },
        },
      },
    );

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();
    if (authError || !user) {
      console.error("[create-virtual-account] unauthorized", {
        authError: authError?.message ?? null,
      });
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    let { firstName, lastName, email, phone, pin } = await req.json();

    // Fetch profile details if any required details are missing/blank
    if (!phone || !firstName || !lastName) {
      console.log("[create-virtual-account] fetching missing user metadata from profiles table", {
        hasPhone: Boolean(phone),
        hasFirstName: Boolean(firstName),
        hasLastName: Boolean(lastName),
      });
      const { data: dbProfile, error: dbError } = await supabase
        .from("profiles")
        .select("first_name, last_name, phone")
        .eq("id", user.id)
        .maybeSingle();

      if (dbError) {
        console.error("[create-virtual-account] error fetching user profile:", dbError.message);
      } else if (dbProfile) {
        if (!phone && dbProfile.phone) phone = dbProfile.phone;
        if (!firstName && dbProfile.first_name) firstName = dbProfile.first_name;
        if (!lastName && dbProfile.last_name) lastName = dbProfile.last_name;
      }
    }

    const formattedPhone = phone ? String(phone).replace(/\s+/g, "") : undefined;

    console.log("[create-virtual-account] payload parsed", {
      userId: user.id,
      email,
      phone: formattedPhone,
      hasPin: typeof pin === "string" && pin.trim().length > 0,
    });

    const baseUrl = "https://api.paystack.co";
    const secretKey = Deno.env.get("PAYSTACK_SECRET_KEY");
    const isProd = Deno.env.get("MODE") === "prod";

    if (!secretKey) {
      return new Response(
        JSON.stringify({
          success: false,
          error: "PAYSTACK_SECRET_KEY is not configured in Supabase Secrets",
        }),
        {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        },
      );
    }

    if (!formattedPhone) {
      return new Response(
        JSON.stringify({
          success: false,
          error: "Customer phone number is required for dedicated virtual account creation on Paystack.",
        }),
        {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        },
      );
    }

    // 1. Create customer on Paystack
    const customerPayload: Record<string, any> = {
      email,
      first_name: firstName,
      last_name: `${lastName}`,
      phone: formattedPhone,
    };

    const customerRes = await fetch(`${baseUrl}/customer`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${secretKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(customerPayload),
    });

    const customerData = await customerRes.json();
    console.log("[create-virtual-account] customer response", {
      ok: customerRes.ok,
      status: customerRes.status,
      success: customerData.status,
    });
    if (!customerData.status || !customerData.data) {
      console.error("[create-virtual-account] customer creation failed", {
        message: customerData.message ?? null,
      });
      return new Response(
        JSON.stringify({
          success: false,
          error: customerData.message || "Failed to create Paystack customer",
        }),
        {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        },
      );
    }

    const customerCode = customerData.data.customer_code;
    const paystackPhone = customerData.data.phone;

    // If the customer already existed on Paystack but doesn't have a phone number,
    // or the phone number doesn't match our local phone number, update it.
    if (formattedPhone && (!paystackPhone || paystackPhone !== formattedPhone)) {
      console.log("[create-virtual-account] updating customer phone on Paystack", {
        customerCode,
        phone: formattedPhone,
      });
      const updateRes = await fetch(`${baseUrl}/customer/${customerCode}`, {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${secretKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          phone: formattedPhone,
          first_name: firstName,
          last_name: lastName,
        }),
      });
      const updateData = await updateRes.json();
      console.log("[create-virtual-account] customer update response", {
        ok: updateRes.ok,
        status: updateRes.status,
        success: updateData.status,
      });
    }

    // 2. Create dedicated account for that customer
    const dvaRes = await fetch(`${baseUrl}/dedicated_account`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${secretKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        customer: customerCode,
        preferred_bank: isProd ? "titan-paystack" : "test-bank",
      }),
    });

    const dvaJson = await dvaRes.json();
    console.log("[create-virtual-account] dedicated account response", {
      ok: dvaRes.ok,
      status: dvaRes.status,
      success: dvaJson.status,
    });
    if (!dvaJson.status || !dvaJson.data) {
      console.error(
        "[create-virtual-account] dedicated account creation failed",
        {
          message: dvaJson.message ?? null,
        },
      );
      return new Response(
        JSON.stringify({
          success: false,
          error:
            dvaJson.message ||
            "Failed to create dedicated virtual account on Paystack",
        }),
        {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        },
      );
    }

    const dvaData = dvaJson.data;
    const accountNumber = dvaData.account_number;
    const bankName = dvaData.bank?.name || "Wema Bank";

    // 3. Save to Supabase using service role
    const adminSupabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const profileUpdate: {
      paystack_customer_code: string;
      paystack_dedicated_account: unknown;
      account_number: string;
      bank_name: string;
      pin_hash?: string;
      phone?: string;
    } = {
      paystack_customer_code: customerCode,
      paystack_dedicated_account: dvaData,
      account_number: accountNumber,
      bank_name: bankName,
    };

    if (typeof pin === "string" && pin.trim()) {
      profileUpdate.pin_hash = await hashPin(pin.trim());
    }

    if (formattedPhone) {
      profileUpdate.phone = formattedPhone;
    }

    const { error: profileUpdateError } = await adminSupabase
      .from("profiles")
      .update(profileUpdate)
      .eq("id", user.id);

    if (profileUpdateError) {
      console.error("[create-virtual-account] profile update failed", {
        message: profileUpdateError.message,
      });
      return new Response(
        JSON.stringify({ success: false, error: profileUpdateError.message }),
        {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        },
      );
    }

    console.log("[create-virtual-account] completed", {
      userId: user.id,
      customerCode,
      accountNumber,
      bankName,
      hasPinHash: Boolean(profileUpdate.pin_hash),
    });

    return new Response(
      JSON.stringify({
        success: true,
        customerCode,
        accountNumber,
        bankName,
        accountName: `${firstName} ${lastName}`,
        raw: dvaData,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (e: any) {
    console.error("[create-virtual-account] unhandled error", {
      message: e?.message ?? String(e),
    });
    return new Response(JSON.stringify({ success: false, error: e.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
