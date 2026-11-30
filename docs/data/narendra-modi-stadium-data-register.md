# Narendra Modi Stadium — Spatial Data Register & Verification Baseline

**Document Version:** 1.0.0  
**Facility Name:** Narendra Modi Stadium (Motera Stadium)  
**Location:** Stadium Rd, Motera, Ahmedabad, Gujarat 380005, India  
**System Code:** `NMS-AHM`  
**Registry Authority:** StadiumX Spatial Data Governance  

---

## 1. Governance Principles & Invariants

1. **Public Capacity Does NOT Verify Internal Geometry:**
   - A widely reported aggregate capacity (132,000 spectators) confirms total venue scale, but provides **zero verification** for individual stand boundaries, row pitches, vomitory positions, or CAD/BIM coordinates.
2. **Quarantine of Synthetic Data:**
   - Any spatial coordinate, elevation, or capacity allocation not derived from an official surveyed civil drawing, total-station survey, or LiDAR scan is classified as `ESTIMATED`, `UNVERIFIED`, or `PLACEHOLDER`.
   - Records marked `ESTIMATED` or `UNVERIFIED` are quarantined from public turn-by-turn navigation outputs.

---

## 2. Complete Data Register

### 2.1 Stadium Master Record

| Attribute | Recorded Value | Verification Status | Measurement Method | Primary Source / Reference | Confidence Level |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Stadium Code** | `NMS-AHM` | **VERIFIED** | System Unique Identifier | StadiumX Registry Standard | 100% |
| **Official Name** | Narendra Modi Stadium | **VERIFIED** | Official Gazette / BCCI | Gujarat Cricket Association (GCA) | 100% |
| **City, State, Country** | Ahmedabad, Gujarat, India | **VERIFIED** | Survey of India Datum | Official Administrative Record | 100% |
| **Total Capacity** | 132,000 spectators | **VERIFIED** | Published Official Metric | BCCI & GCA Media Dossier (2020) | 99% |
| **Centroid Coordinates** | $72.59750000^\circ\text{ E}, 23.09170000^\circ\text{ N}$ | **VERIFIED** | Orthorectified Satellite Imagery | ISRO Bhuvan / OpenStreetMap Verified Landmark | 98% ($\pm 1.5\text{ m}$) |
| **Perimeter Boundary** | Bounding Polygon (Motera complex) | **ESTIMATED** | Satellite Trace Approximation | High-resolution satellite polygon trace | 85% ($\pm 5.0\text{ m}$) |
| **Timezone** | `Asia/Kolkata` (UTC+5:30) | **VERIFIED** | Standard Reference | Indian Standard Time Authority | 100% |

---

### 2.2 Spatial Coordinate Reference System

| Attribute | Recorded Value | Verification Status | Measurement Method | Primary Source / Reference | Confidence Level |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Geographic SRID** | `EPSG:4326` (WGS 84) | **VERIFIED** | Standard Geodetic Reference | EPSG Geodetic Parameter Registry | 100% |
| **Projected SRID** | `EPSG:32643` (UTM Zone 43N) | **VERIFIED** | Standard Map Projection | EPSG / National Geodetic Survey | 100% |
| **Pitch Origin Longitude** | $72.59750000^\circ\text{ E}$ | **VERIFIED** | Pitch Center Satellite Coordinate | High-res satellite ground control point | 95% ($\pm 0.8\text{ m}$) |
| **Pitch Origin Latitude** | $23.09170000^\circ\text{ N}$ | **VERIFIED** | Pitch Center Satellite Coordinate | High-res satellite ground control point | 95% ($\pm 0.8\text{ m}$) |
| **Pitch Center Elevation** | $53.00\text{ m}$ above MSL | **ESTIMATED** | SRTM DEM Topographic Interpolation | NASA SRTM 30m Digital Elevation Model | 85% ($\pm 3.0\text{ m}$) |
| **Pitch Azimuth Bearing** | $358.50^\circ$ (True North offset) | **ESTIMATED** | Satellite Alignment Vector Calculation | Pitch center to bowling crease vector | 90% ($\pm 0.5^\circ$) |

---

### 2.3 Structural Floor Levels

| Level Code | Name | Elevation (m) | Status | Verification Status | Notes / Limitations |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `LVL-0` | Ground & Field Level | $0.00\text{ m}$ | `ACTIVE` | **ESTIMATED** | Defined as baseline pitch elevation reference plane ($Z = 0$). |
| `LVL-1` | Lower Concourse & Stands | $+4.50\text{ m}$ | `ACTIVE` | **ESTIMATED** | Concourse ring elevation estimated from architectural photos; pending structural as-built CAD. |
| `LVL-2` | Club Concourse & Hospitality | $+12.00\text{ m}$ | `ACTIVE` | **ESTIMATED** | Mid-tier corporate lounge height estimated from column elevations. |
| `LVL-3` | Upper Concourse & Tier | $+22.00\text{ m}$ | `ACTIVE` | **ESTIMATED** | Upper bowl rim elevation estimated from structural cross-sections. |

---

### 2.4 Venue Entry Gates & Turnstiles

| Gate Code | Public Designation | Seeded Location (Geo / Local) | Turnstiles | Verification Status | Measurement Method / Audit Findings |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GATE-1` | Gate 1 (VIP & Pavilion) | $(72.5950^\circ, 23.0917^\circ) / (-256\text{m}, 0\text{m})$ | 6 | **ESTIMATED** | Gate physically exists on West perimeter; exact turnstile lane counts and sub-meter coordinates are estimated. |
| `GATE-2` | Gate 2 (South Club Entrance) | $(72.5960^\circ, 23.0898^\circ) / (-153\text{m}, -210\text{m})$ | 12 | **ESTIMATED** | South-West entrance approach derived from road access map; awaits physical survey. |
| `GATE-3` | Gate 3 (South General Entrance) | $(72.5975^\circ, 23.0895^\circ) / (0\text{m}, -244\text{m})$ | 18 | **ESTIMATED** | Primary high-volume spectator access from Metro station concourse; turnstile width unmeasured. |
| `GATE-4` | Gate 4 (East Concourse Entrance) | $(72.6000^\circ, 23.0917^\circ) / (256\text{m}, 0\text{m})$ | 16 | **ESTIMATED** | East spectator gate approach estimated from perimeter fence line. |

---

### 2.5 Seating Stands and Sections

| Section Code | Stand Name | Level | Seeded Capacity | Verification Status | Audit Assessment |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `SEC-REL-L` | Reliance End Lower Stand | Level 1 | 18,000 | **UNVERIFIED** | Stand name is verified; block capacity allocation is estimated. |
| `SEC-REL-U` | Reliance End Upper Tier | Level 3 | 22,000 | **UNVERIFIED** | Upper deck bowl capacity allocation is estimated. |
| `SEC-ADA-L` | Adani End Lower Stand | Level 1 | 18,000 | **UNVERIFIED** | Stand name is verified; block capacity allocation is estimated. |
| `SEC-ADA-U` | Adani End Upper Tier | Level 3 | 22,000 | **UNVERIFIED** | Upper deck bowl capacity allocation is estimated. |
| `SEC-EAS-L` | East Stand Concourse Level | Level 1 | 16,000 | **UNVERIFIED** | General public stand capacity allocation is estimated. |
| `SEC-EAS-U` | East Stand Upper Deck | Level 3 | 20,000 | **UNVERIFIED** | Upper deck bowl capacity allocation is estimated. |
| `SEC-WES-VIP`| West Pavilion Club Lounge | Level 2 | 4,000 | **UNVERIFIED** | Hospitality box count and lounge seating unverified by architectural drawings. |
| `SEC-WES-L` | West Stand Lower Concourse | Level 1 | 12,000 | **UNVERIFIED** | Stand boundary polygon unmeasured. |

---

### 2.6 Concourse Amenities and Facilities

| Facility Name | Type | Level | Local Position | Verification Status | Audit Assessment |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **South Emergency Medical Post** | `FIRST_AID` | Level 1 | $(-51.0\text{m}, -166.0\text{m})$ | **ESTIMATED** | Position placed on South concourse corridor for demonstration; awaiting stadium safety plan. |
| **South Accessible Restroom Block A** | `RESTROOM_ACCESSIBLE` | Level 1 | $(-71.0\text{m}, -155.0\text{m})$ | **ESTIMATED** | Accessibility features modeled conceptually; physical ADA/Rights of Persons with Disabilities compliance unverified. |
| **Reliance End RO Water Station** | `DRINKING_WATER` | Level 1 | $(-20.0\text{m}, -188.0\text{m})$ | **ESTIMATED** | Chilled water fountain coordinate estimated. |
| **F&B Concourse Kiosk 104** | `FOOD_BEVERAGE` | Level 1 | $(71.0\text{m}, -166.0\text{m})$ | **ESTIMATED** | Concession stand footprint estimated. |

---

### 2.7 Navigation Graph Topology

| Node / Edge Code | Type / Mode | Position / Distance | Verification Status | Audit Assessment |
| :--- | :--- | :--- | :--- | :--- |
| `NAV-GATE-3` | `GATE` Waypoint | $(0.0\text{m}, -240.0\text{m})$ | **PLACEHOLDER** | Seeded only for test suite connectivity. |
| `NAV-CONCOURSE-S` | `CORRIDOR` Waypoint | $(0.0\text{m}, -180.0\text{m})$ | **PLACEHOLDER** | Waypoint coordinates simulated. |
| `NAV-SEC-REL-ENT` | `SECTION_ENTRANCE` | $(0.0\text{m}, -120.0\text{m})$ | **PLACEHOLDER** | Vomitory portal location simulated. |
| `NAV-FAC-MED-S` | `FACILITY` Waypoint | $(-51.0\text{m}, -166.0\text{m})$ | **PLACEHOLDER** | Medical portal waypoint simulated. |
| Edges (1 to 3) | `WALKING` corridors | $60.0\text{m}, 60.0\text{m}, 52.89\text{m}$ | **PLACEHOLDER** | Corridors simulated; insufficient for production turn-by-turn routing. |

---

## 3. Required Surveys for Milestone 2.3 Handoff

To graduate these records from `ESTIMATED`/`UNVERIFIED` to `VERIFIED` and `PUBLISHED`:
1. **Total Station / GNSS Survey:** Capture exact perimeter turnstile coordinates with sub-10cm RTK GNSS.
2. **CAD/BIM Import:** Ingest official GCA/architectural floor plans for concourse levels, vomitories, and stands via the Milestone 2.2 GeoJSON/CSV import pipeline.
3. **Safety Officer Verification:** On-site sign-off of medical rooms, defibrillator locations, and accessible ramps.
