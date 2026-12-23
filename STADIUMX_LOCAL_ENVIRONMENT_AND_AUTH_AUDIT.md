# StadiumX — Local Environment Health, Authentication Audit, Service Recovery & Runtime Fix

**Date:** 2026-12-22  
**Branch:** `main`  
**HEAD Commit:** `478b6bb` (`feat(matchday): add Match Center, secure ticket linking, Matchday Dashboard, and 3D seat/gate focus`)  
**Scope:** Complete local runtime diagnosis, database/Redis verification, Spring Boot recovery, Firebase-to-Spring authentication fix, frontend/CORS audit, and verification report.  
**Git Policy:** Local working tree only — nothing committed or pushed; pre-existing files (`backend-java/docker-compose.yml`, `backend-java/docker-compose.yml.bak`, `backend-java/backend-error.txt`) preserved untouched.

---

## 1. Initial Environment State

- **Git Branch / HEAD:** `main` at `478b6bb`.
- **Pre-existing local working-tree items before edits:**
  - `M backend-java/docker-compose.yml` (trailing newline diff)
  - `?? backend-java/docker-compose.yml.bak`
  - `?? backend-java/backend-error.txt` (recorded `2026-12-22T09:31:49` Spring Boot startup crash on port `5432` + `MockFirebaseTokenVerifier` active)
- **Host Port Conflict Discovered:** Unrelated host Windows `postgresql-x64-17` (`postgres.exe`, PID `7688`) bound to `0.0.0.0:5432` / `[::]:5432`.
- **Credential Files Discovered:**
  - `.env` configured with client Firebase SDK variables for `gen-lang-client-0624442612`, `VITE_API_URL="http://localhost:3001/api"`, `PORT=3001`, and server prototype secrets (all secrets omitted/redacted). Missing `VITE_SPRING_API_URL`, `POSTGRES_PORT`, `SPRING_DATASOURCE_URL`, `REDIS_HOST`, `REDIS_PORT`, `FIREBASE_PROJECT_ID`, and `MOCK_FIREBASE_VERIFIER`.
  - No Firebase service-account JSON file (`FIREBASE_CREDENTIALS_PATH=""`) and no Google Application Default Credentials (`%APPDATA%\gcloud\application_default_credentials.json` absent).

---

## 2. Complete Service Inventory

| Service | Classification | Expected Port | Final Status | Root Cause / Notes |
|---|---|---|---|---|
| React 19 Frontend (`vite.js`) | **Required** | `3000` | **UP (PID `10660`, HTTP `200`)** | Running and connected (`localhost:3000`). `.env` lacked explicit `VITE_SPRING_API_URL` (previously relied on code fallback `http://localhost:8080/api/v1`). |
| Spring Boot Backend (`stadiumx-backend`) | **Required** | `8080` | **UP (PID `42860`, `/actuator/health` `UP`)** | Previously crashed on port `5432` (`backend-error.txt`), and later ran with `MockFirebaseTokenVerifier` rejecting all real browser Firebase JWTs with HTTP `401`. Fixed and restarted with `ProductionFirebaseTokenVerifier`. |
| PostgreSQL 16 + PostGIS 3.4 (`stadiumx-postgres`) | **Required** | `5433` | **UP (`healthy`)** | Host port `5432` occupied by Windows PostgreSQL 17 (`PID 7688`). Container `stadiumx-postgres` runs cleanly on `5433` with PostGIS `3.4` and all Flyway migrations `1..16` applied (`success = t`). |
| Redis 7.2 (`stadiumx-redis`) | **Required** | `6379` | **UP (`healthy`, `PONG`)** | Container `stadiumx-redis` healthy on `6379`; Spring Actuator reports `redis: UP (7.2.17)`. |
| Firebase Authentication (`gen-lang-client-0624442612`) | **External dependency** | Cloud | **Online / Certs reachable** | Google public signing certs reachable at `https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com`. Email/Password & Google provider settings and authorized domains depend on Firebase Console. |
| Express Legacy Server (`server/index.ts`) | **Optional** | `3001` | **UP (PID `15312`, `/api/health` `ok`)** | Legacy/prototype server for `/api/ai`, Stripe mock `/api/payments`, HMAC QR `/api/tickets`, and `/api/notifications`. |
| Vercel Serverless Proxy (`api/index.ts`, `vercel.json`) | **Currently unused (local)** | Cloud | **N/A locally** | Production/Vercel wrapper delegating `/api/(.*)` to `server/app.ts`; not used in local Vite dev. |
| Other Docker Containers (`devsync-postgres`, `ms_*`, `zipkin`, `zookeeper`) | **Currently unused / Unrelated** | Various | **Exited** | Leftover containers from unrelated projects; untouched. |

---

## 3. Root Cause of Every Offline / Broken Service & Auth Issue

1. **`FATAL: password authentication failed for user "stadiumx_admin"` on port `5432`** — **FIXED AND VERIFIED**
   - **Root cause:** Host Windows `postgres.exe` (`PID 7688`) holds port `5432`. StadiumX's `stadiumx-postgres` container maps `0.0.0.0:5433->5432/tcp`. However, `backend-java/src/main/resources/application.yml` defaulted `${POSTGRES_PORT:5432}`, `.env` omitted `POSTGRES_PORT=5433` / `SPRING_DATASOURCE_URL`, and `.env.example` & `backend-java/.env.example` documented `5432`.
   - **Fix:** Updated `application.yml` default to `${POSTGRES_PORT:5433}`, added `POSTGRES_PORT=5433` and `SPRING_DATASOURCE_URL="jdbc:postgresql://localhost:5433/stadiumx_db"` to `.env`, and updated both `.env.example` files to `5433`.

2. **"Multiple parts of StadiumX requesting Java Spring Boot authentication" even after Firebase login** — **FIXED AND VERIFIED**
   - **Root cause #1 (`application-local.yml`):** `application.yml` defaults `spring.profiles.active=local`, and `application-local.yml` defaulted `stadiumx.firebase.mock-verifier-enabled: ${MOCK_FIREBASE_VERIFIER:true}`. Live testing of the previously running backend (`PID 25356`) confirmed `Bearer mock-token:probe-check` succeeded while any real JWT header returned `401 Unauthorized: Full authentication is required to access this resource: Invalid or malformed mock authentication token`. Because browsers send genuine Firebase RS256 ID tokens, `/api/v1/users/me` failed, setting `backendSyncStatus = 'error'` and gating `MyTickets`, `LinkTicketPanel`, `MatchdayDashboard`, `CheckoutModal`, `Profile`, `ModelGovernance`, `DataOnboarding`, and `ZenithCommand`.
   - **Root cause #2 (`ProductionFirebaseTokenVerifier.java`):** When `MOCK_FIREBASE_VERIFIER=false` is set locally without `FIREBASE_CREDENTIALS_PATH` or `%APPDATA%\gcloud\application_default_credentials.json`, `GoogleCredentials.getApplicationDefault()` throws `IOException`. Previously `ProductionFirebaseTokenVerifier` left `FirebaseApp.getApps()` empty in `local` mode and rejected every token with `401 Firebase Admin SDK is not initialized. Please verify server credentials.`
   - **Fix:**
     - Updated `backend-java/src/main/resources/application-local.yml` to `mock-verifier-enabled: ${MOCK_FIREBASE_VERIFIER:false}` and set `MOCK_FIREBASE_VERIFIER=false` + `FIREBASE_PROJECT_ID="gen-lang-client-0624442612"` in `.env`. (`application-test.yml` retains `mock-verifier-enabled: true` for isolated automated integration tests.)
     - Upgraded `ProductionFirebaseTokenVerifier.java`: when Firebase Admin SDK credentials exist (`FIREBASE_CREDENTIALS_PATH` or ADC), uses `FirebaseAuth.verifyIdToken(idToken, true)` with revocation checking; in **non-production** profiles when Admin SDK credentials are absent on disk, verifies Firebase RS256 ID tokens cryptographically against Google's official public X.509 certificates (`https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com`), enforcing RSA-SHA256 signature, `kid`, `alg=RS256`, `aud`, `iss`, `exp`, `iat`, `auth_time`, and `sub`. Production (`prod`/`production`) continues to fail fast if Admin SDK credentials are missing.
     - Added a **Retry Spring /users/me Sync** button inside the error banner of `src/screens/Profile.tsx` for session recovery without full logout.

---

## 4. Database Connection Diagnosis & Fix (`FIXED AND VERIFIED`)

- Verified `stadiumx-postgres` (`postgis/postgis:16-3.4`) health (`UP (healthy)`) on `localhost:5433`.
- Verified PostgreSQL version (`PostgreSQL 16.4`), PostGIS extension (`3.4 USE_GEOS=1 USE_PROJ=1 USE_STATS=1`), existing data (`NMS-AHM` stadium, `NMS-AHM-T20-SHOWCASE-01` fixture), and Flyway history (`1` through `16`, all `success = t`).
- Verified restarted Spring Boot `PID 42860` connects via `HikariPool-1` to `jdbc:postgresql://localhost:5433/stadiumx_db` and passes Flyway validation without altering any database records or Docker volumes.
- Executed `NavigationPostgisIntegrationTest` against live Docker `postgis/postgis:16-3.4` (`Tests run: 1, Failures: 0, Errors: 0, Skipped: 0`).

---

## 5. Redis Diagnosis & Fix (`FIXED AND VERIFIED`)

- `stadiumx-redis` (`redis:7.2-alpine`) is running (`UP (healthy)`) on `localhost:6379`.
- `docker exec stadiumx-redis redis-cli ping` returned `PONG`.
- Added explicit `REDIS_HOST="localhost"` and `REDIS_PORT=6379` to `.env`.
- Spring Boot Actuator reports `redis: { status: "UP", version: "7.2.17" }`.

---

## 6. Firebase Authentication Diagnosis (`FIXED AND VERIFIED` / `EXTERNAL DEPENDENCY`)

- Frontend `src/shared/lib/firebase.ts` and `.env` both target `projectId: "gen-lang-client-0624442612"` and `authDomain: "gen-lang-client-0624442612.firebaseapp.com"`.
- Google public Firebase X.509 certificate endpoint (`https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com`) is reachable from this host and returned 2 active key IDs (`81805e76...`, `904b0f91...`).
- **Automated cryptographic JWT tests** (`ProductionFirebaseTokenVerifierTest`): Verified valid RS256 Firebase JWT claims extraction and rejection of expired tokens, mismatched `aud`/`iss`, and forged RSA signatures.
- **Live HTTP verification against restarted `:8080`**: Verified `MockFirebaseTokenVerifier` is inactive (`Bearer mock-token:should-fail` now returns `401`) and forged JWTs return `401`.
- **Interactive Browser Sign-In Walkthrough**: **REQUIRES MANUAL ACTION / FIXED BUT NOT VERIFIED IN LIVE CHROME SESSION** (see Sections 11 & 13 — `chrome_devtools` could not attach without `DevToolsActivePort`, and Email/Password / Google providers depend on Firebase Console settings).

---

## 7. Spring Security Diagnosis (`FIXED AND VERIFIED`)

- Inspected `FirebaseSecurityConfiguration.java`, `FirebaseAuthenticationFilter.java`, `RestAuthenticationEntryPoint.java`, and `RestAccessDeniedHandler.java`.
- Verified filter order: `CorsFilter` -> `FirebaseAuthenticationFilter` -> `AuthorizationFilter` (`SessionCreationPolicy.STATELESS`).
- Verified unauthenticated `GET /api/v1/users/me` returns `HTTP/1.1 401`, `Content-Type: application/json`, structured `ApiResponse` error JSON, and **no `WWW-Authenticate: Basic` header** (so the browser never pops a native HTTP Basic modal).
- Confirmed `/actuator/health` and `/actuator/info` are permitted for public health checks while protected routes (`/api/v1/users/me`, `/api/v1/ticketing/wallet/**`, `/api/v1/staff/**`, `/api/v1/onboarding/**`) remain strictly authenticated / RBAC-enforced.

---

## 8. Frontend API & CORS Diagnosis (`FIXED AND VERIFIED`)

- `src/shared/lib/api.ts` builds URLs from `VITE_SPRING_API_URL` (default `http://localhost:8080/api/v1`), injects `Authorization: Bearer <Firebase ID Token>` on every request, and retries once with `getFirebaseIdToken(true)` on `401`.
- CORS preflight `OPTIONS /api/v1/users/me` with `Origin: http://localhost:3000` returned `200` with `Access-Control-Allow-Origin: http://localhost:3000`.
- Added explicit `VITE_SPRING_API_URL="http://localhost:8080/api/v1"` and `CORS_ALLOWED_ORIGINS` to `.env`.

---

## 9. Files Modified and Created

| File | Action | Status |
|---|---|---|
| `backend-java/src/main/java/com/stadiumx/identity/internal/ProductionFirebaseTokenVerifier.java` | Modified | Added official Google X.509 public certificate RS256 verification fallback for non-prod local dev when service-account/ADC is absent (`prod` fail-fast preserved). |
| `backend-java/src/main/resources/application-local.yml` | Modified | Changed default `mock-verifier-enabled` from `true` to `false`. |
| `backend-java/src/main/resources/application.yml` | Modified | Changed default `${POSTGRES_PORT:5432}` to `${POSTGRES_PORT:5433}` to avoid Windows Postgres 17 conflict. |
| `backend-java/src/test/java/com/stadiumx/identity/internal/ProductionFirebaseTokenVerifierTest.java` | Created | Unit tests for valid RS256 JWTs, expired/wrong-aud/forged tokens, and `prod` fail-fast check. |
| `.env` | Modified (gitignored) | Added `VITE_SPRING_API_URL`, `POSTGRES_PORT=5433`, `SPRING_DATASOURCE_URL`, `REDIS_HOST`, `REDIS_PORT`, `FIREBASE_PROJECT_ID`, `MOCK_FIREBASE_VERIFIER=false`, `CORS_ALLOWED_ORIGINS` (existing secrets preserved). |
| `.env.example` & `backend-java/.env.example` | Modified | Updated default PostgreSQL port to `5433` and documented real JWT local verification. |
| `src/screens/Profile.tsx` | Modified | Added interactive **Retry Spring /users/me Sync** control on sync error alerts. |

---

## 10. Classification of All Findings

| Item | Classification |
|---|---|
| Spring Boot datasource default port conflict (`5432` -> `5433`) | **FIXED AND VERIFIED** |
| `application-local.yml` forcing `MOCK_FIREBASE_VERIFIER=true` | **FIXED AND VERIFIED** |
| Local verification of real Firebase JWTs without service-account JSON (`ProductionFirebaseTokenVerifier`) | **FIXED AND VERIFIED (unit + live server reject checks; live Google Sign-In UI flow pending user browser session)** |
| Local `.env` missing Spring Boot / Postgres `5433` / Redis `6379` variables | **FIXED AND VERIFIED** |
| PostgreSQL 16 + PostGIS 3.4 container, Flyway `V1..V16`, Redis `6379` | **FIXED AND VERIFIED** |
| Spring Boot CORS (`http://localhost:3000`) & stateless 401 JSON handling | **FIXED AND VERIFIED** |
| Firebase Console Email/Password & Google Sign-In enablement (`gen-lang-client-0624442612`) | **REQUIRES MANUAL ACTION / EXTERNAL DEPENDENCY** |
| Interactive Chrome DevTools DOM walkthrough | **REQUIRES MANUAL ACTION** (`DevToolsActivePort` missing in Chrome profile) |
| Legacy Express prototype (`3001`) & Vercel config (`vercel.json`) | **NOT APPLICABLE** (Express optional & healthy; Vercel unused locally) |

---

## 11. Runtime & Automated Verification Results

- **Backend Identity & Architecture Targeted Suite:** `ProductionFirebaseTokenVerifierTest` (3/3), `FirebaseTokenVerifierTest` (3/3), `ModularMonolithArchitectureTest` (7/7) -> **13/13 passed**.
- **Full Backend Maven Suite (`test` profile H2):** **147 tests run, 0 failures, 0 errors, 1 skipped** (`NavigationPostgisIntegrationTest` skipped in networkless sandbox).
- **Live Docker PostGIS Integration (`NavigationPostgisIntegrationTest` outside sandbox):** **Tests run: 1, Failures: 0, Errors: 0, Skipped: 0** (`BUILD SUCCESS` against `postgis/postgis:16-3.4`).
- **Backend Package Build (`mvnw.cmd -o package -DskipTests`):** **BUILD SUCCESS** (`target/stadiumx-backend-0.0.1-SNAPSHOT.jar`).
- **Frontend Verification:**
  - `npx tsc --noEmit`: **Passed (`0` errors)**
  - `npm test -- --run`: **41 test files passed (41), 259 tests passed (259)**
  - `npm run build`: **Passed** (`vite build` succeeded)
- **Live Localhost Probes (Post-Fix):**
  - `GET http://localhost:8080/actuator/health` -> `{"status":"UP"}`
  - `GET http://localhost:8080/api/v1/matches` -> `200`, `success: true`, returns `NMS-AHM-T20-SHOWCASE-01`
  - `GET http://localhost:8080/api/v1/ticketing/stadiums/018f0000-0000-7000-8000-000000000001/readiness` -> `200`, `success: true` (`verifiedLevelCount: 4`)
  - `OPTIONS http://localhost:8080/api/v1/users/me` (`Origin: http://localhost:3000`) -> `200`, `Access-Control-Allow-Origin: http://localhost:3000`
  - `GET http://localhost:8080/api/v1/users/me` (no auth) -> `401` JSON (no `WWW-Authenticate: Basic`)
  - `GET http://localhost:8080/api/v1/users/me` (`Bearer mock-token:should-fail`) -> `401` JSON (`MockFirebaseTokenVerifier` confirmed inactive)
  - `GET http://localhost:8080/api/v1/users/me` (forged RS256 JWT) -> `401` JSON
  - `GET http://localhost:3000` -> `200 OK`
  - `GET http://localhost:3001/api/health` -> `200` (`{"status":"ok","system":"StadiumX Core Engine"}`)
- **Browser Automation Limitation:** Chrome DevTools MCP could not attach to Google Chrome because `C:\Users\Prince\AppData\Local\Google\Chrome\User Data\DevToolsActivePort` was not present (Chrome launched without remote debugging enabled).

---

## 12. Remaining Manual Firebase Console Actions & External Dependencies

1. **Firebase Console (`gen-lang-client-0624442612`):**
   - Enable **Google** and **Email/Password** in **Authentication -> Sign-in method** if not already enabled.
   - Ensure `localhost` and `127.0.0.1` (plus production Vercel domain) are listed under **Authentication -> Settings -> Authorized domains**.
   - Create/verify test user accounts (`admin@stadiumx.com`, `vip@stadiumx.com`, `customer@stadiumx.com`) in Firebase Authentication if using the `Login.tsx` dev quick-fill buttons (or sign in with Google).
   - *(Optional, for server-side token revocation checking via Admin SDK)* Download a Firebase Service Account JSON and set `FIREBASE_CREDENTIALS_PATH` in `.env` (never commit the JSON file).
2. **Database Roles for Staff Screens:** New Firebase users are JIT-provisioned with `UserRole.FAN` in PostgreSQL (`users` table) per security policy. Promoting a local user to `STAFF` or `COMMAND_ADMIN` requires updating their `role` column in PostgreSQL `users` table intentionally.

---

## 13. Final Git Status

Preserved local pre-existing files plus intended runtime/auth fixes (nothing committed or pushed):
- `M .env.example`
- `M backend-java/.env.example`
- `M backend-java/docker-compose.yml` *(pre-existing)*
- `M backend-java/src/main/java/com/stadiumx/identity/internal/ProductionFirebaseTokenVerifier.java`
- `M backend-java/src/main/resources/application-local.yml`
- `M backend-java/src/main/resources/application.yml`
- `M src/screens/Profile.tsx`
- `?? backend-java/backend-error.txt` *(pre-existing)*
- `?? backend-java/docker-compose.yml.bak` *(pre-existing)*
- `?? backend-java/src/test/java/com/stadiumx/identity/internal/`

---

## 14. Exact Commands to Start StadiumX Locally

Currently **running** services left active on this machine: PostgreSQL (`5433`), Redis (`6379`), Spring Boot (`8080`, PID `42860`), React/Vite (`3000`, PID `10660`), Express legacy API (`3001`, PID `15312`).

To start from a clean slate later:

```powershell
# 1. Start PostgreSQL + PostGIS (port 5433) and Redis (port 6379)
cd C:\Users\Prince\Desktop\StadiumX\backend-java
$env:POSTGRES_PORT="5433"
docker compose up -d

# 2. Start Spring Boot Backend (port 8080, real Firebase JWT verification active by default)
cd C:\Users\Prince\Desktop\StadiumX\backend-java
.\mvnw.cmd spring-boot:run

# 3. Start Frontend (port 3000) + optional legacy Express server (port 3001)
cd C:\Users\Prince\Desktop\StadiumX
npm run dev
# Or frontend-only without Express (:3001):
npm run dev:client
```
