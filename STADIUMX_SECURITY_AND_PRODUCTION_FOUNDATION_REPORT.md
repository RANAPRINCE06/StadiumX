# StadiumX — Security & Production Foundation Report

**Date:** 2026-12-29  
**Repository:** `c:\Users\Prince\Desktop\StadiumX`  
**Branch / Baseline HEAD:** `main` @ `64988f5` (no commits, pushes, or deployments performed)  
**Scope:** Eliminate critical security vulnerabilities, retire the unsafe Express prototype, harden Firestore rules, enforce fail-fast ticket signing and production Spring Boot configuration, verify Stripe safety, and document deployment architecture. Zero new features, zero UI redesign, zero NMS model changes, zero Flyway migration edits.

---

## 1. Vulnerabilities Found & Remediated

| # | Severity | Area | Vulnerability Found | Fix Applied |
|---|---|---|---|---|
| 1 | **CRITICAL** | Express / Vercel (`server/`, `api/index.ts`, `vercel.json`) | Publicly exposed by `vercel.json` `/api/(.*)` rewrite: CORS allowed **every origin in both branches** (`callback(null, true)`); `/api/tickets/validate-gate` unconditionally returned `valid: true, ENTRY_GRANTED`; `/api/tickets/generate-qr` signed unauthenticated payloads with hardcoded secret fallback; `/api/payments/webhook` accepted unsigned JSON when secret unset; unauthenticated `/api/ai/query` & console-log-only `/api/notifications`. | **Entire Express prototype retired (`server/`, `api/index.ts` deleted)**; `/api/(.*)` rewrite removed from [vercel.json](file:///c:/Users/Prince/Desktop/StadiumX/vercel.json); Express wrapper functions removed from [api.ts](file:///c:/Users/Prince/Desktop/StadiumX/src/shared/lib/api.ts). |
| 2 | **CRITICAL** | Firestore Rules ([firestore.rules](file:///c:/Users/Prince/Desktop/StadiumX/firestore.rules)) | Users could self-assign `role: 'admin'` / `'staff'` on `users/{uid}` create; `isAdmin()`/`isStaff()` trusted unverified `@stadiumx.com` email regex; any signed-in user could create/modify/delete `events/*/seats/*` and forge `tickets/{id}`; owners could overwrite `totalAmount`/`status` on `bookings` and `orders`. | Tightened all 6 collections: default deny-all, zero email-domain regexes, `role == 'user'` enforced on create, owner updates restricted strictly to `displayName`/`updatedAt` (users) and `pending → cancelled` status only (orders); client writes **denied** on `events/*/seats/*`, `bookings`, and `tickets`. |
| 3 | **HIGH** | QR Credential Signing ([TicketCredentialService.java](file:///c:/Users/Prince/Desktop/StadiumX/backend-java/src/main/java/com/stadiumx/ticketing/internal/TicketCredentialService.java)) | Generated an **ephemeral random secret** on boot if `TICKET_SECRET_KEY` was omitted — silently invalidating all issued tickets on restart or horizontal scale. | Removed ephemeral fallback; now **fails application startup** if `TICKET_SECRET_KEY` is blank, `< 32` characters, or matches a known placeholder. Preserved HMAC-SHA256 derivation & constant-time comparison (`MessageDigest.isEqual`). |
| 4 | **HIGH** | Production Spring Config | No dedicated `application-prod.yml`; base `application.yml` had dev defaults (`stadiumx_dev_secret`, fallback Firebase project ID, Swagger enabled, `metrics` exposed). | Added [application-prod.yml](file:///c:/Users/Prince/Desktop/StadiumX/backend-java/src/main/resources/application-prod.yml) and fail-fast [ProductionConfigurationGuard.java](file:///c:/Users/Prince/Desktop/StadiumX/backend-java/src/main/java/com/stadiumx/common/config/ProductionConfigurationGuard.java) with zero fallback secrets, disabled Swagger/SQL logging, `health,info` probes only, and safe error responses. |
| 5 | **MEDIUM** | Stripe Key-Mode Safety ([StripePaymentProviderGateway.java](file:///c:/Users/Prince/Desktop/StadiumX/backend-java/src/main/java/com/stadiumx/ticketing/internal/StripePaymentProviderGateway.java)) | Did not reject mismatched live/test key pairs (`sk_test_` + `pk_live_` or `sk_live_` + `pk_test_`). | Added live/test mismatch guard and `isLiveMode()` helper; verified fail-closed webhook & checkout checks remain intact. |

---

## 2. Exact Files Modified, Added, and Removed

### Removed
- `api/index.ts` (and empty `api/` directory)
- `server/app.ts`
- `server/index.ts`
- `server/routes/ai.ts`
- `server/routes/notifications.ts`
- `server/routes/payments.ts`
- `server/routes/tickets.ts`
- `src/lib/utils.ts` *(removed during preceding consolidation audit — zero references)*

### Modified
- [vercel.json](file:///c:/Users/Prince/Desktop/StadiumX/vercel.json) — Removed `/api/(.*)` rewrite; retained SPA fallback `/(.*) -> /index.html`.
- [package.json](file:///c:/Users/Prince/Desktop/StadiumX/package.json) — Simplified `dev` script to Vite only, removed `dev:server`, removed unused server-only/dead deps (`@google/genai`, `cors`, `dotenv`, `express`, `express-rate-limit`, `helmet`, `stripe`, `zod`, `@types/cors`, `@types/express`, `@types/jest`, `autoprefixer`, `concurrently`). Kept `tsx` for `scripts/generateNmsEstimatedGlb.ts` and `@stripe/react-stripe-js` + `@stripe/stripe-js` for frontend Checkout. *(Note: `package-lock.json` was not regenerated offline — run `npm install` once online to sync.)*
- [src/vite-env.d.ts](file:///c:/Users/Prince/Desktop/StadiumX/src/vite-env.d.ts) — Removed `VITE_API_URL`.
- [src/shared/lib/api.ts](file:///c:/Users/Prince/Desktop/StadiumX/src/shared/lib/api.ts) — Removed `API_BASE_URL` and all 5 legacy Express functions (`fetchAIResponse`, `createPaymentIntent`, `generateTicketQR`, `validateGateTicket`, `sendNotificationConfirmation`).
- [src/shared/lib/api.test.ts](file:///c:/Users/Prince/Desktop/StadiumX/src/shared/lib/api.test.ts) — Replaced Express `createPaymentIntent` test with assertion confirming Spring Boot `/api/v1` is the sole API base URL.
- [src/features/booking/InteractiveSeatMap.tsx](file:///c:/Users/Prince/Desktop/StadiumX/src/features/booking/InteractiveSeatMap.tsx) — Updated toast copy from `"Complete Express demo checkout."` to `"Proceed to checkout."`.
- [.env.example](file:///c:/Users/Prince/Desktop/StadiumX/.env.example) & [backend-java/.env.example](file:///c:/Users/Prince/Desktop/StadiumX/backend-java/.env.example) — Removed Express / `VITE_API_URL` / `GEMINI_API_KEY` entries and documented mandatory 32+ char `TICKET_SECRET_KEY`.
- [firestore.rules](file:///c:/Users/Prince/Desktop/StadiumX/firestore.rules) & [firestore.rules.test.ts](file:///c:/Users/Prince/Desktop/StadiumX/firestore.rules.test.ts) — Hardened rules and added static policy checks + expanded emulator behavioral tests.
- [TicketCredentialService.java](file:///c:/Users/Prince/Desktop/StadiumX/backend-java/src/main/java/com/stadiumx/ticketing/internal/TicketCredentialService.java) — Removed ephemeral fallback; added mandatory secret length & placeholder validation.
- [StripePaymentProviderGateway.java](file:///c:/Users/Prince/Desktop/StadiumX/backend-java/src/main/java/com/stadiumx/ticketing/internal/StripePaymentProviderGateway.java) — Added live/test key-pair mismatch rejection and `isLiveMode()`.
- [application-test.yml](file:///c:/Users/Prince/Desktop/StadiumX/backend-java/src/test/resources/application-test.yml) — Supplied explicit test-only `stadiumx.payments.qr-signing-secret`.

### Added
- [application-prod.yml](file:///c:/Users/Prince/Desktop/StadiumX/backend-java/src/main/resources/application-prod.yml)
- [ProductionConfigurationGuard.java](file:///c:/Users/Prince/Desktop/StadiumX/backend-java/src/main/java/com/stadiumx/common/config/ProductionConfigurationGuard.java)
- [TicketCredentialServiceSecurityTest.java](file:///c:/Users/Prince/Desktop/StadiumX/backend-java/src/test/java/com/stadiumx/ticketing/internal/TicketCredentialServiceSecurityTest.java)

### Preserved Untouched
- Pre-existing changes: `backend-java/docker-compose.yml`, `backend-java/docker-compose.yml.bak`, `backend-java/backend-error.txt`, `backend-java/backend-startup-20261224.txt`, `src/screens/Login.tsx`, `STADIUMX_PHASE_10_3_BROWSER_E2E_VISUAL_QA_REPORT.md`, `STADIUMX_PROJECT_CONSOLIDATION_AUDIT.md`.
- All NMS v1/v2/v3/v3.1 models, backups, and all 4 upgraded India stadium models.
- All **21 Flyway migrations (`V1`–`V21`)** — zero edits.

---

## 3. Firestore Security Rules & Test Results

### Actual Frontend Firestore Usage Audited
- `users/{uid}`: `getDoc` (`db.ts`, `authSync.ts`) and first-login `setDoc` with `role: 'user'` (`db.ts`).
- `orders/{orderId}`: `DigitalCanteen.tsx` (`createOrder` w/ `status: 'pending'`, owner-scoped `onSnapshot`).
- `alerts/{alertId}`: `subscribeToAlerts` (`where('status', '==', 'active')` in `MatchdayCompanionPanel`, `LiveDashboard`, `ZenithCommand`).
- `events/{eventId}/seats/{seatId}`: Legacy `runTransaction` in `InteractiveSeatMap.tsx` already gracefully falls back to local demo hold notice when denied.
- `bookings/{bookingId}` & `tickets/{ticketId}`: **0 frontend Firestore callers** (authoritative in Spring Boot / PostgreSQL).

### Test Execution Distinction (Honest Reporting)
- **Static Policy Verification (`firestore.rules.test.ts` — ALWAYS runs): PASS (5/5).** Verified default deny-all, zero email-domain regex, strict `role == 'user'` create & field-restricted updates, zero client writes to `seats`/`bookings`/`tickets`, and order owner restrictions (`pending → cancelled` only, no `total` tampering).
- **Live Firebase Emulator Behavioral Tests (4 tests): SKIPPED / NOT RUN.** No Firestore emulator is running on `127.0.0.1:8080`. To execute live behavioral rules checks locally: `npx firebase emulators:exec --only firestore "npx vitest run firestore.rules.test.ts"`.

---

## 4. Backend Production Configuration & Ticket Signing

- **`application-prod.yml` (`prod` / `production` profile):**
  - Requires external env vars with **zero fallback secrets**: `SPRING_DATASOURCE_URL`, `SPRING_DATASOURCE_USERNAME`, `SPRING_DATASOURCE_PASSWORD`, `REDIS_HOST`, `FIREBASE_PROJECT_ID`, `CORS_ALLOWED_ORIGINS`, `TICKET_SECRET_KEY`.
  - Sets `mock-verifier-enabled: false`, `jpa.hibernate.ddl-auto: validate`, `jpa.show-sql: false`, `flyway.enabled: true`, `flyway.baseline-on-migrate: false`.
  - Disables `springdoc` / Swagger UI publicly; exposes only `management.endpoints.web.exposure.include: health,info` with `show-details: never` and Kubernetes-ready probes enabled.
  - Safe error responses: `include-message: never`, `include-binding-errors: never`, `include-stacktrace: never`, `include-exception: false`.
  - Production logging: `root: WARN`, `com.stadiumx: INFO`, `org.springframework.security: WARN`, `org.hibernate.SQL: WARN`, `org.hibernate.orm.jdbc.bind: WARN` (zero SQL `TRACE` bind logging).
- **`ProductionConfigurationGuard.java`:** Fails startup on blank required env vars, `mock-verifier-enabled: true`, default dev DB password (`stadiumx_dev_secret`), or wildcard CORS origin (`*`).
- **`ProductionFirebaseTokenVerifier.java`:** Already fails fast in `prod` / `production` if Firebase Admin SDK credentials (service account path or ADC) cannot be loaded.
- **`TicketCredentialService.java`:** Rejects missing, blank, `< 32`-char, or placeholder secrets at startup. Existing HMAC-SHA256 derivation and `MessageDigest.isEqual` constant-time comparison in [RegistryTicketCredentialValidator.java](file:///c:/Users/Prince/Desktop/StadiumX/backend-java/src/main/java/com/stadiumx/ticketing/internal/RegistryTicketCredentialValidator.java#L230-L236) remain unchanged so credentials stay verifiable across restarts.

---

## 5. Stripe Payment Safety Readiness

Verified in [StripePaymentProviderGateway.java](file:///c:/Users/Prince/Desktop/StadiumX/backend-java/src/main/java/com/stadiumx/ticketing/internal/StripePaymentProviderGateway.java):
- **Missing/placeholder credentials disable checkout safely:** `isPaymentApiConfigured()` returns `false` when `STRIPE_SECRET_KEY` is blank or matches placeholder/mock prefixes; `createPaymentIntent`, `retrievePaymentIntent`, and `cancelPaymentIntent` throw `BusinessValidationException`.
- **No unsigned webhook fallback:** `verifyAndParseWebhook()` throws `WEBHOOK_SECRET_NOT_CONFIGURED` when `STRIPE_WEBHOOK_SECRET` is missing/placeholder, enforces `Stripe-Signature` presence, validates 300-second timestamp tolerance, and compares HMAC-SHA256 digests with `MessageDigest.isEqual`.
- **Test/live mode separation:** Rejects mismatched pairs (`sk_test_` + `pk_live_` or `sk_live_` + `pk_test_`) and exposes `isLiveMode()`.
- **No real payments attempted:** All tests run offline with mocks/stubs and empty Stripe keys.

---

## 6. Target Deployment Architecture (Not Yet Deployed)

```text
Users (Browser / Mobile)
  │
  ▼
Vercel (Static React 19 + Vite SPA — vercel.json SPA fallback only, NO Express /api)
  │  Firebase Auth SDK (ID tokens)
  │  HTTPS REST + SSE (VITE_SPRING_API_URL)
  ▼
Dockerized Spring Boot 3.4 / Java 21 (profile: prod)
  ├── Managed PostgreSQL 16 + PostGIS 3.4 (Flyway V1–V21, ddl-auto: validate)
  ├── Managed Redis 7.2+ (caching / pub-sub / TLS optional via REDIS_SSL_ENABLED)
  ├── Firebase Admin SDK (service-account / ADC injected via secrets manager)
  ├── Stripe API (optional until live/test keys supplied; webhook HMAC verified)
  └── Object Storage (S3 / GCS / Cloudflare R2 — REQUIRED for uploaded 3D assets;
      LOCAL_FS is ephemeral and MUST NOT be used in serverless/container production)
```

> **3D Asset Persistence Note:** `application-prod.yml` intentionally defaults `STADIUMX_ASSET_STORAGE_PROVIDER` to `OBJECT_STORAGE` rather than `LOCAL_FS`. Static reference GLBs inside `public/models/` are served by Vercel CDN, while operator-uploaded 3D assets in Spring Boot require persistent S3-compatible/object storage before enabling uploads in production.

---

## 7. Verification Results (Fresh Run — 2026-12-29)

| Check | Status | Details |
|---|---|---|
| Frontend `npx tsc --noEmit` | **PASS** | `0` errors |
| Frontend `npx vitest run` | **PASS** | **47/47 files, 302/302 tests passed** (`43.84s`; includes `firestore.rules.test.ts` 5 static checks + 4 emulator-gated tests skipped) |
| Frontend `npm run build` | **PASS** | Built in `56.40s` (`vendor-three` `1,063.89 kB` / `291.26 kB` gzip) |
| Backend `TicketCredentialServiceSecurityTest` | **PASS** | **3/3 passed** (`3.077 s`) — rejects empty/null/short/placeholder secrets, deterministic cross-restart HMAC, Stripe fail-closed & mode-mismatch checks |
| Backend `ModularMonolithArchitectureTest` | **PASS** | **7/7 passed** (`18.53 s`) — ArchUnit boundaries intact |
| Backend `mvnw.cmd package -DskipTests -B` | **PASS** | `334` main + `46` test files compiled; `3` YAML profiles (`application`, `local`, `prod`) and **`21` Flyway migrations (`V1`–`V21`)** packaged cleanly into `stadiumx-backend-0.0.1-SNAPSHOT.jar` (`48.493 s`) |
| Live Firestore Emulator Rules Tests | **SKIPPED / BLOCKED** | No emulator listening on `127.0.0.1:8080` |
| Live PostgreSQL Flyway `V1`–`V21` Execution | **NOT RUN** | Docker Desktop stopped; ports `5433` and `6379` offline |
| Full Maven Spring Integration Test Suite | **NOT RUN** | Previously stalled in sandbox when Docker/Redis offline; targeted unit + ArchUnit + package verified |

---

## 8. Remaining Blockers Before Production Launch

1. **Docker `Dockerfile` for `backend-java`** and CI/CD deployment pipeline are not yet created.
2. **Object storage adapter** for operator-uploaded 3D assets (`OBJECT_STORAGE` vs `LOCAL_FS`) is not yet implemented for cloud deployment.
3. **Sync `package-lock.json`:** Run `npm install` once online to align `package-lock.json` with the trimmed `package.json`.
4. **Live environment verification:** Start Docker Desktop to apply and verify Flyway `V21` against live PostgreSQL `:5433`, run full `.\mvnw.cmd test`, and run Firebase Emulator against [firestore.rules.test.ts](file:///c:/Users/Prince/Desktop/StadiumX/firestore.rules.test.ts).
5. **External secrets & hosting:** Provision managed Postgres/PostGIS, Redis, Firebase Admin credentials, strong 32+ char `TICKET_SECRET_KEY`, `CORS_ALLOWED_ORIGINS`, and (when ready for real billing) Stripe keys + webhook endpoint.
6. **UI Simplification (separate next phase):** Apply the simplified 5-link fan navigation + role-gated Staff menu documented in [STADIUMX_PROJECT_CONSOLIDATION_AUDIT.md](file:///c:/Users/Prince/Desktop/StadiumX/STADIUMX_PROJECT_CONSOLIDATION_AUDIT.md).
