# Easi — Chat-Native Banking App
## Feature Spec: Conversational Interface

---

## 1. Overview

Easi is a chat-first banking app. Instead of navigating menus and forms, users type or speak natural requests — "send 12k to Mayowa," "how much have I spent on data?" — and the app responds conversationally, with structured UI elements (summary cards, tap-to-confirm lists) rendered inline in the chat thread.

The core design principle: **every banking action should feel like sending a message, not filling out a form.**

---

## 2. Persistent Header (Balance & Account Info)

A slim, non-intrusive header pinned to the top of the chat screen, always visible without taking up significant vertical space.

**Contents:**
- Available balance (e.g. `₦248,300.00`)
- Account number
- Bank name

**Design notes:**
- Should collapse to a single compact row (think: a slim status bar, not a card/hero section)
- Consider a tap-to-reveal or tap-to-copy interaction on the account number
- Balance should optionally support a "hide balance" toggle (eye icon) for privacy in public
- This header persists across all chat scroll positions — it doesn't scroll away with the conversation

---

## 3. Chat-to-Transfer

### 3.1 Basic flow
User types a transfer command in natural language:

> "Send 12k to Mayowa"

**Resolution logic:**
1. Parse amount (`12k` → ₦12,000) and recipient name (`Mayowa`)
2. Search the user's transaction history for prior transfers to any contact matching "Mayowa"
3. **If exactly one match** → proceed straight to the transaction summary (Section 3.2)
4. **If multiple matches** (e.g. "Mayowa Adekunle" and "Mayowa Bello") → show a tappable list of matching past recipients, each with enough distinguishing info (full name, bank, last transaction date/amount) to disambiguate
5. **If no match** → prompt the user to provide account number/bank, or offer to search contacts/recent payees

### 3.2 Transaction summary
On tapping a resolved recipient (or after entering account details), show a summary card inline in the chat — similar to Opay's confirmation screen:
- Recipient name
- Bank name
- Account number
- Amount
- Any transfer fee
- "Proceed" button

### 3.3 Confirm & pay
Two ways to confirm:
- **Tap "Proceed"** → triggers Face ID / fingerprint prompt → on success, payment executes
- **Say/type "proceed"** (voice or text) → same effect, skipping the button tap entirely — the biometric prompt fires immediately

This means confirmation can be entirely hands-free/voice-driven if the user prefers, or a single tap.

---

## 4. Snap-to-Pay (Account Number by Camera)

User can point their camera at a written or displayed account number (e.g. on an invoice, a screen, a handwritten note) and the app extracts it via OCR.

**Flow:**
1. User taps a camera/snap icon in the chat composer
2. OCR extracts account number (and bank name, if visible/inferable)
3. If bank isn't detected, app resolves it via the account number (NIBSS lookup) or asks the user to select from a list
4. Proceeds to the standard transaction summary (Section 3.2)

---

## 5. Multi-Recipient Transfers

Users can send money to multiple people in a single command, either by contact name or by raw account details.

**By name:**
> "Transfer 12k to Mayowa, Samuel and Tolani Abiodun"

**By account number:**
> "Transfer 12k to 2265372487 UBA, 9163065907 Opay"

**Behavior:**
- Each recipient is resolved independently using the same logic as single transfers (Section 3.1) — ambiguous names trigger their own disambiguation list
- The amount applies **per recipient** unless the user specifies a total to split (this should be clarified in the confirmation summary either way — e.g. "₦12,000 to each of 3 recipients — ₦36,000 total")
- Summary screen shows all recipients in one card/list with individual amounts and a combined total
- Single biometric confirmation authorizes the entire batch

---

## 6. Conversational Insights & Queries

Users can ask natural-language questions about their spending and transaction history, and get friendly, narrative answers — not just raw tables.

**Example prompts:**
- "Show me all my transactions this month"
- "How much have I sent on data?"

**Example response style:**

> You've spent about ₦120k on data this year — ₦12k this month, ₦15k last month. You even hit ₦60k in one go back in February 😄 (must've been a good month!)

**Design notes:**
- Responses should feel like a person summarizing your finances, not a report generator — friendly tone, light personality, occasional emoji
- Should still allow a "show me the full breakdown" follow-up that renders an actual itemized list/table when the user wants detail
- Category detection (e.g. "data," "transport," "food") likely needs either merchant-tagging logic or an LLM classification pass over transaction descriptions
- Time ranges should be flexible: "this month," "last 3 months," "this year," specific months by name, etc.

---

## 7. Open Questions / Things to Decide Next

- How does contact/payee history get built — from past transfers only, or also from phone contacts synced with bank details?
- Voice input: is "proceed" by voice always-listening, or does the user need to explicitly activate a mic each time?
- For multi-recipient transfers, how are partial failures handled (e.g. 2 of 3 succeed, 1 fails due to invalid account)?
- Should the balance-hide toggle be remembered per session or per app-open?
- Data source/categorization engine for spend-insight queries — rule-based tagging vs. AI classification of transaction narrations?

---

*This spec is written to be handed to an AI coding tool (Lovable, Bolt, Cursor) or a dev team as a feature-level brief. Screens, API contracts, and data models can be broken out into a follow-up technical PRD once these flows are locked.*