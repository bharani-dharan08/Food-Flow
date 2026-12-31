# FoodFlow Intelligence

Hyperlocal food discovery, PriceLock final-price transparency, KitchenSync preparation-aware delivery windows, and restaurant margin intelligence built for an India pilot market (`INR ₹`, `Asia/Kolkata`).

## Architecture Overview

- **Frontend (`src/`)**: React 19 + TypeScript + Tailwind CSS v4 + React Router.
  - Pure integer-paise domain engine in `src/domain/`:
    - `pricelock.ts`: Itemized price totals (items, variants, discounts with funding source, packaging, delivery, platform fee, 5% GST), max-budget ranking, and checkout delta detection.
    - `kitchensync.ts`: Order lifecycle transition validation (`PENDING_CONFIRMATION -> ACCEPTED -> PREPARING -> READY_FOR_PICKUP -> PICKED_UP -> IN_TRANSIT -> DELIVERED`, plus `REJECTED`, `CANCELLED`, `DELIVERY_FAILED`, `REFUND_PENDING`, `REFUNDED`) and rules-based preparation-aware delivery windows.
    - `features.ts`: Meal OS deterministic planner, Neighbourhood Food Pool fee-splitting, ProfitPilot contribution-margin analytics & CSV export, RescueWindow atomic surplus reservation + expiry blocking, and TrustTrace policy refund eligibility checks.
    - `intelligenceEngine.ts` & `intelligenceSamples.ts`: Client-side 3-month order CSV ingestion, configurable schema mapping & timezone handling, pre-cleaning data profiler, non-destructive record-level cleaning pipeline, analytical answers A–E (city delivery times, 24h peak demand, SLA/deadline lateness, ≥10-order qualified top 3 restaurants, evidence-separated operational recommendations), and formula-safe CSV/Markdown exports.
- **Backend (`server.ts`)**: Express server running on port `3000` with Vite middleware in development and static serving from `dist/` in production.
  - `/api/health`: Exposes runtime configuration status (Firebase, Gemini, payment/routing pilot boundaries).
  - `/api/pricing/calculate`: Server-side PriceLock recalculation + in-memory idempotency guard + KitchenSync window calculation.
  - `/api/orders/validate-transition`: Role-aware state transition validator.
  - `/api/ai/*`: Server-side `@google/genai` (`ai.interactions.create` with `gemini-4-hydrogen`, `store: false`) endpoints for meal search, meal plan explanations, EN/Tamil assistant, restaurant summary, support triage, and anonymized `/api/ai/intelligence-brief`—each backed by deterministic fallbacks when `GEMINI_API_KEY` is unset or times out.
- **Firebase & Security (`firestore.rules`, `firebase-blueprint.json`)**:
  - Client Firebase SDK connects to the provisioned Firestore database (`firebase-applet-config.json`) with Google Sign-In (`signInWithPopup`).
  - Least-privilege `firestore.rules` enforce owner-only reads/writes on user profiles, private order data, immutable audit logs, role self-escalation prevention, and strict surplus stock transitions.

## Data Intelligence Engine (`/admin/intelligence`, `/intelligence`)

- **Upload Formats & Security**: Accepts CSV uploads up to `5 MB` and `50,000` rows, parsed entirely in browser memory (never persisted to Firestore automatically; use `Clear dataset` to wipe state). Excel `.xlsx`/`.xls` files are rejected cleanly with guidance to export UTF-8 CSV first (and a documented upgrade path to add an audited sheet parser such as `exceljs` or `read-excel-file` without formula/macro execution). CSV exports sanitize leading formula characters (`=`, `+`, `-`, `@`, tab, carriage return) against spreadsheet formula injection.
- **Privacy**: `/api/ai/intelligence-brief` strictly validates anonymized summary statistics via `zod`—raw uploaded CSV rows, order IDs, timestamps, and customer fields never leave the browser.

## Pilot Sandbox vs Live Firebase Mode

- **Signed-out Pilot Sandbox (`DEMO DATA · PILOT SANDBOX`)**: Allows exploring Customer, Restaurant Partner, Delivery Partner, and Admin portals immediately with synthetic pilot data (`src/services/seedData.ts`) without bypassing live Firebase security rules.
- **Signed-in Live Mode**: Uses Firebase Authentication (Google Sign-In). New users are always created with `role: "customer"`. Bootstrapped admin account (`ashwinsivasamy08@gmail.com`) is enforced in `firestore.rules`.

## Integrations Requiring External Keys or Future Approval

- **Payments**: Disabled in MVP Phase 1 (`PILOT_SIMULATED_ONLY`). Adding live Indian payments (e.g. Razorpay) requires merchant API keys, webhook signature verification on `server.ts`, and explicit cost/gateway approval.
- **Email / SMS / Phone OTP**: Email/Password and Phone OTP providers are not activated on the default Firebase setup; enabling Phone OTP requires Firebase billing/quota review.
- **Live GPS / Maps Routing**: Delivery windows use KitchenSync rules-based estimates; live courier GPS and Google Maps distance matrices are deferred to a later phase.
- **Gemini AI**: Set `GEMINI_API_KEY` in the AI Studio Secrets panel to enable live Gemini responses; otherwise deterministic server fallbacks handle all AI routes cleanly.

## Verification Commands

```bash
# Unit & security-rules logic tests (16 tests)
npx --yes tsx --test src/domain/foodflow.test.ts src/domain/intelligenceEngine.test.ts firestore.rules.test.ts

# Production build & lint
npm run build
npm run lint

# Firestore rules lint
npx eslint firestore.rules
```
