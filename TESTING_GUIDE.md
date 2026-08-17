# 🧪 Easi AI — Testing Guide & Manual

This guide outlines how to run, write, and debug automated tests in the **Easi AI** banking application.

---

## 🚀 Quick Start

To run the automated test suite:

```bash
# Run all unit and integration tests
npm test

# Run tests in watch mode (interactive during development)
npm run test:watch

# Generate code coverage report
npm run test:coverage

# Run tests in CI mode (optimized for build pipelines)
npm run test:ci
```

---

## 📁 Test Architecture & Structure

Tests are located in the `__tests__/` directory, mirroring the structure of the source code:

```
easi-ai/
├── __tests__/
│   ├── components/
│   │   └── pin-input.test.tsx          # PinInput UI component & ref interactions
│   └── lib/
│       ├── biometrics.test.ts          # Face ID, Touch ID & SecureStore credentials
│       ├── fee.test.ts                 # Tiered transfer fees, stamp duty (EMTL), deposit caps
│       ├── pin.test.ts                 # SHA-256 hashing & backward-compatible PIN verification
│       ├── settings-repository.test.ts # SQLite settings table operations
│       ├── settings-service.test.ts    # Theme and password-free login settings
│       └── theme-context.test.tsx      # ThemeProvider & useTheme hook tests
├── jest.config.js                      # Jest Expo configuration & path aliases
├── jest.setup.js                       # Native module mocks (SecureStore, Biometrics, Reanimated)
└── package.json                        # Test scripts and dependencies
```

---

## 🎯 Test Suites Breakdown

### 1. PIN Security & Verification (`__tests__/lib/pin.test.ts`)
- **`hashPin`**:
  - Verifies deterministic, collision-resistant SHA-256 hex output (64 characters).
  - Validates trimming of surrounding whitespace.
  - Tests 4-digit and 6-digit PIN inputs.
- **`verifyPin`**:
  - Verifies backward compatibility with plaintext PINs.
  - Verifies SHA-256 hashed PIN comparisons (case-insensitive).
  - Validates rejection of incorrect PINs.
  - Safely handles `null`, `undefined`, empty, and whitespace-only values.

### 2. Fee & Stamp Duty Calculations (`__tests__/lib/fee.test.ts`)
- **Deposit Fee (`calculateDepositFee`)**:
  - Validates standard 1.5% fee on incoming deposits.
  - Enforces the strict **₦340 max fee cap** on high amounts.
  - Tests decimal rounding and boundary values (0, negative, NaN).
- **Transfer Fee Breakdown (`calculateTransferFeeBreakdown`)**:
  - **Tier 1 (≤ ₦5,000)**: ₦10 fee, ₦0 stamp duty.
  - **Tier 2 (₦5,001 – ₦50,000)**:
    - Below ₦10,000: ₦25 fee, ₦0 stamp duty.
    - ₦10,000 and above: ₦25 fee + **₦60 stamp duty** = ₦85 total.
  - **Tier 3 (> ₦50,000)**: ₦60 fee + **₦60 stamp duty** = ₦120 total.
  - Verifies exact boundaries (₦5,000 vs ₦5,001, ₦9,999 vs ₦10,000, ₦50,000 vs ₦50,001).

### 3. Biometrics & Secure Storage (`__tests__/lib/biometrics.test.ts`)
- **Hardware & Enrollment Check (`checkBiometricSupport`)**:
  - Detects Face ID, Touch ID, Fingerprint, or Iris.
  - Gracefully recovers from hardware/permission errors.
- **Biometric Prompting (`authenticateWithBiometrics`)**:
  - Validates success and cancellation/failure handling.
- **SecureStore Credential Storage**:
  - Tests saving, retrieving, enabling/disabling flags, and clearing credentials upon logout.

### 4. Settings Management (`__tests__/lib/settings-service.test.ts` & `settings-repository.test.ts`)
- Tests default system theme fallback.
- Validates synchronous and asynchronous theme reading and persistence.
- Validates password-free biometric login toggle logic.
- Verifies SQLite storage fallback resilience on DB exceptions.

### 5. Theme Context Provider (`__tests__/lib/theme-context.test.tsx`)
- Verifies `ThemeProvider` supplies accurate `LightColors` and `DarkColors` tokens.
- Tests dynamic toggling between light and dark themes.
- Validates exception handling when `useTheme` is invoked outside provider hierarchy.

### 6. PIN Input UI Component (`__tests__/components/pin-input.test.tsx`)
- Verifies rendering of configurable PIN dot lengths.
- Tests `onChange` and `onComplete` triggers upon entering digits.
- Verifies input filtering (rejecting non-numeric inputs).
- Verifies haptic feedback triggers on error state.
- Tests imperative `inputRef` API (`focus`, `blur`, `clear`).

---

## 🛠️ How to Target Specific Tests

You can filter and run specific test suites or individual tests using Jest filters:

```bash
# Run only PIN tests
npx jest pin

# Run only fee calculation tests
npx jest fee

# Run only biometrics tests
npx jest biometrics

# Run only UI component tests
npx jest pin-input

# Run a specific test by its description name (-t flag)
npx jest -t "should cap the deposit fee at ₦340"
```

---

## 🧩 Mocking Architecture in `jest.setup.js`

To test React Native and Expo components without physical device hardware, `jest.setup.js` provides lightweight, in-memory mocks:

1. **`expo-secure-store`**:
   Backed by an in-memory `Map` that resets before every test (`beforeEach`), simulating encrypted device storage.
2. **`expo-local-authentication`**:
   Mocks hardware checks, enrollment status, biometric types, and authentication dialog responses.
3. **`expo-haptics`**:
   Spies on haptic feedback methods (`notificationAsync`, `impactAsync`, `selectionAsync`).
4. **`react-native-reanimated`**:
   Provides mock shared values, timing, spring, and sequence animations without needing native UI threads.

---

## ⚠️ Banking App Testing Rules

1. **No Synthetic Mutations**:
   - Never inject fake hardcoded account numbers (e.g. `99...`) or artificial wallet balances into production application code.
   - All tests use controlled unit inputs and verify pure calculation functions.
2. **Deterministic Security**:
   - Always verify that crypto and hashing functions (e.g., `hashPin`) match standard SHA-256 test vectors.

---

## 📊 Continuous Integration (CI)

When deploying or pushing code, CI pipelines can run:

```bash
npm run test:ci
```

This runs Jest in `--ci --maxWorkers=2` mode, returning non-zero exit codes on any failure.
