// supabase/functions/paystack-webhook/index.ts
import { serve } from "https://deno.land/std@0.177.0/http/server.ts";
import { createHmac } from "https://deno.land/std@0.177.0/node/crypto.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { calculateDepositFee } from "../_shared/fee.ts";
import { timingSafeEqualHex } from "../_shared/crypto.ts";

serve(async (req: Request) => {
  try {
    const body = await req.text();
    const signature = req.headers.get("x-paystack-signature") || "";
    const secret = Deno.env.get("PAYSTACK_SECRET_KEY");

    if (!secret) {
      console.error("[paystack-webhook] PAYSTACK_SECRET_KEY is not configured");
      return new Response("Configuration error", { status: 500 });
    }

    // ── Verify Paystack HMAC signature with constant-time equality ────────
    const hash = createHmac("sha512", secret).update(body).digest("hex");
    if (!signature || !timingSafeEqualHex(hash, signature)) {
      console.warn("[paystack-webhook] invalid signature rejected");
      return new Response("Invalid signature", { status: 400 });
    }

    const event = JSON.parse(body);
    console.log("[paystack-webhook] processing event", {
      event: event.event,
      reference: event.data?.reference,
    });

    const adminSupabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    switch (event.event) {
      // ── Incoming payment (user received money via DVA) ────────────────
      case "charge.success": {
        const data = event.data;
        const customerCode = data.customer?.customer_code ?? null;
        const accountNumber = data.authorization?.account_number ?? null;
        const reference = data.reference;

        if (!reference) {
          console.warn("[paystack-webhook] charge.success missing reference");
          break;
        }

        // Find user by customer code or account number
        const lookupFilters = [
          customerCode ? `paystack_customer_code.eq.${customerCode}` : null,
          accountNumber ? `account_number.eq.${accountNumber}` : null,
        ]
          .filter(Boolean)
          .join(",");

        if (!lookupFilters) {
          console.warn("[paystack-webhook] missing lookup identifiers for charge.success", {
            customerCode,
            accountNumber,
            reference,
          });
          break;
        }

        const { data: profiles, error: profileLookupError } =
          await adminSupabase
            .from("profiles")
            .select("id")
            .or(lookupFilters)
            .limit(1);

        if (profileLookupError || !profiles || profiles.length === 0) {
          console.error("[paystack-webhook] profile lookup failed or user not found", {
            customerCode,
            accountNumber,
          });
          break;
        }

        const profileId = profiles[0].id;
        const grossAmount = (data.amount || 0) / 100; // Convert from kobo to NGN
        const fee = calculateDepositFee(grossAmount);
        const senderName = data.customer?.first_name
          ? `${data.customer.first_name} ${data.customer.last_name ?? ""}`.trim()
          : (data.sender?.name || "External Transfer");
        const bank = data.authorization?.bank ?? "Bank Transfer";
        const narration = data.metadata?.narration ?? "Incoming transfer";

        // Idempotent atomic credit execution
        const { data: creditResult, error: creditErr } = await adminSupabase.rpc("execute_atomic_credit", {
          p_user_id: profileId,
          p_gross_amount: grossAmount,
          p_fee: fee,
          p_sender_name: senderName,
          p_bank: bank,
          p_reference: reference,
          p_narration: narration,
        });

        if (creditErr || !creditResult?.success) {
          console.error("[paystack-webhook] atomic credit failed", {
            error: creditErr?.message || creditResult?.error,
            reference,
          });
        } else {
          console.log("[paystack-webhook] atomic credit success", {
            profileId,
            reference,
            balanceAfter: creditResult.balance_after,
          });
        }
        break;
      }

      // ── Outgoing transfer completed ───────────────────────────────────
      case "transfer.success": {
        const data = event.data;
        if (data?.reference) {
          console.log("[paystack-webhook] transfer success marked", { reference: data.reference });
          await adminSupabase
            .from("transactions")
            .update({ status: "success" })
            .eq("reference", data.reference);
        }
        break;
      }

      // ── Transfer failed or reversed ───────────────────────────────────
      case "transfer.failed":
      case "transfer.reversed": {
        const data = event.data;
        if (data?.reference) {
          console.warn("[paystack-webhook] transfer failed/reversed - executing atomic refund", {
            event: event.event,
            reference: data.reference,
          });

          const { data: refundResult, error: refundErr } = await adminSupabase.rpc("execute_atomic_refund", {
            p_reference: data.reference,
          });

          if (refundErr || !refundResult?.success) {
            console.error("[paystack-webhook] atomic refund failed", {
              error: refundErr?.message || refundResult?.error,
              reference: data.reference,
            });
          } else {
            console.log("[paystack-webhook] atomic refund completed", {
              reference: data.reference,
              balanceAfter: refundResult.balance_after,
            });
          }
        }
        break;
      }

      default:
        console.log("[paystack-webhook] unhandled event ignored", { event: event.event });
    }

    return new Response("OK", { status: 200 });
  } catch (e: any) {
    console.error("[paystack-webhook] internal handler error", {
      message: e?.message ?? String(e),
    });
    return new Response("Internal error", { status: 500 });
  }
});
