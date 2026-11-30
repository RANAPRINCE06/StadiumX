# StadiumX Enterprise Backend (Java 21 / Spring Boot 3.4)

## Overview
This service powers the core business logic, geospatial PostGIS calculations, high-concurrency ticket reservations, and digital twin metadata for the StadiumX cricket ecosystem.

## Prerequisites
- Java 21 LTS (e.g. Eclipse Adoptium Temurin 21)
- Apache Maven 3.9+
- Docker & Docker Compose v2+

## Architecture & Modular Monolith
Structured under `com.stadiumx`:
- `common`: Standard API response envelopes, error handling, correlation tracking, UUIDv7 base entity.
- `identity`: Stateless Firebase ID token verification and Spring Security configuration.
- `users`: User profile management and concurrency-safe Just-In-Time (JIT) provisioning.
- `stadiums`: Geographic stadium catalog, PostGIS spatial foundation, venue levels, gates, seating sections, facilities, coordinate transformation service, spatial import pipeline, and indoor navigation graph foundation.
- `navigation`: High-speed indoor graph routing engine (JGraphT 1.5.2), admissible 3D Euclidean A* search, Dijkstra baseline, accessibility constraints, and turn-by-turn guidance.
- Documented future modules: `venues`, `matches`, `seating`, `bookings`, `payments`, `ticketing`, `groups`, `incidents`, `response`, `notifications`.

---

## Milestone 2.3: Indoor Navigation & Graph Routing Engine

### Key Capabilities

1. **In-Memory Graph Engine (JGraphT 1.5.2):**
   - High-throughput directed weighted graph (`SimpleDirectedWeightedGraph<UUID, NavigationDirectedEdge>`).
   - Decoupled from database per query: sub-millisecond route calculations ($< 3\text{ ms}$).
   - Dynamic weight adaptation (`AsWeightedGraph`) prevents concurrent race conditions across simultaneous requests.

2. **Admissible A* Pathfinding (`AStarPathfinder`):**
   - Employs custom 3D Euclidean distance admissible heuristic ($h(u, v) = \sqrt{\Delta x^2 + \Delta y^2 + \Delta z^2}$).
   - Proven admissible ($h \le d^*$) and monotonic (consistent), reducing vertex expansions by $> 75\%$ compared to Dijkstra.
   - Retains `DijkstraPathfinder` for baseline verification and fallback.

3. **Multi-Level Transitions & Digital Twin Alignment:**
   - Multi-level elevation continuity across Ground, Lower Concourse, Club Level, and Upper Concourse.
   - Explicit modeling of `STAIRS`, `ELEVATOR`, `RAMP`, and `ESCALATOR`.
   - Dual-frame coordinate projection: Every route node includes metric local offsets and Three.js 3D coordinates ($X_{\text{three}}, Y_{\text{three}}, Z_{\text{three}}$).

4. **Universal Accessibility Routing (`RoutePreferences`):**
   - `WHEELCHAIR` / `accessibleOnly`: Strictly prohibits staircases ($w = \infty$) and escalators; prioritizes elevators and ramps.
   - `avoidStairs`: Imposes heavy impedance penalty ($20\times + 100\text{m}$) to prefer elevators/ramps while avoiding disconnected routing.
   - Biomechanical stair ascent ($1.5\times + 2.0\times \Delta z$) vs descent ($1.1\times + 0.5\times |\Delta z|$) asymmetric weighting.

5. **Strict Provenance Quarantine & Simulation Mode:**
   - Live production routing filters out all `DRAFT`, `ESTIMATED`, and `UNVERIFIED` nodes/edges.
   - Simulation mode (`simulationMode = true` or `POST /routes/preview`) allows safe testing against draft CAD/BIM data with `isSimulation: true` response flag.

6. **Context-Aware Turn-by-Turn Guidance (`TurnByTurnGenerator`):**
   - Computes relative vector headings ($\Delta\theta$) for left/right/straight instructions.
   - Explicit floor change prompts: "Climb stairs to Level 1 Concourse", "Take elevator to Club Level".

---

### Primary Navigation API Endpoints (`/api/v1/stadiums/{stadiumId}/navigation`)
- `POST /api/v1/stadiums/{id}/navigation/routes` — Calculate optimal route between nodes or spatial points.
- `GET /api/v1/stadiums/{id}/navigation/routes/{routeId}` — Retrieve cached calculated route.
- `POST /api/v1/stadiums/{id}/navigation/routes/preview` — Calculate simulation route preview (draft/unverified data).
- `DELETE /api/v1/stadiums/{id}/navigation/cache` — Invalidate stadium graph cache (Admin/Staff only).

---

## Milestone 2.2: Spatial Data Verification, Validation & Import Pipeline

### Key Capabilities

1. **Rigorous Coordinate Transformation Engine (`UtmProjectionEngine` & `CoordinateTransformationService`):**
   - **Geographic Frame (WGS 84, EPSG:4326):** Decimal degrees for exterior GPS and perimeter boundaries.
   - **Projected Frame (UTM Zone 43N, EPSG:32643):** Ellipsoidal Transverse Mercator conformal projection on WGS 84 ellipsoid ($a = 6378137.0\text{ m}, f = 1/298.257223563$).
   - **Stadium-Local Metric Frame (SRID 0):** Metric offsets from pitch origin $(0,0,0)$ rotated by pitch True North azimuth $\theta$.
   - **Three.js 3D Scene Frame:** WebGL Y-up convention ($X_{\text{three}} = X_{\text{local}}, Y_{\text{three}} = Z_{\text{local}}, Z_{\text{three}} = -Y_{\text{local}}$).
   - Validated round-trip numerical accuracy $\le 5\text{ mm}$ over 2,500km baseline.

2. **Spatial Data Import Pipeline (`SpatialImportService`):**
   - Supports GeoJSON (`FeatureCollection`) and delimited CSV formats.
   - Topological and geometric validation (`ST_IsValid`, `ST_IsEmpty`, coordinate bounds, polygon ring closure).
   - Perimeter geofence verification (confirms points fall inside stadium boundary polygon).
   - Dry-run preview (`/preview`) and validation logging (`/validate`) before committing.

3. **Controlled Publication Lifecycle & Provenance:**
   - Strict state machine: `DRAFT` $\rightarrow$ `PENDING_VALIDATION` $\rightarrow$ `VALIDATED` $\rightarrow$ `COMMITTED` $\rightarrow$ `PENDING_VERIFICATION` $\rightarrow$ `VERIFIED` $\rightarrow$ `PUBLISHED`.
   - Public APIs quarantine unverified geometry; only `VERIFIED` or `PUBLISHED` records appear in live wayfinding.

4. **Narendra Modi Stadium Data Register:**
   - Distinguishes verified public facts (132,000 capacity, centroid $23.0917^\circ\text{ N}, 72.5975^\circ\text{ E}$, UTM 43N CRS) from estimated operational geometry (gates, concourse amenities) and placeholder navigation graphs.

---

### Primary API Endpoints

#### Public Venue Endpoints (`/api/v1/stadiums`)
- `GET /api/v1/stadiums` — List all registered cricket stadiums.
- `GET /api/v1/stadiums/{id}` — Get stadium details by ID.
- `GET /api/v1/stadiums/code/{code}` — Get stadium by code (e.g. `NMS-AHM`).
- `GET /api/v1/stadiums/{id}/levels` — Get vertical concourses and structural levels.
- `GET /api/v1/stadiums/{id}/gates` — Get perimeter gates and turnstiles.
- `GET /api/v1/stadiums/{id}/sections` — Get seating sections and stands.
- `GET /api/v1/stadiums/{id}/facilities` — Get concourse amenities (optional `facilityType` filter).
- `GET /api/v1/stadiums/{id}/coordinate-reference` — Get spatial transformation parameters.
- `GET /api/v1/stadiums/{id}/navigation-nodes` — Get verified/published navigation waypoints (pass `includeUnverified=true` for admin audit).
- `GET /api/v1/stadiums/{id}/navigation-edges` — Get navigation graph connections.
- `GET /api/v1/stadiums/{id}/spatial/nearby-gates` — Proximity gates lookup (PostGIS `ST_DWithin` on geography).
- `GET /api/v1/stadiums/{id}/spatial/nearby-facilities` — Proximity facilities lookup.
- `GET /api/v1/stadiums/{id}/spatial/transform-coordinates` — Global to local coordinate transform.

#### Admin Spatial Import Pipeline (`/api/v1/admin`)
*Requires `@PreAuthorize("hasRole('COMMAND_ADMIN')")` with verified Firebase bearer token.*
- `POST /api/v1/admin/stadiums/{id}/spatial-imports/preview` — Dry-run preview of dataset without persistence.
- `POST /api/v1/admin/stadiums/{id}/spatial-imports/validate` — Validate dataset and record error logs.
- `POST /api/v1/admin/stadiums/{id}/spatial-imports/commit` — Persist valid entities with `PENDING_VERIFICATION`.
- `GET /api/v1/admin/stadiums/{id}/spatial-imports` — List import batches for a stadium (paginated).
- `GET /api/v1/admin/spatial-imports/{batchId}` — Get batch metadata and status.
- `GET /api/v1/admin/spatial-imports/{batchId}/report` — Detailed validation error report.
- `POST /api/v1/admin/spatial-imports/{batchId}/verify` — Surveyor sign-off, marks batch as `VERIFIED`.
- `POST /api/v1/admin/spatial-imports/{batchId}/publish` — Admin release, activates entities as `PUBLISHED`.

---

## Quick Start (Local Development)

### 1. Launch Infrastructure
Start PostgreSQL 16 (with PostGIS 3.4) and Redis 7.2:
```bash
docker compose -f docker-compose.yml up -d
```

### 2. Run Application
```bash
mvn spring-boot:run -Dspring-boot.run.profiles=local
```

### 3. Access Interfaces
- Swagger UI: [http://localhost:8080/swagger-ui.html](http://localhost:8080/swagger-ui.html)
- OpenAPI JSON: [http://localhost:8080/v3/api-docs](http://localhost:8080/v3/api-docs)
- Actuator Health: [http://localhost:8080/actuator/health](http://localhost:8080/actuator/health)

## Running Tests
Run unit, repository, and ArchUnit modularity tests:
```bash
mvn test
```
