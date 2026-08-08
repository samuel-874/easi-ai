# Production Banking Application — Agent Rules & Guidelines

1. **Expo v54 Documentation**:
   - Read the exact versioned docs at https://docs.expo.dev/versions/v54.0.0/ before writing Expo code.

2. **NO Mock Financial Data or Synthetic Mutations**:
   - This is a production banking application.
   - **NEVER** generate fake/synthetic account numbers (e.g. `99...`, hardcoded NUBANs).
   - **NEVER** assign fake user balances (e.g. adding ₦100,000 or arbitrary money to user profiles).
   - Account numbers, bank names, and wallet balances **MUST** originate strictly from authoritative backend responses (Paystack APIs & Supabase DB records).
