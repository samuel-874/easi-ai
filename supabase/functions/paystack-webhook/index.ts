// supabase/functions/paystack-webhook/index.ts
import { serve } from "https://deno.land/std@0.177.0/http/server.ts";
import { createHmac } from "https://deno.land/std@0.177.0/node/crypto.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { calculateDepositFee } from "../_shared/fee.ts";

serve(async (req: Request) => {
  try {
    console.log("[paystack-webhook] request received", {
      method: req.method,
      contentType: req.headers.get("content-type"),
      hasSignature: Boolean(req.headers.get("x-paystack-signature")),
    });

    const body = await req.text();
    const signature = req.headers.get("x-paystack-signature");
    const secret = Deno.env.get("PAYSTACK_SECRET_KEY")!;

    // ── Verify Paystack HMAC signature ────────────────────────────────────
    const hash = createHmac("sha512", secret).update(body).digest("hex");
    if (hash !== signature) {
      console.warn("[paystack-webhook] invalid signature", {
        signaturePreview: signature?.slice(0, 12) ?? null,
        hashPreview: hash.slice(0, 12),
        bodyLength: body.length,
      });
      return new Response("Invalid signature", { status: 400 });
    }

    const event = JSON.parse(body);
    console.log("[paystack-webhook] event parsed", {
      event: event.event,
      reference: event.data?.reference,
    });

    const adminSupabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    switch (event.event) {
      // ── Incoming payment (user received money) ────────────────────────
      case "charge.success": {
        const data = event.data;
        const email = data.customer?.email;
        const customerCode = data.customer?.customer_code ?? null;
        const accountNumber = data.authorization?.account_number ?? null;
        if (!email && !customerCode && !accountNumber) break;

        // Find the user
        const lookupFilters = [
          customerCode ? `paystack_customer_code.eq.${customerCode}` : null,
          accountNumber ? `account_number.eq.${accountNumber}` : null,
        ]
          .filter(Boolean)
          .join(",");

        if (!lookupFilters) {
          console.warn("[paystack-webhook] missing lookup identifiers", {
            customerCode,
            accountNumber,
            email,
            reference: data.reference,
          });
          break;
        }

        const { data: profiles, error: profileLookupError } =
          await adminSupabase
            .from("profiles")
            .select("id, balance")
            .or(lookupFilters)
            .limit(1);

        if (profileLookupError) {
          console.error("[paystack-webhook] profile lookup failed", {
            message: profileLookupError.message,
            customerCode,
            accountNumber,
            email,
          });
          break;
        }

        if (!profiles || profiles.length === 0) break;

        const profile = profiles[0];
        const grossAmount = data.amount / 100; // Convert from kobo to NGN
        const fee = calculateDepositFee(grossAmount); // 1.5% fee capped at ₦340
        const netAmount = Math.max(0, grossAmount - fee);
        const newBalance = profile.balance + netAmount;
        const now = new Date();

        console.log("[paystack-webhook] crediting account", {
          profileId: profile.id,
          customerCode,
          accountNumber,
          grossAmount,
          fee,
          netAmount,
          newBalance,
          reference: data.reference,
        });

        // Update balance
        await adminSupabase
          .from("profiles")
          .update({ balance: newBalance })
          .eq("id", profile.id);

        // Record transaction
        await adminSupabase.from("transactions").insert({
          user_id: profile.id,
          type: "credit",
          name: data.customer?.first_name
            ? `${data.customer.first_name} ${data.customer.last_name ?? ""}`.trim()
            : "External Transfer",
          bank: data.authorization?.bank ?? "",
          amount: grossAmount,
          fee,
          category: "Transfer",
          category_icon: "arrow-down-circle",
          category_color: "#00E5A0",
          date: now.toLocaleDateString("en-NG", {
            month: "short",
            day: "numeric",
            hour: "2-digit",
            minute: "2-digit",
          }),
          date_iso: now.toISOString(),
          reference: data.reference,
          narration: data.metadata?.narration ?? "Incoming transfer",
          balance_after: newBalance,
          status: "success",
        });
        break;
      }

      // ── Outgoing transfer completed ───────────────────────────────────
      case "transfer.success": {
        const data = event.data;
        console.log("[paystack-webhook] transfer success", {
          reference: data.reference,
        });
        // Update transaction status to success
        await adminSupabase
          .from("transactions")
          .update({ status: "success" })
          .eq("reference", data.reference);
        break;
      }

      // ── Transfer failed or reversed ───────────────────────────────────
      case "transfer.failed":
      case "transfer.reversed": {
        const data = event.data;
        console.warn("[paystack-webhook] transfer failed or reversed", {
          event: event.event,
          reference: data.reference,
        });

        // Retrieve existing transaction record
        const { data: tx } = await adminSupabase
          .from("transactions")
          .select("user_id, amount, fee, status")
          .eq("reference", data.reference)
          .maybeSingle();

        if (tx && tx.status !== "failed" && tx.status !== "reversed") {
          const { data: userProfile } = await adminSupabase
            .from("profiles")
            .select("balance")
            .eq("id", tx.user_id)
            .single();

          if (userProfile) {
            const refundAmount = tx.amount + (tx.fee || 0);
            const refundedBalance = userProfile.balance + refundAmount;
            console.log("[paystack-webhook] refunding user for failed transfer", {
              userId: tx.user_id,
              refundAmount,
              newBalance: refundedBalance,
            });

            await adminSupabase
              .from("profiles")
              .update({ balance: refundedBalance })
              .eq("id", tx.user_id);
          }

          await adminSupabase
            .from("transactions")
            .update({ status: event.event === "transfer.reversed" ? "reversed" : "failed" })
            .eq("reference", data.reference);
        }
        break;
      }

      default:
        console.log("[paystack-webhook] unhandled event", {
          event: event.event,
        });
    }

    console.log("[paystack-webhook] done", {
      event: event.event,
    });
    return new Response("OK", { status: 200 });
  } catch (e: any) {
    console.error("[paystack-webhook] webhook error", {
      message: e?.message ?? String(e),
      stack: e?.stack,
    });
    return new Response("Internal error", { status: 500 });
  }
});
