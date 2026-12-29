# StadiumX — Project Consolidation Audit

**Date:** 2026-12-29  
**Repository:** `c:\Users\Prince\Desktop\StadiumX`  
**Branch / Baseline HEAD:** `main` @ `64988f5` (no commits or pushes performed)  
**Purpose:** Freeze feature expansion, audit the full repository honestly, remove only conclusively dead files, establish a clear MVP scope, plan a simple user-friendly UI redesign (not yet implemented), and document every deployment blocker.

---

## 1. Original Project Purpose & Problem Statement

Based on [README.md](file:///c:/Users/Prince/Desktop/StadiumX/README.md), [IMPLEMENTATION_ROADMAP.md](file:///c:/Users/Prince/Desktop/StadiumX/docs/architecture/IMPLEMENTATION_ROADMAP.md), [BACKEND_ARCHITECTURE.md](file:///c:/Users/Prince/Desktop/StadiumX/docs/architecture/BACKEND_ARCHITECTURE.md), [STADIUMX_TECH_STACK.md](file:///c:/Users/Prince/Desktop/StadiumX/docs/architecture/STADIUMX_TECH_STACK.md), and [STADIUM_3D_ENGINE.md](file:///c:/Users/Prince/Desktop/StadiumX/docs/architecture/STADIUM_3D_ENGINE.md):

- **Core Problem:** Attending a large cricket stadium (50,000–132,000+ seats) fragments the fan journey across blind seat selection, confusing entry gates and concourses, counterfeit/slow gate scanning, and disconnected matchday safety operations.
- **Original Solution:** A **cricket-first Smart Stadium Ecosystem** centered on an **interactive 3D Digital Twin** of real-world cricket stadiums, unifying:
  1. Interactive 3D stadium exploration & seat sightline preview (*estimated, never misrepresented as surveyed/bookable*).
  2. Match discovery, digital ticket wallet, and HMAC-signed QR gate verification.
  3. PostGIS + JGraphT A* indoor stadium wayfinding (gates, stands, facilities, accessibility).
  4. Role-gated operations & spatial data governance for stadium staff.
- **Intended Users:**
  - **Fans / Supporters:** Discover stadiums in 3D, check matches, manage tickets, find gates/facilities, view matchday alerts.
  - **Stadium Staff & Operators (`STAFF`, `INCIDENT_RESPONDER`, `COMMAND_ADMIN`):** Scan ticket QR codes at gates, monitor crowd/incidents, manage venue/3D spatial data.
- **Pilot Venue:** Narendra Modi Stadium, Ahmedabad (`NMS-AHM`), later expanded to a 43-venue India registry (5 `3D_READY`, 38 `RESEARCHED_ONLY`).

### Architectural Drift Observed vs. Original Docs
| Area | Documented Plan | Actual Implementation |
|---|---|---|
| Payment Provider | Razorpay | **Stripe** (`StripePaymentProviderGateway.java` + `@stripe/react-stripe-js`) |
| 3D Asset Storage | AWS S3 + CloudFront | Local filesystem (`STADIUMX_ASSET_STORAGE_PROVIDER=LOCAL_FS`) |
| Backend Runtime | Single Java Spring Boot API | **Dual APIs**: Spring Boot (`:8080`, 18 controllers) **plus** legacy Express prototype (`server/`, `:3001`) still wired in [vercel.json](file:///c:/Users/Prince/Desktop/StadiumX/vercel.json) |
| Data Persistence | PostgreSQL + PostGIS + Redis | Mixed: **Spring/Postgres** for core domain + **Firestore** for `DigitalCanteen`, `LiveDashboard`, legacy `InteractiveSeatMap`, and `ensureUserProfile` |
| Local Postgres Port | `5432` ([README.md](file:///c:/Users/Prince/Desktop/StadiumX/README.md)) | **`5433`** ([application.yml](file:///c:/Users/Prince/Desktop/StadiumX/backend-java/src/main/resources/application.yml) & `.env.example`; host native PG 17 uses `5432`) |
| 3D Engine Versions | Single Digital Twin viewer | **4 parallel 3D stacks**: `digital-twin` (v1 GLB), `nms-architect-twin` (v2), `nms-architect-twin-v3` (v3 + v3.1), `stadium-digital-twin` (4 venues + 43-venue registry) |
| Test Runner Docs | `11/11` backend tests in README | `45` backend test files, `46` frontend test files under `src/` (`47` total incl. `firestore.rules.test.ts` — `296` Vitest tests) |

---

## 2. Complete Repository Inventory

### Frontend (`src/` — 233 files, minus 1 deleted shim = 232)
- **Screens (`src/screens/`, 15 screens + 1 test):** `Login.tsx` (465L), `Home.tsx` (755L), `VenueExplorer.tsx` (777L), `GlobalMap.tsx` (605L), `NavigationRoute.tsx` (561L), `MatchdayDashboard.tsx` (727L), `FanHub.tsx` (320L), `DigitalCanteen.tsx` (563L), `LiveDashboard.tsx` (402L), `Support.tsx` (209L), `Profile.tsx` (326L), `ZenithCommand.tsx` (733L), `ModelGovernance.tsx` (608L), `DataOnboarding.tsx` (790L), `SpatialReviewWorkspace.tsx` (899L).
- **Routed Feature Screens (mounted directly in [App.tsx](file:///c:/Users/Prince/Desktop/StadiumX/src/App.tsx)):** `EventCatalog.tsx` (692L), `InteractiveSeatMap.tsx` (435L), `CheckoutModal.tsx` (845L), `MyTickets.tsx` (839L), `GateScanner.tsx` (817L), `EventScheduler.tsx` (351L — **orphaned from navigation**).
- **Feature Modules (`src/features/`, 18 directories, 188 files):** `digital-twin` (38), `navigation` (26), `nms-architect-twin` (17), `stadium-digital-twin` (17), `venues` (13), `fan` (12), `onboarding` (12), `nms-architect-twin-v3` (10), `analytics` (8), `tickets` (8), `matchday` (7), `operations` (6), `staff` (5), `booking` (3), `admin` (2), `matches` (2), `events` (1), `qa` (1).
- **Shared Core:** `src/components/` (5 files: `Layout.tsx`, `GlobalAlert.tsx`, `StadiumXLogo.tsx`, 2 tests), `src/shared/` (20 files: UI primitives, `api.ts`, `firebase.ts`, `authSync.ts`, `queryClient.ts`, `useAppStore.ts`, types, tests), `src/lib/` (`db.ts`, `firebase.ts` shim — `utils.ts` deleted).
- **Legacy Node/Express Prototype (`server/` + `api/index.ts`, 7 files):** `app.ts`, `index.ts`, `routes/{ai,payments,tickets,notifications}.ts`, Vercel handler `api/index.ts`.

### Backend (`backend-java/` — Spring Boot 3.4.2, Java 21, 2.09 MB source)
- **Active Modules (11 with controllers/services):** `stadiums` (119 files, 6 controllers), `ticketing` (63 files, 4 controllers), `incidents` (37 files, 2 controllers: `OperationsController`, `AnalyticsController`), `navigation` (31 files, 1 controller), `groups` (15 files, 1 controller), `matches` (14 files, 1 controller), `fan` (12 files, 1 controller), `common` (11 files), `identity` (9 files), `notifications` (8 files, 1 controller), `users` (8 files, 1 controller).
- **Placeholder Stub Modules (1 file each — `package-info.java` only):** `bookings`, `payments`, `response`, `seating`, `venues`.
- **REST Controllers:** **18 total** under `/api/v1/**` (verified with `Select-String`).
- **Database Migrations:** **21 Flyway SQL files** (`V1`–`V21`) defining **53 tables** (`CREATE TABLE`).
  - `V1`–`V20`: Previously live-verified on PostgreSQL 16.4 (`:5433`) in Phase 10.1/10.2.
  - `V21__india_stadium_registry_metadata.sql` (31.1 KB): Seeds 43 India venues with `is_bookable_inventory = FALSE` and `ESTIMATED_NON_BOOKABLE` CHECK constraints — **not yet applied to live PostgreSQL** (Docker stopped).
- **Tests:** `45` Java test files (`backend-java/src/test/java`).

### Static Assets, Archives & Documentation
- **`public/` (7.43 MB):** `models/nms-ahm-estimated-v1.glb` (`4.32 MB`), `assets/stadiumx-logo.png` (`1.08 MB`), `assets/stadium-bowl-aerial.jpg` (`956.5 KB`), `assets/stadium-hero-night.jpg` (`824.7 KB`), PWA icons & manifest.
- **`backups/` (4.29 MB):** `nms-existing-model-v1-archive/` (SHA-256 verified NMS v1 backup — **must preserve**).
- **`docs/` (81 files):** `architecture/` (14), `audits/` (5), `data/` (1), `research/` (59, photographic reference library), `api-docs.md`, `firestore-schema.md`.
- **Root Markdown Reports:** **23 `STADIUMX_*.md` reports** (plus `README.md`, `AGENT.md`, `CLAUDE.md`, `CONTRIBUTING.md`, `security_spec.md`).
- **Dist Output (`dist/` — 11.72 MB):** Largest chunks: `stadiumx-logo.png` (1,081.8 KB), `vendor-three` (1,063.89 KB / 291.26 KB gzip), `stadium-bowl-aerial.jpg` (956.5 KB), `stadium-hero-night.jpg` (824.7 KB), `draco_decoder.js` (719.41 KB), `vendor-firebase` (480.60 KB / 112.38 KB gzip).

---

## 3. Recommended MVP Scope & Feature Scope Matrix

For a clean, understandable, resume-worthy, deployable **StadiumX v1.0**, focus the fan experience around **Explore Stadium in 3D → View Matches → Tickets & Gate Pass → Indoor Wayfinding**, and isolate **Gate Scanner + Operations** cleanly under a single Staff section.

| Feature / Module | Status Today | Classification | Rationale & Dependencies |
|---|---|---|---|
| **Firebase Auth & Profile** (`Login`, `Profile`, `authSync`) | Implemented; Spring `/users/me` verified; browser login pending | **KEEP** | Core identity & server-authoritative RBAC. Remove dev-only credential hint in prod (already guarded in `Login.tsx`). |
| **Smart Home** (`Home.tsx`) | Implemented; links to 3D, matches, nav, tickets | **SIMPLIFY** | Strong landing screen; trim copy and present 3 clear CTAs (Explore 3D, Upcoming Matches, My Tickets). |
| **3D Stadium Digital Twin** (`VenueExplorer`, NMS v2/v3, 4 upgraded India venues, 43-venue registry) | Implemented & tested (`raycast`, `LOD`, `View From Seat`); **all seat data is `ESTIMATED`** | **KEEP** *(simplify picker UI)* | StadiumX's #1 differentiator. Keep all model files preserved; default users straight into a clean stadium switcher instead of exposing v1/v2/v3 version jargon. |
| **Indoor Wayfinding** (`NavigationRoute` + PostGIS + JGraphT) | Implemented & live-verified vs PostGIS (`NavigationPostgisIntegrationTest`) | **KEEP** | Signature smart-stadium feature. Simplify labels and connect smoothly from selected ticket/gate. |
| **Match Center** (`EventCatalog` + `matches` module) | Implemented against Spring API; fallback/demo copy present | **KEEP** | Connects matches to stadiums, dates, and tickets. Ensure empty/unavailable states clearly say no live fixtures loaded. |
| **My Tickets & QR Gate Pass** (`MyTickets` + `CustomerTicketWallet`) | Backend wallet & HMAC QR implemented; sample preview fallback exists | **KEEP** | Core fan utility. Label preview mode unmistakably when unauthenticated/empty. |
| **Staff Gate Scanner** (`GateScanner` + atomic Spring validation) | Backend atomic validation implemented; UI is jargon-heavy | **KEEP** *(staff only)* | Completes the end-to-end ticket-to-gate story. Strip internal endpoint strings from heading. |
| **Matchday Hub & Fan Hub** (`MatchdayDashboard`, `FanHub` 7 tabs) | Implemented (Spring `fan`, `groups`, `notifications` APIs) | **SIMPLIFY** | Overlapping hubs create clutter (7 tabs in `FanHub` + `MatchdayDashboard` + `MyTickets` companion). Merge into 1 clean **Matchday** view with simple sections (Checklist, Alerts, Groups optional). |
| **Stadium Directory / Global Map** (`GlobalMap`) | Implemented (SVG coordinate plot + backend catalog) | **SIMPLIFY / DEFER** | Redundant with `VenueExplorer` & India 3D selector. Either fold search/city list into `VenueExplorer` or rename clearly to "All Venues" without `EPSG:4326`/`WGS84` jargon. |
| **Checkout & Stripe Payments** (`InteractiveSeatMap`, `CheckoutModal`, `ticketing`) | Backend Stripe gateway implemented; **no real Stripe keys**; `InteractiveSeatMap` mixes Firestore | **DEFER** *(demo/sandbox only until keys set)* | Cannot take real payments without live/test Stripe keys + verified official seat inventory. Clearly gate checkout behind "Official Inventory Only / Sandbox". |
| **Zenith Command Center** (`ZenithCommand`, `incidents`, `analytics`) | Implemented (Phase 8/9 APIs + Firestore alerts + local drill) | **SIMPLIFY** *(staff only)* | Good portfolio showcase of RBAC + ops, but heavy (733L + sub-views). Present as a clean read-focused Ops Overview behind Staff menu. |
| **Model Governance, Data Onboarding & Spatial Review** | Implemented (`stadiums` module, `V4`–`V15`) | **DEFER** *(keep backend, tuck in Advanced Staff)* | Deep engineering tools (790L + 899L + 608L). Keep backend intact; hide from ordinary fans and group under "Staff → Data Tools". |
| **Digital Canteen** (`DigitalCanteen`) | **Firestore-only prototype**; no payment or backend integration | **DEFER** | Outside the core 3D/wayfinding/ticketing value; relies on Firestore instead of Spring Boot. Remove from primary fan rail. |
| **Matchday Alerts** (`LiveDashboard`) | **Firestore + simulated/demo data** | **SIMPLIFY** | Overlaps with `GlobalAlert` & `FanHub` Notifications. Surface alerts inside Matchday Hub instead of its own top-level page. |
| **Support** (`Support.tsx`) | Static UI (209L, no backend) | **KEEP** *(in Profile/Help menu)* | Useful lightweight help page; keep out of primary top bar. |
| **Event Scheduler** (`EventScheduler.tsx`) | **Local Session Preview only**; **zero nav links** to reach it | **DEFER / REMOVE CANDIDATE** | Orphaned screen (no sidebar link, no backend endpoint). Referenced only by `App.tsx` and 2 QA tests. |
| **Legacy Express API** (`server/`, `api/index.ts`, `vercel.json` rewrite) | **Unauthenticated prototype**, mock responses, **0 active frontend callers** | **REMOVE CANDIDATE** | Major security hazard if deployed via Vercel (`vercel.json` exposes it publicly). Needs user approval before removing because `npm run dev` invokes `tsx server/index.ts`. |
| **`@google/genai` AI Proxy** (`server/routes/ai.ts`) | Stub/unauthenticated proxy; **0 UI callers** | **REMOVE CANDIDATE** | No AI assistant UI exists in StadiumX; dead dependency surface. |
| **Placeholder Spring Modules** (`bookings`, `payments`, `response`, `seating`, `venues`) | Empty (`package-info.java` only) | **DEFER** *(document, keep)* | Zero runtime cost; preserve to avoid touching ArchUnit rules without need. |

---

## 4. Safe Cleanup Executed & Cleanup Candidates

### Deleted (Conclusively Unused — 1 File)
| File | Evidence | Verification |
|---|---|---|
| `src/lib/utils.ts` | Byte-for-byte duplicate of [src/shared/lib/utils.ts](file:///c:/Users/Prince/Desktop/StadiumX/src/shared/lib/utils.ts); `0` imports across `src/`, `server/`, `scripts/`, `api/`, and `docs/`. | `tsc --noEmit` 0 errors, `vitest run` 296/296, `npm run build` passed. |

*Note on `src/lib/firebase.ts`:* Initially removed as a suspected unused shim, **immediately caught by `tsc --noEmit`** (`src/lib/db.ts:1` imports `'./firebase'`), and restored cleanly with zero diff against `HEAD`.

### Cleanup Candidates (NOT Deleted — Pending User Confirmation)
1. **`server/` + `api/index.ts` + Express deps (`express`, `cors`, `dotenv`, `express-rate-limit`, `helmet`, `stripe`, `@google/genai`, `zod`, `@types/cors`, `@types/express`, `tsx`)** — zero production callers in `src/` (only `api.test.ts` tests `createPaymentIntent`). **Do not delete automatically** because `package.json` `dev` script and `vercel.json` still reference them.
2. **`@types/jest` and `autoprefixer` in `devDependencies`** — zero imports/references; project uses **Vitest** and **Tailwind CSS v4 (`@tailwindcss/vite`)**.
3. **5 unused legacy wrapper functions in [api.ts](file:///c:/Users/Prince/Desktop/StadiumX/src/shared/lib/api.ts#L266-L356)** (`fetchAIResponse`, `createPaymentIntent`, `generateTicketQR`, `validateGateTicket`, `sendNotificationConfirmation`) — only `createPaymentIntent` has a test caller (`api.test.ts`).
4. **23 historical root `STADIUMX_*_REPORT.md` files** — move into `docs/reports/` in a later housekeeping pass so root `README.md` stands out cleanly.
5. **Orphaned screen `EventScheduler.tsx`** — mounted in `App.tsx`, unreachable from nav, local-only preview; remove only alongside updating its 2 test files.
6. **Large unoptimized image `public/assets/stadiumx-logo.png` (1.08 MB)** — compress/resize to WebP/optimized PNG (`<100 KB`) before deployment.
7. **Unreferenced manifest `src/features/stadium-digital-twin/manifests/indiaEcosystemManifest.ts`** — kept because it documents the 43-venue non-bookable guarantee.
8. **Root log file `backend-startup.log` (56 KB, untracked)** — safe for user to delete manually if no longer needed.

### Explicitly Preserved (Untouched)
- All NMS models & backups: `public/models/nms-ahm-estimated-v1.glb`, `backups/nms-existing-model-v1-archive/`, `src/features/digital-twin/`, `src/features/nms-architect-twin/`, `src/features/nms-architect-twin-v3/`, `src/features/stadium-digital-twin/`, `scripts/generateNmsEstimatedGlb.ts`, `docs/research/stadium-reference-library/`.
- All Flyway migrations `V1`–`V21` and Spring security config.
- Pre-existing local files preserved untouched: `backend-java/docker-compose.yml`, `backend-java/docker-compose.yml.bak`, `backend-java/backend-error.txt`, `backend-java/backend-startup-20261224.txt`, `src/screens/Login.tsx`, `STADIUMX_PHASE_10_3_BROWSER_E2E_VISUAL_QA_REPORT.md`.

---

## 5. UI Complexity Findings & Simplified Redesign Plan (Plan Only — Not Yet Implemented)

### Key UX Problems Found Today
1. **Navigation Overload ([Layout.tsx](file:///c:/Users/Prince/Desktop/StadiumX/src/components/Layout.tsx)):** `17` sidebar items across 3 groups, `6` top-bar pills, an Operations dropdown, an Account dropdown, and mobile bottom bar. Fans see too many overlapping hubs (`Matchday Hub`, `Fan Hub`, `Matchday Alerts`, `Venue Explorer`, `Stadium Directory`).
2. **Broken Breadcrumb & Orphaned Route:** `fan-hub` is missing from `SCREEN_CONTEXT_META` in `Layout.tsx` (shows raw slug), and `scheduler` is routed in `App.tsx` with no navigation link.
3. **Engineering Jargon Exposed to Fans:**
   - `GlobalMap.tsx`: `"EPSG:4326 Venue Coordinate Reference Plot"`, `"With WGS84 Coords"`, `"Backend Catalog"`.
   - `VenueExplorer.tsx`: Exposes `"Venue Atlas • 2D & 3D Explorer"` and 4 separate 3D viewer modes (v1/v2/v3/Atlas).
   - `GateScanner.tsx`: `"Spring Boot Atomic Gate Engine (/api/v1/ticketing/gate/validate)"`, `"Sample Signed JSON Shape"`.
   - `SpatialReviewWorkspace.tsx`: `"CRS: ... • Source: ..."`, dense multi-tab inspection UI.
4. **Too Many Nested Tabs:** `FanHub.tsx` has **7 tabs** (`Dashboard`, `Planner`, `Groups`, `Facilities`, `For You`, `Notifications`, `Preferences`), duplicating `MyTickets` companion, `MatchdayDashboard`, and `LiveDashboard`.

### Proposed Simplified Navigation
- **Fan Top Bar (4–5 items max):** `Home` · `Explore 3D` · `Matches` · `Tickets` · `Navigate` *(Profile & Help in top-right avatar menu)*.
- **Staff Tools (hidden unless backend role is `STAFF`/`INCIDENT_RESPONDER`/`COMMAND_ADMIN`):** Single **"Staff"** menu → `Gate Scanner` · `Command Center` · *(collapsed "Advanced Data Tools": `3D Models`, `Data Onboarding`, `Spatial Review`)*.

### Screen-by-Screen Redesign Checklist
| Screen | Simplified Target |
|---|---|
| `Login` | Clean sign-in card with StadiumX logo (only place logo is large) + hero photo. Keep dev-only prefill guard. |
| `Home` | Hero 3D preview visual + 3 clear cards: **Explore Stadiums in 3D**, **Upcoming Matches**, **My Tickets**. Remove dense metric clutter. |
| `VenueExplorer` | **Primary StadiumX showcase.** Clean stadium selector strip (5 `3D_READY` venues first, searchable 43 list in drawer) + simple viewer HUD (`Reset View`, `View From Seat`, `Day/Night`). Hide v1/v2/v3 engineering switcher behind an optional "Model Info" popover with honest *"Estimated geometry — not official seat inventory"* note. |
| `NavigationRoute` | Simple `From` → `To` selector + accessible toggle + clear step list. Drop technical node/graph wording. |
| `EventCatalog` | Clean match cards with city/status chips and one-click "Open Stadium in 3D". |
| `MyTickets` | Clean pass cards + QR modal + "Find My Gate" button linking straight into `NavigationRoute`. Clearly banner sample preview passes. |
| `MatchdayDashboard` + `FanHub` | Merge into one clean **Matchday** tab (Checklist · Alerts · Optional Groups). Remove duplicate `LiveDashboard` route from primary nav. |
| `GlobalMap` | Retire duplicate directory view or simplify to a clean city/name search list inside `Explore 3D` (zero `EPSG:4326`/`WGS84` copy). |
| `GateScanner` *(staff)* | Full-width scanner input/camera + huge green/red result badge. Move technical API path & test JSON buttons into a collapsible "Dev Tools" panel. |
| `ZenithCommand` *(staff)* | Focused status summary (Occupancy, Active Incidents, Alerts) + link to 3D overlay. |
| `DataOnboarding`, `SpatialReviewWorkspace`, `ModelGovernance` *(staff)* | Keep intact inside "Advanced Data Tools" drawer; standardize plain operator headings. |
| `Profile` / `Support` | Keep compact inside avatar menu; include honest session/backend-connected indicator and Help FAQ. |

---

## 6. Deployment Readiness & Blocker Audit

### Honest Component Readiness Matrix
| Subsystem | Readiness Level | Details |
|---|---|---|
| React/Vite Frontend Build & Types | **Locally tested** | `tsc --noEmit` 0 errors, `296/296` Vitest tests, `vite build` clean. |
| 3D Digital Twin (NMS v1/v2/v3 + 4 India venues) | **Locally tested (code/raycast)** | Visually QA'd in prior commits; **all seat/sightline data is `ESTIMATED`**, not surveyed. Real authenticated browser FPS/VRAM profiling still pending. |
| Spring Boot Modular Monolith (`V1`–`V20`) | **Locally tested (prior run)** | Previously live-verified on PG 16.4 (`:5433`) + Redis 7.2 (`:6379`). **All local services are currently stopped** (Docker Desktop not running). |
| Flyway `V21` (43-venue India registry) | **Not live-applied** | SQL statically validated (43 rows, CHECK constraints intact) and packaged into JAR; **never executed against live PostgreSQL yet**. |
| Firebase Auth & Spring JWT Verification | **Requires live E2E** | Code enforces Google JWKS / Admin SDK verification and server DB roles; interactive authenticated browser E2E not completed yet. |
| Stripe Checkout & Payments | **Requires external credentials** | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, and `VITE_STRIPE_PUBLISHABLE_KEY` are empty/placeholders in `.env`. Real charges not verified. |
| QR Credential Signing (`TICKET_SECRET_KEY`) | **Not production-ready** | [TicketCredentialService.java](file:///c:/Users/Prince/Desktop/StadiumX/backend-java/src/main/java/com/stadiumx/ticketing/internal/TicketCredentialService.java#L34-L38) generates an **ephemeral random secret** on boot if `TICKET_SECRET_KEY` is unset — restarting the server or scaling horizontally invalidates all issued tickets! |
| Express Server (`server/` + `vercel.json`) | **CRITICAL security blocker** | [vercel.json](file:///c:/Users/Prince/Desktop/StadiumX/vercel.json) routes `/api/(.*)` to `server/app.ts`, which has: **(a)** CORS allowing **all origins in both branches** (`callback(null, true)`), **(b)** `/api/tickets/validate-gate` unconditionally returning `valid: true, ENTRY_GRANTED`, **(c)** `/api/tickets/generate-qr` signing unauthenticated payloads with hardcoded fallback secret, **(d)** unsigned Stripe webhook fallback when secret is unset, **(e)** unauthenticated `/api/ai/query` & console-log-only `/api/notifications`. |
| Firestore Rules ([firestore.rules](file:///c:/Users/Prince/Desktop/StadiumX/firestore.rules)) | **CRITICAL security blocker** | **(a)** `users/{uid}` `allow create` lets any user self-assign `role: 'admin'`; **(b)** `events/*/seats/*` allows **any signed-in user** to create/update/delete seats; **(c)** `tickets/{id}` allows **any signed-in user** to forge ticket docs; **(d)** `isAdmin()`/`isStaff()` trust unverified `@stadiumx.com` email regex; **(e)** `bookings`/`orders` allow owners to overwrite `totalAmount`/`status`. |
| 3D Asset Storage | **Not production-ready** | Configured as `LOCAL_FS` (`./var/stadiumx-3d-assets`) — ephemeral on containers/serverless. |
| Notifications (SMS/Email/FCM) | **Simulated / unconfigured** | No live SMTP, SMS, or FCM server credentials configured. |
| Backend Deployment Hosting | **Missing** | No `Dockerfile` or CI/CD workflow (`.github/` has only `copilot-instructions.md`). Only `vercel.json` exists for frontend (+ unsafe Express `/api`). |
| Spring `application.yml` Defaults | **Needs prod profile** | Contains local defaults (`stadiumx_dev_secret`, hardcoded fallback `FIREBASE_PROJECT_ID`, `application-local.yml` sets `DEBUG` + SQL `TRACE` bind logging). Needs a dedicated `application-prod.yml` failing fast on missing secrets. |

### Secret Hygiene Check (Values Redacted)
- `.env` exists locally and **is gitignored** (`.gitignore:7:.env*`).
- `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, and `VITE_STRIPE_PUBLISHABLE_KEY` are empty/placeholders.
- `VITE_FIREBASE_*`, `GEMINI_API_KEY`, `TICKET_SECRET_KEY` are set locally (values not inspected/printed).
- Zero secrets committed in `src/shared/lib/firebase.ts` (reads strictly from `import.meta.env`).

### Local Environment Status (Observed Read-Only)
- Docker Desktop daemon: **Stopped** (`//./pipe/docker_engine` unavailable; `config.json` access denied inside sandbox).
- Listening ports check (`5432, 5433, 6379, 8080, 3000, 3001`): **all closed (`False`)**.

---

## 7. Verification Results (Fresh Run — 2026-12-29)

- **`npx tsc --noEmit`:** **PASS** (`0` errors)
- **`npx vitest run`:** **PASS** (`47/47` test files, `296/296` tests passed in `25.00s`). *Note: `firestore.rules.test.ts` evaluated statically because the Firestore emulator is not running.*
- **`npm run build`:** **PASS** (`built in 46.38s`; warning: `vendor-three` `1,063.89 kB` minified / `291.26 kB` gzip).
- **Backend Maven Tests:** **Not re-run** in this audit (zero Java files modified; Docker/Postgres/Redis offline). Prior verified baseline: `mvnw.cmd package -DskipTests -B` (`BUILD SUCCESS`, `V1`–`V21` packaged) and `ModularMonolithArchitectureTest` (`7/7` passed).
- **`git status --short`:**
  - `M backend-java/docker-compose.yml` *(preserved)*
  - `D src/lib/utils.ts` *(removed — verified 0 references)*
  - `M src/screens/Login.tsx` *(preserved)*
  - `?? STADIUMX_PHASE_10_3_BROWSER_E2E_VISUAL_QA_REPORT.md` *(preserved)*
  - `?? backend-java/backend-error.txt` *(preserved)*
  - `?? backend-java/backend-startup-20261224.txt` *(preserved)*
  - `?? backend-java/docker-compose.yml.bak` *(preserved)*
  - `?? STADIUMX_PROJECT_CONSOLIDATION_AUDIT.md` *(this report)*

---

## 8. Recommended Next Implementation Sequence

1. **Security & Deployment Fixes First (Before Any Public Deploy):**
   - Remove the `/api/(.*)` rewrite from [vercel.json](file:///c:/Users/Prince/Desktop/StadiumX/vercel.json) (or retire `server/` + `api/index.ts`) so the unauthenticated Express prototype is **never** exposed publicly.
   - Lock down [firestore.rules](file:///c:/Users/Prince/Desktop/StadiumX/firestore.rules) (block client self-role assignment, block client seat/ticket creation, require `email_verified`, restrict owner updates).
   - Add `application-prod.yml` in `backend-java` that **fails fast** if `TICKET_SECRET_KEY`, DB creds, `FIREBASE_PROJECT_ID`, or `CORS_ALLOWED_ORIGINS` are missing/defaulted (no ephemeral HMAC secret in prod).
2. **Start Docker & Verify Live Database (`V21`):**
   - Start Docker Desktop, verify `stadiumx-postgres` (`:5433`) and `stadiumx-redis` (`:6379`) without deleting volumes, boot Spring Boot to apply `V21`, and run `.\mvnw.cmd test`.
3. **Lightweight Cleanup Pass (With User Approval):**
   - Retire `server/` + unused Express/AI deps (`@google/genai`, `@types/jest`, `autoprefixer`), remove orphaned `EventScheduler.tsx` (or wire it cleanly into Staff), compress `stadiumx-logo.png`, and archive historical `STADIUMX_*_REPORT.md` files into `docs/reports/`.
4. **Simplified Clean UI Redesign (Per Section 5):**
   - Reduce fan navigation to 5 clear links (`Home`, `Explore 3D`, `Matches`, `Tickets`, `Navigate`), tuck staff/data tools into a single role-gated `Staff` menu, merge `MatchdayDashboard` + `FanHub`, and strip internal jargon (`EPSG:4326`, endpoint URLs, v1/v2/v3 labels).
5. **Deploy & Final Live QA:**
   - Deploy **React/Vite frontend** to Vercel (pointing `VITE_SPRING_API_URL` to hosted Spring Boot; static SPA fallback only).
   - Containerize and deploy **Spring Boot backend** (`Dockerfile` → Railway/Render/Fly.io/Cloud Run) backed by managed **PostgreSQL + PostGIS** and **Redis**, with `TICKET_SECRET_KEY` and Firebase Admin credentials injected via secrets manager.
   - Run authenticated Chrome E2E verification across login, 3D venue switching, seat selection, `View From Seat`, tickets, wayfinding, and staff gate scanning.
