# StadiumX — Milestone 4.1 Runtime Integration, Database & Visual QA Report

**Date:** 2026-12-26  
**Branch / HEAD:** `main` @ `c742be5` (zero commits, pushes, resets, cleans, or stashes performed)  
**Scope:** Multi-stadium runtime integration, Flyway `V21` verification, seat-view validation, geometry performance audit, regression testing, and honest browser/GPU blocker reporting.

---

## 1. Executive Classification Matrix

| Check Area | Status | Evidence / Exact Blocker |
|---|---|---|
| **1. Repository Safety & NMS Preservation** | **PASS** | `HEAD` unchanged at `c742be5`. `nms-ahm-estimated-v1.glb` SHA-256 matches backup archive (`0f7dc4e4...6e7db36`). Zero edits to NMS v1/v2/v3/v3.1, `Login.tsx`, or Docker Compose files. |
| **2a. `V21` SQL Migration Completeness (43 venues)** | **PASS** | **Defect found & fixed:** `V21` originally seeded only 5 `3D_READY` venues; updated from `indiaStadiumRegistry.ts` to seed **all 43 unique venues** (`5` `3D_READY`, `38` `RESEARCHED_ONLY`). Every row passes India bounds & CHECK value validation. |
| **2b. `V21` Non-Bookable Safeguards** | **PASS** | Static SQL verification confirms `ck_sgm_non_bookable CHECK (is_bookable_inventory = FALSE)` and `ck_sess_non_bookable CHECK (inventory_status = 'ESTIMATED_NON_BOOKABLE')`. |
| **2c. Live PostgreSQL `V21` Execution & Redis** | **BLOCKED** | Docker Desktop is stopped (`//./pipe/dockerDesktopLinuxEngine: The system cannot find the file specified`); ports `5433` and `6379` are not listening. No DB reset/volume deletion attempted. |
| **3. Interactive Chrome Browser Testing (5 venues)** | **BLOCKED** | Local ports `3000`, `8080`, and `9222` (Chrome CDP) are not listening; authenticated interactive Firebase sign-in is required inside StadiumX (auth **never** bypassed). |
| **4. Seat View Engine Validation (All 4 new venues)** | **PASS** | Programmatically validated all **22 stands** across `EDEN-CCU`, `WANKHEDE-BOM`, `CHINNASWAMY-BLR`, and `HPCA-DHM` via Node (`audit_m41_metrics.mjs`): realistic distances (`73.4–106.8 m`), elevation angles (`0.9°–9.5°`), roof coverage classification, `nonBookable: true` (100%), and honest `Estimated sightline` disclaimers. |
| **5. Visual QA Screenshots (1920/1366/768/390)** | **BLOCKED** | Blocked by stopped frontend server (`:3000`), stopped Chrome CDP (`:9222`), and interactive Firebase login gate. No screenshots fabricated. |
| **6a. Analytical Geometry & Catalog Performance** | **PASS** | Real Node measurements recorded below (`catalogGenMs` `1.42–8.26 ms`, exact triangle counts from live `BufferGeometry` outputs). |
| **6b. Hardware GPU FPS / Draw Calls / VRAM** | **NOT TESTED** | Cannot be truthfully measured without an interactive hardware-accelerated browser session. No FPS or VRAM values fabricated. |
| **7a. Frontend TypeScript (`npx tsc --noEmit`)** | **PASS** | `0` errors. |
| **7b. Frontend Vitest (`npx vitest run`)** | **PASS** | **47/47 test files, 290/290 tests passed** (incl. `indiaStadiumEcosystem` `8/8`, `nmsArchitectTwin` `10/10`, `nmsV3` `7/7`, `venueExplorerUi` `8/8`). |
| **7c. Frontend Production Build (`npm run build`)** | **PASS** | Built cleanly in `45.94s`. Lazy chunks: `PriorityVenueScene` `12.98 kB`, `MultiStadiumDigitalTwinViewer` `26.80 kB`, `IndiaStadiumExplorer` `62.93 kB`. |
| **7d. Backend Package Build (`mvnw.cmd package -DskipTests -B`)** | **PASS** | `BUILD SUCCESS` in `25.361 s`. All **21 Flyway migrations (`V1`–`V21`)** copied into `stadiumx-backend-0.0.1-SNAPSHOT.jar`. |
| **7e. Backend `ModularMonolithArchitectureTest`** | **PASS** | `7/7` tests passed, `0` failures, `0` skipped (`11.44 s`). |
| **7f. Full Backend Maven Integration Suite (`mvnw.cmd test`)** | **BLOCKED** | Stalled inside the first Spring Boot test after the Mockito dynamic `byte-buddy-agent` warning (zero new Surefire reports written after 180s in sandboxed execution with Docker/Redis stopped). Gracefully canceled; not claimed as passed. |

---

## 2. Database & `V21` Migration Defect Found and Fixed

During Milestone 4.1 inspection, a genuine gap was found in [V21__india_stadium_registry_metadata.sql](file:///c:/Users/Prince/Desktop/StadiumX/backend-java/src/main/resources/db/migration/V21__india_stadium_registry_metadata.sql):
- **Before:** Only the `5` `3D_READY` venues were seeded.
- **After:** Regenerated directly from [indiaStadiumRegistry.ts](file:///c:/Users/Prince/Desktop/StadiumX/src/features/stadium-digital-twin/registry/indiaStadiumRegistry.ts) (zero drift) to seed **all 43 unique venues** (`ON CONFLICT (venue_code) DO NOTHING`), with `NMS-AHM` safely linked via nullable subquery `(SELECT id FROM stadiums WHERE code = 'NMS-AHM' LIMIT 1)`.
- **Static validation output:**
  ```json
  {"updatedRows":43,"uniqueSlugs":43,"uniqueCodes":43,"ready3D":5,"researchedOnly":38,"hasNonBookableChecks":true}
  ```

---

## 3. Real Measured Geometry, Seat-View & Catalog Performance

Measured directly by instantiating the actual Three.js geometry builders and `buildSeatCatalogForStadium()` / `computeViewFromSeatRig()` engines in Node v24.14.0:

| Venue | Stands | Instanced Seats | Catalog Gen (ms) | Stand/Roof/Env Tris | Instanced Seat Tris | Total Tris | Sample Distance Range (m) | Sample Elevation (°) | Non-Bookable |
|---|---:|---:|---:|---:|---:|---:|---|---|---|
| `EDEN-CCU` | 7 | 2,968 | **8.26 ms** | 10,616 | 35,616 | 46,232 | 81.7–106.8 m | 1.3°–8.7° | 100% |
| `WANKHEDE-BOM` | 6 | 1,928 | **1.42 ms** | 8,320 | 23,136 | 31,456 | 74.6–93.3 m | 1.2°–9.5° | 100% |
| `CHINNASWAMY-BLR` | 5 | 1,700 | **5.02 ms** | 7,256 | 20,400 | 27,656 | 73.4–91.8 m | 1.3°–8.4° | 100% |
| `HPCA-DHM` | 4 | 956 | **2.10 ms** | 5,552 | 11,472 | 17,024 | 79.9–81.5 m | 0.9°–1.4° | 100% |

*Note: `NMS-AHM` retains its existing untouched v2 (`47,904` instanced chairs) and v3 (`~27,160` structural envelope tris) models. All procedural sightlines are classified as `ESTIMATED` — not certified surveyed sightlines.*

---

## 4. Actual Command Outputs Recorded

- **Docker check (`BypassSandbox: true`):**
  `error during connect: Get "http://%2F%2F.%2Fpipe%2FdockerDesktopLinuxEngine/v1.47/containers/json?all=1": open //./pipe/dockerDesktopLinuxEngine: The system cannot find the file specified.`
- **Listening ports check (`3000, 5433, 6379, 8080, 9222`):** *(empty — none listening)*
- **NMS v1 SHA-256 integrity:**
  `0f7dc4e4519619bee65c2505b6fbc0125709174f2ed9d9991d8878abd6e7db36` (exact match between `public/models/` and `backups/nms-existing-model-v1-archive/`)
- **Frontend (`npx tsc --noEmit && npx vitest run && npm run build`):**
  `Test Files 47 passed (47) | Tests 290 passed (290) | ✓ built in 45.94s`
- **Backend package (`.\mvnw.cmd package -DskipTests -B`):**
  `Copying 21 resources from src\main\resources to target\classes | BUILD SUCCESS | Total time: 25.361 s`
- **Backend architecture test (`.\mvnw.cmd test -Dtest=ModularMonolithArchitectureTest -B`):**
  `Tests run: 7, Failures: 0, Errors: 0, Skipped: 0 | BUILD SUCCESS | Total time: 35.823 s`

---

## 5. Exact Manual Steps to Unblock Remaining Live Checks

1. Start **Docker Desktop** (`C:\Program Files\Docker\Docker\Docker Desktop.exe`), then verify existing containers (never delete volumes):
   ```powershell
   docker ps -a
   ```
   Start stopped `stadiumx-postgres` (`:5433`) and `stadiumx-redis` (`:6379`).
2. Start Spring Boot backend so Flyway applies `V21` (seeding all 43 venues and verifying CHECK constraints):
   ```powershell
   cd backend-java; .\mvnw.cmd spring-boot:run
   ```
3. Run the full Maven test suite outside the sandbox with Redis/Postgres up:
   ```powershell
   cd backend-java; .\mvnw.cmd test
   ```
4. Start Vite (`npm run dev:client`), sign in interactively via Firebase in Chrome (do not bypass auth), open **Venue Explorer → India 3D Atlas (43 Venues)**, and capture visual & DevTools GPU screenshots across `1920×1080`, `1366×768`, `768×1024`, and `390×844` for all 5 `3D_READY` venues.
