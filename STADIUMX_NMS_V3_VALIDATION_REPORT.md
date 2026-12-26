# StadiumX — NMS Architectural Digital Twin v3 Validation Report

**Venue:** Narendra Modi Stadium (`NMS-AHM`)  
**Model Version:** `3.0.0-reference-based-estimated`  
**Audit Scope:** Geometric invariants, primary-source reconciliation, v1 vs v2 vs v3 comparison, and honest provenance / availability disclosures.

---

## 1. Provenance Summary Counts

Tracked in [nmsV3MeasurementManifest.ts](file:///c:/Users/Prince/Desktop/StadiumX/src/features/nms-architect-twin-v3/manifests/nmsV3MeasurementManifest.ts):

- **Total tracked components:** 13
- **`VERIFIED`:** 6 (playing field oval, 11-strip square, 30 m roof cantilever, 76 corporate boxes, roof-ring LED halo, 63-acre site / 3 practice ovals)
- **`REFERENCE_DERIVED`:** 5 (match boundary rope, 42 structural bays & Y-columns, Zone III seismic isolation & ring system, 12 m podium & North ramp, sculpted eye-shaped facade)
- **`ESTIMATED`:** 1 (47,904 instanced procedural spectator chairs reused from v2)
- **`UNAVAILABLE`:** 1 (internal CAD layouts for 4 dressing rooms, 2 gymnasiums, 6 indoor practice pitches)
- **Corrected specifically in v3:** 9 major components

---

## 2. Explicit v1 vs v2 vs v3 Comparison Matrix

| Component | v1 Legacy GLB (`nms-ahm-estimated-v1.glb`) | v2 Architectural (`nms-architect-twin`) | v3 Reference-Based (`nms-architect-twin-v3`) | Confidence |
|---|---|---|---|---|
| **Playing Field Oval** | Approx. circular `~150 m` | `148 m × 164 m` (`r = 74 × 82 m`) | **`137.16 m × 164.59 m`** (`r = 68.58 × 82.30 m`, exact `150 × 180 yd`) | `VERIFIED` |
| **Match Boundary Rope** | Not distinguished from field edge | Single perimeter ring | **Distinct rope `~75.5 m` straight / `~70.0 m` square** | `REFERENCE_DERIVED` |
| **Central Pitch Square** | Single pitch strip | 11-strip stylized square | **11 alternating red/black strips, exact `20.12 m` (22 yd) stumps** | `VERIFIED` |
| **Major Precast Bays & Y-Columns** | Unsegmented ring | `48` bays (arbitrary) | **`42` precast bays & Y-columns (`~260 t` ref.)** | `REFERENCE_DERIVED` |
| **PTFE Roof Cantilever Span** | Solid flat canopy ring | `~56 m` (`165 → 109 m`, nearly 2× too deep) | **Exact `30.0 m` cantilever (`162 → 132 m`) radial ridge/valley** | `VERIFIED` |
| **Roof Seismic Isolation** | Attached solid canopy | Minimal clearance | **Dual-chord compression ring + gutter, inner tension ring, `2.2 m` Zone III gap** | `REFERENCE_DERIVED` |
| **Elevated Podium & Ramp** | Ground slab | `8.5 m` podium | **`12.0 m` open-center podium (`r >= 150 m`) + sweeping North ramp** | `REFERENCE_DERIVED` |
| **Corporate Boxes** | Continuous ribbon | Stylized glazing band | **`76` individually segmented hospitality box bays** | `VERIFIED` |
| **Floodlights** | Generic emissive ring | Perimeter LED ring (no masts) | **`42` roof-edge LED luminaire banks (zero high-mast poles)** | `VERIFIED` |
| **Exterior Facade** | Simple extruded wall | Circular louver ring | **Sculpted eye-shaped cladding fins + `4` entry portals** | `REFERENCE_DERIVED` |
| **Site & Practice Grounds** | Absent | Stylized campus apron | **`63-acre` schematic footprint + `3` outdoor practice ovals** | `VERIFIED` (count) / `ESTIMATED` (placement) |
| **Procedural Spectator Chairs** | `12,816` instanced seats | `47,904` instanced seats (`EST.`) | **`47,904` instanced seats reused read-only (`EST.`)** | `ESTIMATED` |
| **Internal Rooms / Academy** | Unavailable | Unavailable | **Unavailable (not fabricated)** | `UNAVAILABLE` |

---

## 3. Capacity Discrepancy Reconciliation

| Metric | Value | Source / Authority | Operational Rule |
|---|---|---|---|
| **Current Listed Capacity** | `132,000` | GCA / BCCI / PIB PRID `1700231` | Displayed as official venue reference |
| **Historical Design Capacity** | `110,000` | Early Populous / pre-inauguration briefs | Explicitly noted as superseded historical reference |
| **3D Procedural Chair Meshes** | `47,904` | Reused v2 GPU `InstancedMesh` catalog | Strictly `ESTIMATED` — **MUST NOT** be treated or sold as official bookable inventory |

---

## 4. Automated Geometry & Unit Validation Results

Executed via `npx vitest run` (`46/46` files, `282/282` tests passed):

- `enforces primary-source geometric invariants` — **PASS** (`42` bays, `76` boxes, `4` portals, `11` strips, `12.0 m` podium, `20.12 m` stumps, `68.58 × 82.30 m` oval, `30.0 m` cantilever).
- `documents capacity discrepancy transparently without conflating procedural chairs` — **PASS**.
- `retains all 7 primary architectural & engineering sources and all 4 confidence classes` — **PASS**.
- `includes all 5 required reference comparison camera presets plus structural views` — **PASS** (`8` total presets).
- `enforces an open-center 12 m podium with zero slab vertices over the bowl or pitch` — **PASS** (`minNormalizedRadius >= 149.5 m`, strictly clearing the `84 m` lower bowl and `68.58 × 82.30 m` playing field).
- `builds a valid 30 m cantilevered sinusoidal PTFE tensile roof membrane` — **PASS** (finite normals/vertices, `minR >= 131.8 m`, `maxR <= 162.2 m`, radial span `≈ 30.0 m`, vertical ridge/valley relief `> 2.5 m`).
- `renders provenance badges, capacity discrepancy notice, and v1/v2 switcher actions` — **PASS** (SSR `renderToStaticMarkup`, deterministic `en-US` formatting, honest WebGL-unavailable fallback).

---

## 5. Explicitly Unavailable Data & Visual Verification Caveat

### Unavailable Official Data (Not Fabricated)
- Official surveyed CAD/BIM coordinates and structural steel/concrete member section dimensions.
- Official seat-by-seat numbering, exact row counts per block, and verified stand boundary polygons.
- Internal room layouts for the 4 dressing rooms, 2 gymnasiums, and 6 indoor practice pitches.
- Surveyed gate turnstile polygons and real-time operational statuses.

### Live Browser / Screenshot Status (Honest Disclosure)
- Live authenticated in-app WebGL comparison screenshots inside `VenueExplorer` require an interactive user Firebase sign-in session (authentication was **NOT** bypassed).
- All 5 required reference comparison camera presets (`aerial_comparison`, `exterior_reference`, `interior_bowl_comparison`, `roof_profile_comparison`, `seat_level_comparison`) plus 3 engineering detail presets (`north_ramp_12m`, `pitch_22yd_square`, `seismic_gap_closeup`) are implemented and ready for interactive visual comparison immediately upon sign-in.
- Earlier v2 reference screenshots from this conversation (`nms-v2-01-top.png` through `nms-v2-07-evening-matchday.png`) remain preserved in the artifact directory; no v3 screenshots were fabricated.
