# Easi AI — Step-by-Step Setup & Deployment Guide

This guide walks you step-by-step through setting up **Supabase**, **Paystack**, **Gemini AI**, deploying your **Edge Functions**, and running the app.

---

## Table of Contents
1. [Step 1: Set Up Supabase Project & Database](#step-1-set-up-supabase-project--database)
2. [Step 2: Get your Paystack Secret Key](#step-2-get-your-paystack-secret-key)
3. [Step 3: Get your Gemini API Key](#step-3-get-your-gemini-api-key)
4. [Step 4: Configure App Environment Variables](#step-4-configure-app-environment-variables)
5. [Step 5: Deploy Supabase Edge Functions](#step-5-deploy-supabase-edge-functions)
6. [Step 6: Configure Paystack Webhook](#step-6-configure-paystack-webhook)
7. [Step 7: Run the Expo App](#step-7-run-the-expo-app)

---

## Step 1: Set Up Supabase Project & Database

1. Go to [https://supabase.com](https://supabase.com) and log in or create a free account.
2. Click **"New Project"**.
   - **Name**: `easi-ai`
   - **Database Password**: Choose a secure password (save it!).
   - **Region**: Choose a location near your target users (e.g. Frankfurt or London).
   - Click **"Create new project"** and wait ~2 minutes for it to initialize.

3. **Run Database Migration**:
   - In the Supabase dashboard sidebar, click **SQL Editor**.
   - Click **"New Query"**.
   - Copy the entire contents of [`supabase/migrations/001_initial.sql`](file:///Users/abbey/Projects/easi-ai/supabase/migrations/001_initial.sql) and paste it into the SQL Editor.
   - Click **"Run"** (bottom right).
   - Confirm you see `Success. No rows returned`.

4. **Get Supabase API Keys**:
   - Go to **Project Settings** (gear icon) → **API**.
   - Copy your **Project URL** (`https://xxxxxxxx.supabase.co`).
   - Copy your **`anon` `public` key** (`eyJhbGciOi...`).
   - Copy your **`service_role` `secret` key** (needed for Edge Functions).

---

## Step 2: Get your Paystack Secret Key

1. Go to [https://dashboard.paystack.com](https://dashboard.paystack.com) and log in (or create an account).
2. Go to **Settings** → **API Keys & Webhooks**.
3. Copy your **Secret Key** (`sk_test_xxxxxxxxxxxxxxxx` for testing, or `sk_live_xxxx` for production).
4. **Enable Transfers / Activate Business**:
   - Go to **Settings** → **Preferences** → **Transfers** (or **Transfer Control**) and ensure Transfers/Payouts are enabled.
   - If your account is in Test or Live mode, complete any pending compliance/profile steps in **Settings** → **Compliance** so your business status is active.
   - If Paystack transfers return `"You cannot initiate third party payouts because your business is inactive"`, complete your business activation on Paystack or reach out to Paystack Support to enable third-party payouts on your account.


---

## Step 3: Get your Gemini API Key

1. Go to [https://aistudio.google.com](https://aistudio.google.com) (Google AI Studio).
2. Click **"Get API key"** → **"Create API key"**.
3. Copy your **Gemini API Key** (`AIzaSy...`).

---

## Step 4: Configure App Environment Variables

In your project root directory (`/Users/abbey/Projects/easi-ai`):

1. Create a file named `.env`:
   ```bash
   cp .env.example .env
   ```

2. Open `.env` and fill in your Supabase credentials:
   ```env
   EXPO_PUBLIC_SUPABASE_URL=https://xxxxxxxx.supabase.co
   EXPO_PUBLIC_SUPABASE_ANON_KEY=eyJhbGciOi...
   ```

---

## Step 5: Deploy Supabase Edge Functions

### 1. Install Supabase CLI (if not installed)
```bash
brew install supabase/tap/supabase
```

### 2. Login to Supabase CLI
```bash
supabase login
```

### 3. Link project to CLI
```bash
supabase link --project-ref YOUR_PROJECT_ID
```
*(Replace `YOUR_PROJECT_ID` with the ID from your Supabase URL `https://YOUR_PROJECT_ID.supabase.co`)*

### 4. Set Edge Function Secrets
Set your secrets in Supabase dashboard under **Settings** → **Edge Functions** → **Secrets**, or run:
```bash
supabase secrets set GEMINI_API_KEY=AIzaSyxxxxxxxxxxxxxxxxx
supabase secrets set PAYSTACK_SECRET_KEY=sk_test_xxxxxxxxxxxxxxxxx
supabase secrets set SUPABASE_URL=https://xxxxxxxx.supabase.co
supabase secrets set SUPABASE_SERVICE_ROLE_KEY=eyJhbGciOi...
```

### 5. Deploy Edge Functions
From the root of your project:
```bash
supabase functions deploy ask-ai --no-verify-jwt
supabase functions deploy create-virtual-account --no-verify-jwt
supabase functions deploy transfer --no-verify-jwt
supabase functions deploy paystack-webhook --no-verify-jwt
```

---

## Step 6: Configure Paystack Webhook

1. Copy your deployed `paystack-webhook` URL from the Supabase CLI output:
   `https://xxxxxxxx.supabase.co/functions/v1/paystack-webhook`
2. Go to your **Paystack Dashboard** → **Settings** → **API Keys & Webhooks**.
3. Under **Test Webhook URL** (or Live Webhook URL), paste the URL above.
4. Click **"Save Changes"**.

---

## Step 7: Run the Expo App

Start your Expo development server:
```bash
npx expo start
```

- Press `i` to open in iOS Simulator (Face ID simulated via Simulator menu: **Features → Face ID → Enrolled**).
- Press `a` to open in Android Emulator (Fingerprint simulated via emulator settings).
- Scan QR code with Expo Go on a physical phone.

---

## Verification Flow

1. **Sign Up**: Create an account with a new email/password and complete the 6-digit PIN.
2. **Virtual Account**: A dedicated Paystack bank account number will be generated and saved to your profile.
3. **Biometrics Prompt**: You'll be prompted to enable Face ID / Fingerprint immediately after signup and login.
4. **Biometric Login**: Log out and tap "Use Face ID or Fingerprint" to verify fast biometric sign in.
5. **AI Chat**: Type *"How much can I spend on food this month?"* or *"Analyze my spending"*. The app invokes the `ask-ai` Edge Function, queries your transactions in Supabase, and streams Gemini's AI response!

---

## Troubleshooting

### Paystack Error: "You cannot initiate third party payouts because your business is inactive..."
- **Cause**: Paystack's API rejected the transfer because the Paystack business account attached to your `PAYSTACK_SECRET_KEY` has not enabled transfers/payouts or has pending business activation/compliance.
- **Fix**:
  1. Log into your [Paystack Dashboard](https://dashboard.paystack.com).
  2. Navigate to **Settings** → **Preferences** → **Transfers** (or **Transfer Control**) and toggle Transfers on.
  3. Navigate to **Settings** → **Compliance** (or complete the dashboard onboarding steps) to submit required business details to activate payouts.
  4. If using test keys (`sk_test_...`), verify that your secret key in Supabase Edge Function secrets matches your active Paystack account: `supabase secrets set PAYSTACK_SECRET_KEY=sk_test_...`.
  5. If you are in live mode, contact Paystack Support to enable third-party payouts on your registered business profile.

