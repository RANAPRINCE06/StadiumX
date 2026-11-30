# StadiumX — Milestone 2.1 Spatial Implementation Audit

**Audit Date:** 2026-11-30  
**Target Milestone:** Milestone 2.2 Pre-Implementation Analysis  
**Auditor:** Principal GIS & PostGIS Architect  

---

## 1. Executive Summary

Milestone 2.1 established the initial database schema (`V1`, `V2`, `V3`), JPA entities, spatial services, and baseline seed data for the Narendra Modi Stadium. While the architectural layout provides a solid foundation for modular domain encapsulation, this audit identifies critical discrepancies between mathematical assumptions, coordinate systems, and data verification classifications that must be resolved in Milestone 2.2 before production indoor navigation can be deployed.

---

## 2. Detailed Findings

### 2.1 Coordinate Systems & Transformation Shortcomings

1. **Confusion Between Tangential Spherical Approximation and Projected CRS:**
   - In `CoordinateTransformationServiceImpl`, the forward and inverse conversion uses an equirectangular/spherical approximation with a mean spherical radius ($R = 6,378,137\text{ m}$).
   - While forward and inverse transformations mathematically invert each other within millimeter tolerances, this **does NOT guarantee real-world millimeter accuracy on the WGS 84 ellipsoid**.
   - Earth is an oblate spheroid ($f \approx 1/298.257223563$). Over distances of 500m–1000m, spherical approximations introduce metric errors of 0.5m to 2.5m compared to rigorous Transverse Mercator (UTM Zone 43N / `EPSG:32643`) projections.
   - The database stores `projected_srid = 32643`, but the Java service did not actually project through `EPSG:32643`; it bypassed projected CRS entirely in favor of flat tangential trigonometry.

2. **Mixing of Local Metric (SRID 0) and Projected Coordinates:**
   - `local_location`, `local_boundary`, and `local_position` are stored with PostGIS `SRID 0`.
   - `SRID 0` is an unreferenced Cartesian plane. PostGIS treats it as purely planar Euclidean geometry without spatial reference or projection metadata.
   - Calling geographic functions or attempting `ST_Transform` directly on `SRID 0` geometry fails.
   - A clear two-stage transformation pipeline is required:
     $$\text{Geographic (EPSG:4326)} \iff \text{Projected UTM 43N (EPSG:32643)} \iff \text{Stadium-Local Frame (SRID 0)}$$
     $$\text{Stadium-Local Frame (SRID 0)} \iff \text{Three.js 3D Coordinate Frame}$$

3. **Missing Three.js Axis Mapping:**
   - Three.js uses a right-handed Cartesian coordinate system where **Y is UP**, **X is RIGHT**, and **Z is OUT OF THE SCREEN (towards the viewer)**.
   - Stadium-local GIS uses **Z as ELEVATION (UP)**, **X as EAST/PITCH-WIDTH**, and **Y as NORTH/PITCH-LENGTH**.
   - No explicit axis mapping was defined, creating risks for inverted or sideways 3D asset rendering.

---

### 2.2 Seed Data Verification & Provenance Inaccuracies

Audit of `V3__seed_narendra_modi_stadium.sql`:

| Entity | Seeded Code | Seeded Status | True Status | Audit Justification |
| :--- | :--- | :--- | :--- | :--- |
| **Stadium** | `NMS-AHM` | `ACTIVE` / Verified | **VERIFIED** | Official centroid ($23.0917^\circ\text{ N}, 72.5975^\circ\text{ E}$), city, and 132,000 capacity are publicly verified by GCA and BCCI. |
| **Coordinate Reference** | `1.0.0` | `VERIFIED` | **VERIFIED** | Pitch center datum and UTM 43N assignment are verified reference definitions. |
| **Stadium Levels** | Levels 0–3 | `ACTIVE` | **ESTIMATED** | Relative elevations (0m, 4.5m, 12m, 22m) are architectural approximations; structural engineering drawings have not been surveyed. |
| **Venue Gates** | `GATE-1` to `GATE-4` | `VERIFIED` | **ESTIMATED** | Gate names exist publicly, but exact turnstile counts (6, 12, 18, 16) and precise coordinates were mathematically generated estimates. |
| **Seating Sections** | `SEC-REL-*`, `SEC-ADA-*`, etc. | `VERIFIED` | **UNVERIFIED** | Stand names (Reliance End, Adani End) are real, but sub-section capacities and polygon boundaries are unmeasured placeholders. |
| **Facilities** | Medical, Restroom, Water, F&B | `VERIFIED` | **ESTIMATED** | Positions were synthetically derived from concourse radial distances, not physically surveyed on-site. |
| **Navigation Nodes** | `NAV-*` | `VERIFIED` | **PLACEHOLDER** | Only 4 nodes seeded for architectural demonstration; completely insufficient for real turn-by-turn routing. |
| **Navigation Edges** | Corridors | `OPEN` | **PLACEHOLDER** | Simulated connectivity for integration test validation. |

**Critical Flaw:** Seeded records were tagged as `VERIFIED`, violating the safety invariant that unmeasured spatial data must never be presented as verified navigation geometry.

---

### 2.3 Spatial Validation & Import Pipeline Gaps

1. **No Spatial Import Mechanism:**
   - Currently, adding or updating venue geometry requires manual SQL or single REST entity creation (`POST /api/v1/admin/stadiums/{id}/gates`).
   - No pipeline exists to bulk import GeoJSON or CSV survey files, perform dry-run validations, detect topological errors, or generate validation reports.
2. **Missing Granular Lifecycle States:**
   - The system only supported `DRAFT`, `PENDING_VERIFICATION`, `VERIFIED`, `PUBLISHED`.
   - Lacks `PENDING_VALIDATION` and `VALIDATED` states for automated schema and topological linting before human review.
3. **Public Exposure of Unverified Data:**
   - `GET /api/v1/stadiums/{id}/navigation-nodes` and `/navigation-edges` returned all records regardless of provenance status. Unverified data could be surfaced to end-user navigation clients.

---

## 3. Remediation Strategy for Milestone 2.2

1. **Mathematical Rigor in Projections:**
   - Implement rigorous Transverse Mercator / PostGIS `ST_Transform` between EPSG:4326 and EPSG:32643.
   - Define exact Translation + Rotation formulas between EPSG:32643 and Stadium-Local Metric Frame (SRID 0).
   - Document explicit Three.js coordinate mapping ($X \rightarrow X, Y \rightarrow -Z, Z \rightarrow Y$).
2. **Flyway Migration `V4__spatial_import_provenance.sql`:**
   - Create tables: `spatial_import_batches`, `spatial_import_items`, and `spatial_validation_errors`.
   - Update `ck_coord_provenance` and related check constraints to support complete publication lifecycle: `DRAFT`, `PENDING_VALIDATION`, `VALIDATED`, `PENDING_VERIFICATION`, `VERIFIED`, `PUBLISHED`, `REJECTED`.
   - Downgrade synthetic seeded V3 records in `venue_gates`, `seating_sections`, `stadium_facilities`, and `navigation_*` from `VERIFIED` to `ESTIMATED` / `UNVERIFIED` / `PLACEHOLDER`.
3. **Spatial Data Import Pipeline:**
   - Support multipart upload of GeoJSON (`FeatureCollection`) and CSV files.
   - Implement dry-run preview, geometry validation (`ST_IsValid`, `ST_IsEmpty`, boundary containment, duplicate codes), batch commit, review, and publication APIs.
4. **Data Quarantine in Public APIs:**
   - Restrict public navigation and facility APIs to return only `PUBLISHED` or `VERIFIED` records unless explicitly querying in administrative draft mode.
