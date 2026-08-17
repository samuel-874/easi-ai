// supabase/functions/scan-account-image/index.ts
import { serve } from "https://deno.land/std@0.177.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { askGeminiVision } from "../_shared/gemini.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

// ─── Nigerian Bank Alias Dictionary ──────────────────────────────────────────
const NIGERIAN_BANK_ALIASES: Record<string, { code: string; name: string }> = {
  gtb: { code: "058", name: "Guaranty Trust Bank" },
  gtbank: { code: "058", name: "Guaranty Trust Bank" },
  gtco: { code: "058", name: "Guaranty Trust Bank" },
  guaranty: { code: "058", name: "Guaranty Trust Bank" },
  "guaranty trust": { code: "058", name: "Guaranty Trust Bank" },
  "guaranty trust bank": { code: "058", name: "Guaranty Trust Bank" },

  uba: { code: "033", name: "United Bank For Africa" },
  "united bank": { code: "033", name: "United Bank For Africa" },
  "united bank for africa": { code: "033", name: "United Bank For Africa" },

  access: { code: "044", name: "Access Bank" },
  "access bank": { code: "044", name: "Access Bank" },
  diamond: { code: "044", name: "Access Bank" },
  "access diamond": { code: "044", name: "Access Bank" },

  zenith: { code: "057", name: "Zenith Bank" },
  "zenith bank": { code: "057", name: "Zenith Bank" },

  firstbank: { code: "011", name: "First Bank of Nigeria" },
  "first bank": { code: "011", name: "First Bank of Nigeria" },
  "first bank of nigeria": { code: "011", name: "First Bank of Nigeria" },
  fbn: { code: "011", name: "First Bank of Nigeria" },

  kuda: { code: "50211", name: "Kuda Bank" },
  "kuda bank": { code: "50211", name: "Kuda Bank" },
  "kuda mfb": { code: "50211", name: "Kuda Bank" },

  opay: { code: "999992", name: "OPay Digital Services Limited (Paycom)" },
  paycom: { code: "999992", name: "OPay Digital Services Limited (Paycom)" },
  "pay-com": { code: "999992", name: "OPay Digital Services Limited (Paycom)" },
  "o-pay": { code: "999992", name: "OPay Digital Services Limited (Paycom)" },
  "opay paycom": { code: "999992", name: "OPay Digital Services Limited (Paycom)" },

  moniepoint: { code: "50515", name: "Moniepoint Microfinance Bank" },
  "monie point": { code: "50515", name: "Moniepoint Microfinance Bank" },
  "moniepoint mfb": { code: "50515", name: "Moniepoint Microfinance Bank" },

  palmpay: { code: "999991", name: "PalmPay" },
  "palm pay": { code: "999991", name: "PalmPay" },
  "palm-pay": { code: "999991", name: "PalmPay" },

  alat: { code: "035", name: "Wema Bank" },
  "alat by wema": { code: "035", name: "Wema Bank" },
  wema: { code: "035", name: "Wema Bank" },
  "wema bank": { code: "035", name: "Wema Bank" },

  fcmb: { code: "214", name: "First City Monument Bank" },
  "first city": { code: "214", name: "First City Monument Bank" },
  "first city monument bank": { code: "214", name: "First City Monument Bank" },

  fidelity: { code: "070", name: "Fidelity Bank" },
  "fidelity bank": { code: "070", name: "Fidelity Bank" },

  stanbic: { code: "221", name: "Stanbic IBTC Bank" },
  "stanbic ibtc": { code: "221", name: "Stanbic IBTC Bank" },
  "stanbic ibtc bank": { code: "221", name: "Stanbic IBTC Bank" },

  sterling: { code: "232", name: "Sterling Bank" },
  "sterling bank": { code: "232", name: "Sterling Bank" },

  union: { code: "032", name: "Union Bank of Nigeria" },
  "union bank": { code: "032", name: "Union Bank of Nigeria" },
  "union bank of nigeria": { code: "032", name: "Union Bank of Nigeria" },
  ubn: { code: "032", name: "Union Bank of Nigeria" },

  vfd: { code: "566", name: "VFD Microfinance Bank" },
  vbank: { code: "566", name: "VFD Microfinance Bank" },
  "vfd mfb": { code: "566", name: "VFD Microfinance Bank" },

  jaiz: { code: "301", name: "Jaiz Bank" },
  "jaiz bank": { code: "301", name: "Jaiz Bank" },

  taj: { code: "302", name: "TAJ Bank" },
  "taj bank": { code: "302", name: "TAJ Bank" },

  fairmoney: { code: "51318", name: "FairMoney Microfinance Bank" },
  "fair money": { code: "51318", name: "FairMoney Microfinance Bank" },

  providus: { code: "101", name: "Providus Bank" },
  keystone: { code: "082", name: "Keystone Bank" },
  polaris: { code: "076", name: "Polaris Bank" },
  heritage: { code: "030", name: "Heritage Bank" },
  unity: { code: "215", name: "Unity Bank" },
  ecobank: { code: "050", name: "Ecobank Nigeria" },
  rubies: { code: "125", name: "Rubies MFB" },
  carbon: { code: "565", name: "Carbon" },
  paga: { code: "327", name: "Paga" },
};

// ─── Bank Fuzzy Match ─────────────────────────────────────────────────────────
function fuzzyMatchBank(
  bankName: string,
  banks: Array<{ name: string; slug: string; code: string }>
): Array<{ name: string; slug: string; code: string }> {
  const rawInput = bankName.trim().toLowerCase();
  const query = rawInput
    .replace(/\b(bank|plc|nigeria|limited|ltd|ng|microfinance|mfb)\b/gi, "")
    .replace(/[^a-z0-9\s]/g, "")
    .trim();

  if (!rawInput && !query) return [];

  // 0. Direct bank code match
  const cleanCode = bankName.trim();
  if (/^\d+$/.test(cleanCode)) {
    const codeMatches = banks.filter(
      (b) => b.code === cleanCode || b.code === cleanCode.padStart(3, "0")
    );
    if (codeMatches.length > 0) return codeMatches;
  }

  // 1. Direct Alias lookup
  const aliasMatch = NIGERIAN_BANK_ALIASES[rawInput] || NIGERIAN_BANK_ALIASES[query];
  if (aliasMatch) {
    const byCode = banks.find(
      (b) => b.code === aliasMatch.code || b.code === aliasMatch.code.padStart(3, "0")
    );
    if (byCode) return [byCode];

    const byName = banks.filter(
      (b) =>
        b.name.toLowerCase().includes(aliasMatch.name.toLowerCase()) ||
        aliasMatch.name.toLowerCase().includes(b.name.toLowerCase())
    );
    if (byName.length > 0) return byName;
  }

  // 2. Acronym Match
  const cleanLetters = rawInput.replace(/[^a-z]/g, "");
  if (cleanLetters.length >= 2 && cleanLetters.length <= 5) {
    const acronymMatches = banks.filter((b) => {
      const words = b.name
        .toLowerCase()
        .replace(/[^a-z\s]/g, "")
        .split(/\s+/)
        .filter((w) => w.length > 0);

      const fullAcronym = words.map((w) => w[0]).join("");
      const sigWords = words.filter((w) => !["for", "of", "and", "the", "in"].includes(w));
      const sigAcronym = sigWords.map((w) => w[0]).join("");

      return fullAcronym === cleanLetters || sigAcronym === cleanLetters;
    });
    if (acronymMatches.length > 0) return acronymMatches;
  }

  // 3. Exact name match
  const exact = banks.filter(
    (b) => b.name.toLowerCase() === bankName.toLowerCase()
  );
  if (exact.length > 0) return exact;

  // 4. Name contains query or query contains simplified name
  const containsMatches = banks.filter((b) => {
    const simplified = b.name
      .toLowerCase()
      .replace(/\b(bank|plc|nigeria|limited|ltd|ng|microfinance|mfb)\b/gi, "")
      .replace(/[^a-z0-9\s]/g, "")
      .trim();
    return (
      simplified.length > 0 &&
      (simplified === query ||
        simplified.includes(query) ||
        (query.length > 2 && query.includes(simplified)))
    );
  });
  if (containsMatches.length > 0) return containsMatches;

  // 5. Slug-based match
  const slugQuery = query.replace(/\s+/g, "-");
  if (slugQuery.length > 2) {
    const slugMatches = banks.filter(
      (b) => b.slug && b.slug.includes(slugQuery)
    );
    if (slugMatches.length > 0) return slugMatches;
  }

  // 6. Word overlap matching
  const queryWords = query.split(/\s+/).filter((w) => w.length > 1);
  if (queryWords.length > 0) {
    const wordMatches = banks.filter((b) => {
      const bankLower = b.name.toLowerCase();
      return queryWords.some((word) => bankLower.includes(word));
    });
    return wordMatches;
  }

  return [];
}

// ─── Name Similarity / Verification ──────────────────────────────────────────
function verifyAccountNames(
  extractedName: string | null | undefined,
  resolvedName: string | null | undefined
): {
  status: "match" | "partial_match" | "mismatch" | "not_provided";
  label: string;
  score: number;
  details: string;
} {
  if (!extractedName || !extractedName.trim()) {
    return {
      status: "not_provided",
      label: "Account Resolved ✓",
      score: 100,
      details: "Account verified directly with bank provider.",
    };
  }

  if (!resolvedName || !resolvedName.trim()) {
    return {
      status: "mismatch",
      label: "Unverified Name",
      score: 0,
      details: "Could not retrieve registered bank account name.",
    };
  }

  const cleanExtracted = extractedName
    .toUpperCase()
    .replace(/\b(MR|MRS|MS|MISS|DR|ENGR|BARR|CHIEF|ALHAJI|HAJIA|PASTOR|REV)\b/g, "")
    .replace(/[^A-Z0-9\s]/g, " ")
    .trim();

  const cleanResolved = resolvedName
    .toUpperCase()
    .replace(/\b(MR|MRS|MS|MISS|DR|ENGR|BARR|CHIEF|ALHAJI|HAJIA|PASTOR|REV)\b/g, "")
    .replace(/[^A-Z0-9\s]/g, " ")
    .trim();

  if (cleanExtracted === cleanResolved) {
    return {
      status: "match",
      label: "Verified Match ✓",
      score: 100,
      details: "Account name exactly matches the scanned image.",
    };
  }

  const extTokens = cleanExtracted.split(/\s+/).filter((t) => t.length > 1);
  const resTokens = cleanResolved.split(/\s+/).filter((t) => t.length > 1);

  if (extTokens.length === 0 || resTokens.length === 0) {
    return {
      status: "partial_match",
      label: "Likely Match",
      score: 50,
      details: `Scanned: "${extractedName}" vs Bank: "${resolvedName}"`,
    };
  }

  // Count matching tokens
  let matchCount = 0;
  for (const token of extTokens) {
    if (resTokens.some((rt) => rt === token || rt.includes(token) || token.includes(rt))) {
      matchCount++;
    }
  }

  const tokenRatio = matchCount / extTokens.length;

  if (tokenRatio >= 1.0) {
    return {
      status: "match",
      label: "Verified Match ✓",
      score: 95,
      details: "All names on the image match the registered bank record.",
    };
  }

  if (tokenRatio >= 0.5 || matchCount >= 1) {
    return {
      status: "partial_match",
      label: "Name Notice ⚠️",
      score: Math.round(tokenRatio * 100),
      details: `Image showed "${extractedName}", while bank record is "${resolvedName}".`,
    };
  }

  return {
    status: "mismatch",
    label: "Name Discrepancy ⚠️",
    score: 10,
    details: `Image showed "${extractedName}", but bank returned "${resolvedName}". Please double check before sending.`,
  };
}

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const paystackSecret = Deno.env.get("PAYSTACK_SECRET_KEY");

    // ── Auth Check ────────────────────────────────────────────────────────
    const authClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: {
        headers: { Authorization: req.headers.get("Authorization")! },
      },
    });

    const {
      data: { user },
      error: authError,
    } = await authClient.auth.getUser();

    if (authError || !user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const body = await req.json();
    const { image_base64, mime_type = "image/jpeg", bank_code: customBankCode } = body;

    if (!image_base64) {
      return new Response(
        JSON.stringify({
          success: false,
          error: "image_base64 is required",
        }),
        {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    // ── Step 1: Gemini Multimodal Vision OCR ──────────────────────────────
    const prompt = `You are a high-precision financial OCR and document intelligence engine for a Nigerian banking app.
Analyze this image carefully (which may be a bank mobile app screenshot, physical/digital debit card, account details slip, transaction receipt, invoice, WhatsApp message, or handwritten note).

Extract the following banking fields with extreme precision:
1. account_number: Look for a 10-digit Nigerian NUBAN account number (e.g. 0123456789, 9153065907, 2265372487). Strip spaces/hyphens. If multiple numbers exist, identify the primary recipient bank account number.
2. account_name: The account holder or recipient full name if written or visible. (e.g. "Abiodun Samuel", "John Chukwudi Doe"). Strip prefixes like "Name: " or "A/C: ".
3. bank_name: The Nigerian bank or fintech name if visible or recognizable from logos/text (e.g. "OPay", "Moniepoint", "GTBank" / "Guaranty Trust Bank", "Access Bank", "Zenith Bank", "United Bank for Africa" / "UBA", "First Bank", "PalmPay", "Kuda Bank", "Wema Bank", "Fidelity Bank", "Stanbic IBTC", "Sterling Bank", "Union Bank", etc.).
4. amount: If a monetary transaction/request amount is present, extract it as an integer in Naira (e.g. 5000 for "₦5,000" or "5k"). If no amount is visible, return null.
5. is_clear: Boolean indicating if the image is readable enough to extract banking info. Set false if completely blurry, corrupted, or not containing financial/account text.
6. confidence: "high" | "medium" | "low".
7. note: Short explanation if details are partially missing or unclear.

Return ONLY a valid JSON object (no markdown fences, no explanatory text):
{
  "is_clear": true,
  "confidence": "high",
  "account_number": "10-digit-string-or-null",
  "account_name": "string-or-null",
  "bank_name": "string-or-null",
  "amount": number-or-null,
  "note": "string"
}`;

    let ocrParsed: {
      is_clear?: boolean;
      confidence?: "high" | "medium" | "low";
      account_number?: string | null;
      account_name?: string | null;
      bank_name?: string | null;
      amount?: number | null;
      note?: string;
    } = {};

    try {
      const rawAiResponse = await askGeminiVision(prompt, image_base64, mime_type);
      const cleaned = rawAiResponse
        .trim()
        .replace(/^```(?:json)?\s*/i, "")
        .replace(/\s*```$/i, "");
      ocrParsed = JSON.parse(cleaned);
    } catch (ocrErr: any) {
      console.error("[scan-account-image] OCR Error:", ocrErr?.message);
      return new Response(
        JSON.stringify({
          success: false,
          error: "Could not read the image clearly. Please try again with a clearer photo.",
          details: ocrErr?.message,
        }),
        {
          status: 422,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    // Clean extracted account number (must be 10 digits)
    let extractedAcc = ocrParsed.account_number
      ? String(ocrParsed.account_number).replace(/[^0-9]/g, "")
      : null;
    if (extractedAcc && extractedAcc.length !== 10) {
      extractedAcc = null;
    }

    const extractedName = ocrParsed.account_name ? String(ocrParsed.account_name).trim() : null;
    const extractedBank = ocrParsed.bank_name ? String(ocrParsed.bank_name).trim() : null;
    const extractedAmount = typeof ocrParsed.amount === "number" && ocrParsed.amount > 0 ? ocrParsed.amount : null;

    if (!extractedAcc) {
      return new Response(
        JSON.stringify({
          success: false,
          error: "Could not detect a valid 10-digit account number in the image. Please ensure the 10-digit account number is clearly visible and retake or choose another photo.",
          extracted: {
            account_number: null,
            account_name: extractedName,
            bank_name: extractedBank,
            amount: extractedAmount,
            is_clear: ocrParsed.is_clear ?? false,
            confidence: ocrParsed.confidence ?? "low",
          },
        }),
        {
          status: 200,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    // ── Step 2: Fetch Nigerian Banks List from Paystack ───────────────────
    let bankList: Array<{ name: string; slug: string; code: string }> = [];
    if (paystackSecret) {
      try {
        const banksRes = await fetch("https://api.paystack.co/bank?country=nigeria", {
          headers: { Authorization: `Bearer ${paystackSecret}` },
        });
        const banksData = await banksRes.json();
        if (banksData.status && Array.isArray(banksData.data)) {
          bankList = banksData.data;
        }
      } catch (err) {
        console.error("[scan-account-image] Bank list fetch error:", err);
      }
    }

    // ── Step 3: Match Bank Code ───────────────────────────────────────────
    let matchedBank: { name: string; slug: string; code: string } | null = null;

    if (customBankCode) {
      matchedBank = bankList.find((b) => b.code === customBankCode || b.code === customBankCode.padStart(3, "0")) || null;
    }

    if (!matchedBank && extractedBank) {
      const fuzzyMatches = fuzzyMatchBank(extractedBank, bankList);
      if (fuzzyMatches.length > 0) {
        matchedBank = fuzzyMatches[0];
      }
    }

    // ── Step 4: Authoritative Paystack Live Account Resolution ────────────
    let resolvedDetails: {
      account_number: string;
      account_name: string;
      bank_name: string;
      bank_code: string;
    } | null = null;

    let resolutionError: string | null = null;

    if (matchedBank && paystackSecret) {
      try {
        const attemptResolve = async (code: string) => {
          const res = await fetch(
            `https://api.paystack.co/bank/resolve?account_number=${encodeURIComponent(extractedAcc!)}&bank_code=${encodeURIComponent(code)}`,
            { headers: { Authorization: `Bearer ${paystackSecret}` } }
          );
          const data = await res.json();
          return { res, data };
        };

        let { res: resolveRes, data: resolveData } = await attemptResolve(matchedBank.code);

        // Fallback for daily test limit if in test mode
        const isTestMode = Deno.env.get("MODE")?.toLowerCase() === "test";
        if (
          isTestMode &&
          !resolveRes.ok &&
          resolveData?.message?.includes("Test mode daily limit of 3 live bank resolves exceeded")
        ) {
          const retry = await attemptResolve("001");
          resolveRes = retry.res;
          resolveData = retry.data;
        }

        if (resolveData.status && resolveData.data?.account_name) {
          resolvedDetails = {
            account_number: extractedAcc,
            account_name: resolveData.data.account_name,
            bank_name: matchedBank.name,
            bank_code: matchedBank.code,
          };
        } else {
          resolutionError = resolveData.message || "Could not resolve account with this bank.";
        }
      } catch (err: any) {
        console.error("[scan-account-image] Resolution error:", err);
        resolutionError = err?.message || "Account resolution error";
      }
    }

    // ── Step 5: Name Verification ─────────────────────────────────────────
    const nameMatch = resolvedDetails
      ? verifyAccountNames(extractedName, resolvedDetails.account_name)
      : null;

    return new Response(
      JSON.stringify({
        success: true,
        extracted: {
          account_number: extractedAcc,
          account_name: extractedName,
          bank_name: matchedBank ? matchedBank.name : extractedBank,
          bank_code: matchedBank ? matchedBank.code : null,
          amount: extractedAmount,
          confidence: ocrParsed.confidence || "high",
          is_clear: ocrParsed.is_clear ?? true,
          note: ocrParsed.note,
        },
        resolved: resolvedDetails,
        name_match: nameMatch,
        resolution_error: resolutionError,
        banks: bankList.map((b) => ({ name: b.name, code: b.code })),
      }),
      {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  } catch (globalErr: any) {
    console.error("[scan-account-image] Global error:", globalErr);
    return new Response(
      JSON.stringify({
        success: false,
        error: globalErr?.message || "An unexpected error occurred during image processing.",
      }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  }
});
