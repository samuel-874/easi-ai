// supabase/functions/ask-ai/index.ts
import { serve } from "https://deno.land/std@0.177.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { askGemini } from "../_shared/gemini.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

// ─── Types ────────────────────────────────────────────────────────────────────
type AssistantMessageType =
  | "text"
  | "transfer-confirmation"
  | "transfer-result"
  | "recipient-disambiguation"
  | "transaction-summary"
  | "transaction-success"
  | "spending-insight"
  | "transaction-list";

type AssistantAction = "none" | "resolve_account" | "initiate_transfer";

type AssistantResponse = {
  message: string;
  type: AssistantMessageType;
  action: AssistantAction;
  data: Record<string, unknown> | null;
};

// ─── Parse Gemini Response ────────────────────────────────────────────────────
function parseAssistantResponse(rawResponse: string): AssistantResponse {
  const cleaned = rawResponse
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "");

  try {
    const parsed = JSON.parse(cleaned) as Partial<AssistantResponse>;
    const validTypes: AssistantMessageType[] = [
      "text",
      "transfer-confirmation",
      "transfer-result",
      "recipient-disambiguation",
      "transaction-summary",
      "transaction-success",
      "spending-insight",
      "transaction-list",
    ];
    const validActions: AssistantAction[] = [
      "none",
      "resolve_account",
      "initiate_transfer",
    ];

    return {
      message:
        typeof parsed.message === "string" && parsed.message.trim()
          ? parsed.message
          : rawResponse,
      type: validTypes.includes(parsed.type as AssistantMessageType)
        ? (parsed.type as AssistantMessageType)
        : "text",
      action: validActions.includes(parsed.action as AssistantAction)
        ? (parsed.action as AssistantAction)
        : "none",
      data: parsed.data && typeof parsed.data === "object" ? parsed.data : null,
    };
  } catch {
    return {
      message: rawResponse,
      type: "text",
      action: "none",
      data: null,
    };
  }
}

// ─── Bank Fuzzy Match ─────────────────────────────────────────────────────────
function fuzzyMatchBank(
  bankName: string,
  banks: Array<{ name: string; slug: string; code: string }>,
): Array<{ name: string; slug: string; code: string }> {
  const query = bankName
    .toLowerCase()
    .replace(/\b(bank|plc|nigeria|limited|ltd|ng)\b/gi, "")
    .replace(/[^a-z0-9\s]/g, "")
    .trim();

  if (!query) return [];

  // 0. Direct bank code match (e.g. "032", "058", "033", "915", "50515")
  const cleanCode = bankName.trim();
  if (/^\d+$/.test(cleanCode)) {
    const codeMatches = banks.filter(
      (b) => b.code === cleanCode || b.code === cleanCode.padStart(3, "0"),
    );
    if (codeMatches.length > 0) return codeMatches;
  }

  // 1. Exact name match
  const exact = banks.filter(
    (b) => b.name.toLowerCase() === bankName.toLowerCase(),
  );
  if (exact.length > 0) return exact;

  // 2. Name contains query or query contains simplified name
  const containsMatches = banks.filter((b) => {
    const simplified = b.name
      .toLowerCase()
      .replace(/\b(bank|plc|nigeria|limited|ltd|ng)\b/gi, "")
      .replace(/[^a-z0-9\s]/g, "")
      .trim();
    return simplified.includes(query) || query.includes(simplified);
  });
  if (containsMatches.length > 0) return containsMatches;

  // 3. Slug-based match
  const slugQuery = query.replace(/\s+/g, "-");
  const slugMatches = banks.filter(
    (b) => b.slug && b.slug.includes(slugQuery),
  );
  if (slugMatches.length > 0) return slugMatches;

  // 4. Word overlap matching
  const queryWords = query.split(/\s+/).filter((w) => w.length > 1);
  const wordMatches = banks.filter((b) => {
    const bankLower = b.name.toLowerCase();
    return queryWords.some((word) => bankLower.includes(word));
  });
  return wordMatches;
}

// ─── Time Formatting & State Accumulation Helpers ─────────────────────────────
function formatMessageTime(createdAtStr: string, now: Date): string {
  if (!createdAtStr) return "";
  const d = new Date(createdAtStr);
  const timeStr = d.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });

  const diffMs = now.getTime() - d.getTime();
  const diffMins = Math.floor(diffMs / (1000 * 60));

  let relative = "just now";
  if (diffMins === 1) {
    relative = "1m ago";
  } else if (diffMins > 1 && diffMins < 60) {
    relative = `${diffMins}m ago`;
  } else if (diffMins >= 60) {
    const diffHours = Math.floor(diffMins / 60);
    relative = `${diffHours}h ago`;
  }

  return `[${timeStr} (${relative})]`;
}

interface TransferDraft {
  amount: number | null;
  account_number: string | null;
  bank_name: string | null;
  bank_code: string | null;
  recipient_name: string | null;
}

function extractRecentTransferDraft(
  historyMessages: any[],
  now: Date,
  maxAgeMins = 15,
): TransferDraft {
  let amount: number | null = null;
  let account_number: string | null = null;
  let bank_name: string | null = null;
  let bank_code: string | null = null;
  let recipient_name: string | null = null;

  for (const m of historyMessages) {
    if (m.created_at) {
      const msgDate = new Date(m.created_at);
      const ageMins = (now.getTime() - msgDate.getTime()) / (1000 * 60);
      if (ageMins > maxAgeMins) continue;
    }

    const contentLower = String(m.content || "").toLowerCase();
    if (
      m.type === "transfer-result" ||
      (m.role === "user" &&
        (contentLower.includes("cancel") ||
          contentLower.includes("stop") ||
          contentLower.includes("never mind") ||
          contentLower.includes("forget it") ||
          contentLower.includes("reset")))
    ) {
      amount = null;
      account_number = null;
      bank_name = null;
      bank_code = null;
      recipient_name = null;
      continue;
    }

    if (m.data && typeof m.data === "object") {
      if (typeof m.data.amount === "number" && m.data.amount > 0) {
        amount = m.data.amount;
      }
      if (
        typeof m.data.account_number === "string" &&
        /^\d{10}$/.test(m.data.account_number)
      ) {
        account_number = m.data.account_number;
      }
      if (typeof m.data.bank_name === "string" && m.data.bank_name.trim()) {
        bank_name = m.data.bank_name.trim();
      }
      if (typeof m.data.bank_code === "string" && m.data.bank_code.trim()) {
        bank_code = m.data.bank_code.trim();
      }
      if (
        typeof m.data.recipient_name === "string" &&
        m.data.recipient_name.trim()
      ) {
        recipient_name = m.data.recipient_name.trim();
      }
    }
  }

  return { amount, account_number, bank_name, bank_code, recipient_name };
}

// ─── Past Transactions Recipient Search ──────────────────────────────────────
interface PastRecipientMatch {
  recipient_name: string;
  account_number: string;
  bank_name: string;
  bank_code: string | null;
}

async function searchRecipientInTransactions(
  dbClient: any,
  userId: string,
  query: string,
  paystackSecret?: string,
): Promise<PastRecipientMatch[]> {
  const cleanQuery = query.trim().toLowerCase();
  if (!cleanQuery || cleanQuery.length < 2) return [];

  // Query transactions table with ILIKE on name or narration
  const { data: rows } = await dbClient
    .from("transactions")
    .select("name, bank, account_number, narration")
    .eq("user_id", userId)
    .not("account_number", "is", null)
    .or(`name.ilike.%${cleanQuery}%,narration.ilike.%${cleanQuery}%`)
    .order("created_at", { ascending: false })
    .limit(20);

  if (!rows || rows.length === 0) return [];

  // Fetch Paystack bank list if available for bank code/name resolution
  let bankList: Array<{ name: string; slug: string; code: string }> = [];
  if (paystackSecret) {
    try {
      const res = await fetch("https://api.paystack.co/bank?country=nigeria", {
        headers: { Authorization: `Bearer ${paystackSecret}` },
      });
      const resJson = await res.json();
      if (resJson.status && Array.isArray(resJson.data)) {
        bankList = resJson.data;
      }
    } catch {}
  }

  const seenAccounts = new Set<string>();
  const matches: PastRecipientMatch[] = [];

  for (const row of rows) {
    const acc = String(row.account_number ?? "").trim();
    if (!/^\d{10}$/.test(acc)) continue;
    if (seenAccounts.has(acc)) continue;

    seenAccounts.add(acc);
    const bankVal = String(row.bank ?? "").trim();
    let resolvedBankName = bankVal;
    let resolvedBankCode: string | null = null;

    // Check if bankVal is numeric (bank code e.g. "058") or bank name (e.g. "GTBank")
    if (/^\d+$/.test(bankVal)) {
      resolvedBankCode = bankVal;
      const matchedByCode = bankList.find((b) => b.code === bankVal);
      if (matchedByCode) {
        resolvedBankName = matchedByCode.name;
      }
    } else if (bankVal) {
      const matchedByName = fuzzyMatchBank(bankVal, bankList);
      if (matchedByName.length > 0) {
        resolvedBankName = matchedByName[0].name;
        resolvedBankCode = matchedByName[0].code;
      }
    }

    matches.push({
      recipient_name: row.name || query,
      account_number: acc,
      bank_name: resolvedBankName,
      bank_code: resolvedBankCode,
    });
  }

  return matches;
}

// ─── Main Handler ─────────────────────────────────────────────────────────────
serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const supabaseServiceKey =
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || supabaseAnonKey;
    const paystackSecret = Deno.env.get("PAYSTACK_SECRET_KEY");

    // ── Auth: verify user JWT ─────────────────────────────────────────────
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

    // Database client with Service Role Key for elevated permissions
    const dbClient = createClient(supabaseUrl, supabaseServiceKey);

    // ── Parse request ─────────────────────────────────────────────────────
    const { session_id, message } = await req.json();
    if (!message?.trim()) {
      return new Response(JSON.stringify({ error: "Message is required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ── Handle Session ───────────────────────────────────────────────────
    let currentSessionId = session_id;
    let sessionTitle = "New Conversation";

    if (currentSessionId) {
      const { data: existingSession } = await dbClient
        .from("chat_sessions")
        .select("id, title")
        .eq("id", currentSessionId)
        .eq("user_id", user.id)
        .maybeSingle();

      if (!existingSession) {
        currentSessionId = null;
      } else {
        sessionTitle = existingSession.title;
      }
    }

    if (!currentSessionId) {
      const generatedTitle =
        message.trim().length > 36
          ? `${message.trim().slice(0, 36)}...`
          : message.trim();

      const { data: newSession, error: sessionErr } = await dbClient
        .from("chat_sessions")
        .insert({
          user_id: user.id,
          title: generatedTitle,
          preview: message.slice(0, 100),
          tags: ["Active"],
        })
        .select("id, title")
        .single();

      if (sessionErr || !newSession) {
        console.error("Session creation error:", sessionErr);
        throw new Error(sessionErr?.message || "Failed to create chat session");
      }

      currentSessionId = newSession.id;
      sessionTitle = newSession.title;
    }

    // ── Fetch session history with timestamps & data for transfer context ─
    const { data: historyMessages } = await dbClient
      .from("ai_messages")
      .select("role, content, data, type, created_at")
      .eq("session_id", currentSessionId)
      .is("deleted_at", null)
      .order("created_at", { ascending: true })
      .limit(25);

    const now = new Date();

    const historyContext = (historyMessages ?? [])
      .map((m: any) => {
        const timeTag = formatMessageTime(m.created_at, now);
        let line = `${timeTag} ${m.role === "user" ? "User" : "Easi"}: ${m.content}`;
        if (
          m.data &&
          typeof m.data === "object" &&
          Object.keys(m.data).length > 0
        ) {
          line += `\n[Stored Data: ${JSON.stringify(m.data)}]`;
        }
        if (m.type && m.type !== "text") {
          line += `\n[Message Type: ${m.type}]`;
        }
        return line;
      })
      .join("\n\n");

    // Extract recent active draft transfer state from history (last 15 mins)
    const draftState = extractRecentTransferDraft(historyMessages ?? [], now, 15);

    // ── Fetch financial context ───────────────────────────────────────────
    const [txResult, profileResult] = await Promise.all([
      dbClient
        .from("transactions")
        .select("amount, type, name, bank, account_number, category, narration, date_iso, status, reference")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(20),
      dbClient
        .from("profiles")
        .select("balance, first_name, account_number")
        .eq("id", user.id)
        .single(),
    ]);

    const transactions = txResult.data ?? [];
    const profile = profileResult.data;

    const thisMonthTx = transactions.filter((t: any) => {
      const d = new Date(t.date_iso);
      return (
        d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear()
      );
    });
    const monthlyExpenses = thisMonthTx
      .filter((t: any) => t.type === "debit")
      .reduce((sum: number, t: any) => sum + t.amount, 0);
    const monthlyIncome = thisMonthTx
      .filter((t: any) => t.type === "credit")
      .reduce((sum: number, t: any) => sum + t.amount, 0);

    // ── Build Transfer-Aware Prompt ───────────────────────────────────────
    const prompt = `You are Easi, the in-app conversational payments assistant for a Nigerian banking app.

CURRENT DATE & TIME: ${now.toISOString()} (${now.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true })})

USER CONTEXT:
- Name: ${profile?.first_name ?? "User"}
- Current Balance: ₦${(profile?.balance ?? 0).toLocaleString("en-NG", { minimumFractionDigits: 2 })}
- This Month's Income: ₦${monthlyIncome.toLocaleString("en-NG")}
- This Month's Expenses: ₦${monthlyExpenses.toLocaleString("en-NG")}

ACTIVE DRAFT TRANSFER STATE (collected in recent active session window):
${JSON.stringify(draftState, null, 2)}

Recent Transactions (latest 20):
${JSON.stringify(transactions, null, 2)}

CONVERSATION HISTORY (each message has timestamp & relative age):
${historyContext || "No previous messages in this session."}

USER'S LATEST MESSAGE: ${message}

─── RULES ─────────────────────────────────────────────────────

1) TONE & SMALL TALK
- Casual greetings → respond naturally, then nudge: "Would you like to send money today?"
- Do NOT attempt payment actions during chit-chat unless user explicitly asks.

2) INTENT & ENTITY EXTRACTION & CONTEXT RETENTION
- Intents: send_money, ask_balance, small_talk, cancel, confirm
- Entities: amount, account_number, bank_name, recipient_name
- Amount formats: 12000, 12,000, 12k/12K (→12000), ₦12k, NGN 12k → normalize to integer naira.
- Account number MUST be exactly 10 digits. If invalid, say: "That account number looks invalid — account numbers are 10 digits. Could you re-check it?"
- RECIPIENT LOOKUP BY NAME: If user asks to send money to a name (e.g., 'Send 5k to Daniel' or 'Transfer 10k to Samuel') without providing an account number or bank, extract recipient_name ('Daniel') and amount (5000). The system will search past transactions for '%name%'. If multiple accounts exist for that recipient, ask: "Which of the accounts for [Name]?" with the numbered list.

CRITICAL CONTEXT RETENTION & TIME-AWARENESS RULES:
- Entities (amount, account_number, bank_name) provided in recent messages (last 15 minutes) in the active conversation flow MUST BE MERGED into your data response.
- Example: If ACTIVE DRAFT TRANSFER STATE has account_number: "2265372487" and bank_name: "UBA", and the user's latest message is "16k", you MUST combine all three: amount=16000, account_number="2265372487", bank_name="UBA".
- DO NOT ask for account_number or bank_name again if they were already provided in recent turns!
- If all 3 entities (amount, valid 10-digit account_number, bank_name) exist (from current message or merged with active draft state), set action to "resolve_account"!
- If details were provided long ago (>15 mins) or in a cancelled/different conversation, start a fresh flow.

3) COLLECTING TRANSFER INFO
- Always ask for missing info ONE question at a time.
- If user provides missing info (e.g., amount), acknowledge it while retaining previously provided account & bank details.

4) WHEN TO USE action "resolve_account"
- Set action to "resolve_account" ONLY when you have ALL THREE pieces of info: valid amount, valid 10-digit account_number, AND bank_name.
- Include all three in the data field.
- The system will look up the bank code, resolve the account name, and return results.

5) CONFIRMATION
- After resolution succeeds, present a confirmation card (type: "transfer-confirmation").

6) WHEN TO USE action "initiate_transfer"
- ONLY when user explicitly confirms (says "yes", "confirm", "go ahead", "send it", "proceed", etc.)
- AND the previous assistant message was type "transfer-confirmation" with resolved transfer data.
- Include in data: amount, account_number, bank_code, bank_name, recipient_name.

7) CANCELLATION
- If user says "cancel", "stop", "never mind" during transfer flow → acknowledge and reset. action = "none". Clear draft data.

8) BALANCE INQUIRIES
- Provide balance from user context above.

─── RESPONSE FORMAT ─────────────────────────────────────────────

Return ONLY valid JSON (no markdown fences, no extra text):
{
  "message": "user-facing response text",
  "type": "text" | "transfer-confirmation" | "transfer-result" | "spending-insight" | "transaction-summary" | "transaction-list",
  "action": "none" | "resolve_account" | "initiate_transfer",
  "data": {
    "amount": <number in naira or null>,
    "account_number": "<10-digit string or null>",
    "bank_name": "<string or null>",
    "bank_code": "<string or null>",
    "recipient_name": "<string or null>"
  }
}

CRITICAL RULES FOR action FIELD:
- "none" → small talk, asking questions, collecting info, cancellation, general advice
- "resolve_account" → you have amount + valid 10-digit account_number + bank_name → system will verify
- "initiate_transfer" → user explicitly said yes/confirm to a transfer-confirmation → include ALL fields from previous resolution data`;

    // ── Call Gemini ───────────────────────────────────────────────────────
    const aiResponse = await askGemini(prompt);
    let assistantResponse = parseAssistantResponse(aiResponse);

    // ── Server-Side Entity Merge & Action Promotion ─────────────────────
    const currentData = assistantResponse.data ?? {};
    let mergedAmount = Number(currentData.amount) || draftState.amount || null;
    let mergedAccountNumber =
      (typeof currentData.account_number === "string" &&
      /^\d{10}$/.test(currentData.account_number)
        ? currentData.account_number
        : draftState.account_number) || null;
    let mergedBankName =
      (typeof currentData.bank_name === "string" && currentData.bank_name.trim()
        ? currentData.bank_name.trim()
        : draftState.bank_name) || null;
    let mergedBankCode =
      (typeof currentData.bank_code === "string" && currentData.bank_code.trim()
        ? currentData.bank_code.trim()
        : draftState.bank_code) || null;
    let mergedRecipientName =
      (typeof currentData.recipient_name === "string" &&
      currentData.recipient_name.trim()
        ? currentData.recipient_name.trim()
        : draftState.recipient_name) || null;

    // Check if user is confirming a pending transfer confirmation card
    const trimmedMsg = message.trim().toLowerCase();
    const isConfirmationMsg =
      trimmedMsg === "yes" ||
      trimmedMsg === "confirm" ||
      trimmedMsg === "yes, confirm" ||
      trimmedMsg === "yes, confirm the transfer" ||
      trimmedMsg === "confirm transfer" ||
      trimmedMsg === "go ahead" ||
      trimmedMsg === "proceed" ||
      trimmedMsg === "send it" ||
      trimmedMsg.includes("confirm the transfer") ||
      trimmedMsg.includes("yes, confirm");

    const lastAssistantMsg = [...(historyMessages ?? [])]
      .reverse()
      .find((m: any) => m.role === "assistant");

    const isPendingConfirmationCard =
      lastAssistantMsg && lastAssistantMsg.type === "transfer-confirmation";

    const isConfirming = (isConfirmationMsg && isPendingConfirmationCard) || assistantResponse.action === "initiate_transfer";

    // ── Past Transactions Lookup by Recipient Name ─────────────────────
    if (!isConfirming && !mergedAccountNumber) {
      let recipientQuery = mergedRecipientName || "";
      if (!recipientQuery) {
        const match = message.match(/(?:send|transfer|pay)\s+(?:₦?\d+k?|\d+k?|money)?\s*(?:to)?\s+([a-zA-Z\s]+)/i);
        if (match && match[1]) {
          const candidate = match[1].replace(/\b(at|on|via|bank|in|the|account|to|naira|k)\b/gi, "").trim();
          if (candidate.length >= 2) {
            recipientQuery = candidate;
          }
        }
      }

      if (recipientQuery) {
        console.log("[ask-ai] Searching past transactions for recipient query:", recipientQuery);
        const matches = await searchRecipientInTransactions(
          dbClient,
          user.id,
          recipientQuery,
          paystackSecret,
        );

        if (matches.length === 1) {
          const m = matches[0];
          mergedAccountNumber = m.account_number;
          mergedBankName = m.bank_name;
          mergedBankCode = m.bank_code;
          mergedRecipientName = m.recipient_name;
          console.log("[ask-ai] Found single past transaction match:", m);
        } else if (matches.length > 1) {
          console.log(`[ask-ai] Found ${matches.length} matching past recipients for "${recipientQuery}"`);
          const formattedName = recipientQuery.charAt(0).toUpperCase() + recipientQuery.slice(1);
          const optionsList = matches
            .map((m, i) => `${i + 1}. ${m.recipient_name} - ${m.bank_name} (${m.account_number})`)
            .join("\n");

          assistantResponse = {
            message: `Which of the accounts for ${formattedName}?\n\n${optionsList}`,
            type: "text",
            action: "none",
            data: { amount: mergedAmount, recipient_name: formattedName },
          };
        }
      }
    }

    assistantResponse.data = {
      amount: mergedAmount,
      account_number: mergedAccountNumber,
      bank_name: mergedBankName,
      bank_code: mergedBankCode,
      recipient_name: mergedRecipientName,
    };

    if (isConfirming) {
      console.log(
        "[ask-ai] User confirmed pending transfer -> setting action to initiate_transfer",
      );
      assistantResponse.action = "initiate_transfer";
    } else if (
      assistantResponse.action === "none" &&
      mergedAmount &&
      mergedAmount > 0 &&
      mergedAccountNumber &&
      /^\d{10}$/.test(mergedAccountNumber) &&
      mergedBankName
    ) {
      console.log(
        "[ask-ai] All 3 entities present after merging/past transaction lookup -> promoting action to resolve_account",
      );
      assistantResponse.action = "resolve_account";
    }

    console.log("[ask-ai] Gemini response parsed:", {
      type: assistantResponse.type,
      action: assistantResponse.action,
      hasData: Boolean(assistantResponse.data),
    });

    // ── Execute Actions ──────────────────────────────────────────────────
    if (assistantResponse.action === "resolve_account" && paystackSecret) {
      const data = assistantResponse.data ?? {};
      const accountNumber = String(data.account_number ?? "");
      const bankName = String(data.bank_name ?? "");
      const amount = Number(data.amount) || 0;

      if (!accountNumber || !/^\d{10}$/.test(accountNumber)) {
        assistantResponse = {
          message: "That account number looks invalid — account numbers are 10 digits. Could you re-check it?",
          type: "text",
          action: "none",
          data: { ...data, account_number: null },
        };
      } else if (!bankName) {
        assistantResponse = {
          message: "Which bank is the account with?",
          type: "text",
          action: "none",
          data: { amount, account_number: accountNumber },
        };
      } else if (!amount || amount <= 0) {
        assistantResponse = {
          message: "How much would you like to send?",
          type: "text",
          action: "none",
          data: { account_number: accountNumber, bank_name: bankName },
        };
      } else {
        try {
          // Step A: Fetch bank list
          console.log("[ask-ai] Fetching bank list...");
          const bankListRes = await fetch(
            "https://api.paystack.co/bank?country=nigeria",
            { headers: { Authorization: `Bearer ${paystackSecret}` } },
          );
          const bankListData = await bankListRes.json();

          if (!bankListData.status || !bankListData.data?.length) {
            throw new Error("Could not retrieve bank list from payment provider");
          }

          // Step B: Match bank by code first, then fuzzy match by name
          const bankCodeFromData = String(data.bank_code ?? "");
          const codeToTry = (bankCodeFromData && /^\d+$/.test(bankCodeFromData))
            ? bankCodeFromData
            : (/^\d+$/.test(bankName) ? bankName : null);

          let matchedBanks: Array<{ name: string; slug: string; code: string }> = [];

          if (codeToTry) {
            const byCode = bankListData.data.find(
              (b: any) => b.code === codeToTry || b.code === codeToTry.padStart(3, "0"),
            );
            if (byCode) {
              matchedBanks = [byCode];
            }
          }

          if (matchedBanks.length === 0) {
            matchedBanks = fuzzyMatchBank(bankName, bankListData.data);
          }

          console.log("[ask-ai] Bank match results:", {
            query: bankName,
            bankCodeFromData,
            codeToTry,
            matchCount: matchedBanks.length,
            matches: matchedBanks.map((b) => b.name).slice(0, 5),
          });

          if (matchedBanks.length === 0) {
            assistantResponse = {
              message: `I couldn't find a bank matching "${bankName}". Please select your recipient's bank below:`,
              type: "bank-selection",
              action: "none",
              data: { amount, account_number: accountNumber, attempted_bank: bankName },
            };
          } else if (matchedBanks.length > 3) {
            // Too many matches - ask to be more specific
            const topBanks = matchedBanks.slice(0, 5).map((b) => b.name);
            assistantResponse = {
              message: `I found several banks matching "${bankName}". Did you mean one of these?\n\n${topBanks.map((n, i) => `${i + 1}. ${n}`).join("\n")}\n\nPlease type the exact bank name.`,
              type: "text",
              action: "none",
              data: { amount, account_number: accountNumber, bank_name: bankName },
            };
          } else {
            // Use the first match (or single match)
            const selectedBank = matchedBanks[0];

            // Step C: Resolve account
            console.log("[ask-ai] Resolving account:", {
              account_number: accountNumber,
              bank_code: selectedBank.code,
              bank_name: selectedBank.name,
            });

            const resolveRes = await fetch(
              `https://api.paystack.co/bank/resolve?account_number=${encodeURIComponent(accountNumber)}&bank_code=${encodeURIComponent(selectedBank.code)}`,
              { headers: { Authorization: `Bearer ${paystackSecret}` } },
            );
            const resolveData = await resolveRes.json();

            if (!resolveData.status || !resolveData.data?.account_name) {
              assistantResponse = {
                message: `I couldn't verify account ${accountNumber} at ${selectedBank.name}. ${resolveData.message || "Please double-check the account number and bank."} Would you like to try again?`,
                type: "text",
                action: "none",
                data: { amount, account_number: accountNumber, bank_name: selectedBank.name, bank_code: selectedBank.code },
              };
            } else {
              // Step D: Present confirmation
              const resolvedName = resolveData.data.account_name;
              const fee = 10.75;
              const total = amount + fee;

              assistantResponse = {
                message: `I'll send ₦${amount.toLocaleString("en-NG")} to ${resolvedName} — Account ${accountNumber} at ${selectedBank.name}.\n\nAmount: ₦${amount.toLocaleString("en-NG")}\nFee: ₦${fee.toFixed(2)}\nTotal: ₦${total.toLocaleString("en-NG")}\n\nConfirm this transfer?`,
                type: "transfer-confirmation",
                action: "none",
                data: {
                  amount,
                  account_number: accountNumber,
                  bank_name: selectedBank.name,
                  bank_code: selectedBank.code,
                  recipient_name: resolvedName,
                  fee,
                  total,
                },
              };
            }
          }
        } catch (err: any) {
          console.error("[ask-ai] Resolution error:", err?.message);
          assistantResponse = {
            message: `I ran into a problem verifying that account: ${err?.message || "Unknown error"}. Would you like to try again?`,
            type: "text",
            action: "none",
            data: { amount, account_number: accountNumber, bank_name: bankName },
          };
        }
      }
    }

    if (assistantResponse.action === "initiate_transfer" && paystackSecret) {
      const data = assistantResponse.data ?? {};
      let amount = Number(data.amount) || 0;
      let accountNumber = String(data.account_number ?? "");
      let bankCode = String(data.bank_code ?? "");
      let bankName = String(data.bank_name ?? "");
      let recipientName = String(data.recipient_name ?? "");

      // If data is missing from AI response, try to extract from the most recent
      // transfer-confirmation message in conversation history
      if (!amount || !accountNumber || !bankCode || !recipientName) {
        const lastConfirmation = (historyMessages ?? [])
          .filter((m: any) => m.type === "transfer-confirmation" && m.data)
          .pop();
        if (lastConfirmation?.data) {
          const prevData = lastConfirmation.data;
          amount = amount || Number(prevData.amount) || 0;
          accountNumber = accountNumber || String(prevData.account_number ?? "");
          bankCode = bankCode || String(prevData.bank_code ?? "");
          bankName = bankName || String(prevData.bank_name ?? "");
          recipientName = recipientName || String(prevData.recipient_name ?? "");
        }
      }

      if (!amount || !accountNumber || !bankCode || !recipientName) {
        assistantResponse = {
          message: "I seem to have lost the transfer details. Could you start the transfer again? Just tell me who you'd like to send to.",
          type: "text",
          action: "none",
          data: null,
        };
      } else {
        try {
          // Call the project's transfer function
          const transferUrl = `${supabaseUrl}/functions/v1/transfer`;
          console.log("[ask-ai] Initiating transfer:", {
            amount,
            accountNumber,
            bankCode,
            recipientName,
          });

          const transferRes = await fetch(transferUrl, {
            method: "POST",
            headers: {
              Authorization: req.headers.get("Authorization")!,
              "Content-Type": "application/json",
              apikey: supabaseAnonKey,
            },
            body: JSON.stringify({
              recipientAccountNumber: accountNumber,
              recipientBankCode: bankCode,
              recipientName: recipientName,
              amount: amount,
              reason: `Transfer to ${recipientName}`,
            }),
          });

          const transferData = await transferRes.json();
          console.log("[ask-ai] Transfer response:", {
            success: transferData.success,
            hasError: Boolean(transferData.error),
          });

          if (transferData.success || transferData.data) {
            const ref = transferData.data?.reference ?? "";
            const balanceAfter = transferData.data?.balance_after;
            assistantResponse = {
              message: `✅ Transfer initiated! ₦${amount.toLocaleString("en-NG")} is being sent to ${recipientName} at ${bankName}.\n\nReference: ${ref}\nStatus: Pending\n${typeof balanceAfter === "number" ? `\nNew Balance: ₦${balanceAfter.toLocaleString("en-NG", { minimumFractionDigits: 2 })}` : ""}\n\nYou'll be notified once it's confirmed. Would you like to send more money or do anything else?`,
              type: "transfer-result",
              action: "none",
              data: {
                amount,
                account_number: accountNumber,
                bank_name: bankName,
                bank_code: bankCode,
                recipient_name: recipientName,
                reference: ref,
                status: "pending",
                balance_after: balanceAfter ?? null,
              },
            };
          } else {
            assistantResponse = {
              message: `❌ Transfer failed: ${transferData.error || "Something went wrong"}. Your balance has not been charged. Would you like to try again?`,
              type: "text",
              action: "none",
              data: {
                amount,
                account_number: accountNumber,
                bank_name: bankName,
                bank_code: bankCode,
                recipient_name: recipientName,
                error: transferData.error,
              },
            };
          }
        } catch (err: any) {
          console.error("[ask-ai] Transfer error:", err?.message);
          assistantResponse = {
            message: `❌ I encountered an error processing the transfer: ${err?.message || "Unknown error"}. Your balance has not been charged. Would you like to try again?`,
            type: "text",
            action: "none",
            data: null,
          };
        }
      }
    }

    // ── Persist user & assistant messages ────────────────────────────────
    const { data: existingUserMsg } = await dbClient
      .from("ai_messages")
      .select("id")
      .eq("session_id", currentSessionId)
      .eq("role", "user")
      .eq("content", message)
      .maybeSingle();

    if (!existingUserMsg) {
      await dbClient.from("ai_messages").insert({
        user_id: user.id,
        session_id: currentSessionId,
        role: "user",
        type: "text",
        content: message,
      });
    }

    // Insert assistant response with data for transfer context
    await dbClient.from("ai_messages").insert({
      user_id: user.id,
      session_id: currentSessionId,
      role: "assistant",
      type: assistantResponse.type,
      content: assistantResponse.message,
      data: assistantResponse.data,
    });

    // Update session timestamp & preview
    await dbClient
      .from("chat_sessions")
      .update({
        updated_at: new Date().toISOString(),
        preview: assistantResponse.message.slice(0, 100),
      })
      .eq("id", currentSessionId);

    return new Response(
      JSON.stringify({
        success: true,
        session_id: currentSessionId,
        session_title: sessionTitle,
        message: assistantResponse.message,
        type: assistantResponse.type,
        data: assistantResponse.data,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (e: any) {
    console.error("Ask-AI Error:", e);
    return new Response(JSON.stringify({ success: false, error: e.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
