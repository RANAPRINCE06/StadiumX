# Narendra Modi Stadium (`NMS-AHM`) — Architectural Inference & Approximate 3D Geometry Specification

**Document Role:** Phase 3 Architectural Inference & Procedural Geometry Baseline  
**Target Coordinate System:** StadiumX Local `SRID_0_LOCAL` mapped cleanly into **Three.js Right-Handed Y-Up (`THREE_JS_Y_UP`)**  
**Origin `(0, 0, 0)`:** Center of the central cricket pitch table (`+X` East, `+Y` Vertical Elevation up, `-Z` North / Pavilion alignment, `+Z` South)  
**Classification:** **`ESTIMATED` / REFERENCE ONLY** (Visual reconstruction — never promoted to `VERIFIED` or `PUBLISHED` operational status without surveyed CAD/BIM/LiDAR).

---

## 1. Separation of Provenance & Knowledge Categories

### 1.1 Verified Architectural & Site Facts (Published Primary Sources)
1. **Venue Scale & Capacity:** `132,000` spectators on a `63-acre` site (`Motera, Ahmedabad`, `72.5975° E, 23.0917° N`).
2. **Playing Field Geometry:** Oval field `~160 m × 140 m` (`~80 m` N–S semi-major axis along `Z`, `~70 m` E–W semi-minor axis along `X`), aligned north–south (`~358.5°` bearing) with standard `22-yard` (`20.12 m`) central pitches flanked by `30-yard` (`27.43 m`) inner fielding oval.
3. **Seating Configuration:** Two primary continuous concrete bowl tiers holding ~65,000+ spectators per tier, separated by a glazed mid-tier hospitality band (`76` corporate boxes) and a multi-level **West Pavilion & 55-room GCA Clubhouse**.
4. **Structural Bay Rhythms:** **42 structural bays** formed by **~30 m precast Y-columns** (`~2.7 m` wide), completely eliminating interior columns that obstruct sightlines.
5. **Roof Canopy Engineering:** Structurally decoupled lightweight translucent **PTFE fiberglass tensile membrane roof**, **~30 m** inward cantilever, **~10.5 m** perimeter planar steel truss depth, **~1,000 m** outer perimeter circumference (`~159 m` mean radius), carried by inclined perimeter diagonal steel piers and housing an **integrated inner-edge LED floodlight ring** (no tall corner masts).
6. **Podium & Arrival:** Continuous elevated pedestrian podium (`~9–12 m` above grade) decoupling fan circulation above from vehicles below, featuring a grand **~12 m North arrival ramp plaza**.

### 1.2 Visually Inferred Geometry (Cross-Photo Architectural Synthesis)
1. **Tier Rake Angles:** Lower bowl follows a flatter viewing slope (`~21°–24°`), whereas the upper bowl rises steeply (`~30°–33°`) to maintain sightlines from the outer rim.
2. **Radial Block Subdivisions & Seat Color Pattern:** Each major bowl tier steps across concentric rows broken by radial aisle channels; blocks display prominent alternating sections of **saffron/orange** (`#ea580c`), **royal blue** (`#1d4ed8`), and **ochre yellow** (`#eab308`) with accent teal/navy end pavilions.
3. **Pavilion Massing:** West side (`-X`) houses a prominent elevated clubhouse/VIP glass pavilion interrupting the upper concourse ribbon with darker architectural glazing and cantilevered press/hospitality decks.
4. **Outer Exoskeleton Rhythm:** 42 rhythmic outer Y/V precast & steel structural piers give the exterior silhouette its distinctive faceted/eye-frame perimeter cage sitting cleanly atop the podium apron.

### 1.3 Estimated Model Dimensions (Procedural Reconstruction Parameters, Meters, `THREE_JS_Y_UP`)

| Structural Element | Major Axis (`Z`, N–S) | Minor Axis (`X`, E–W) | Elevation `Y` Range (m) | Confidence |
|---|---:|---:|---|---|
| **Playing Turf & 30-yd Ellipse** | `±80.0 m` (`160 m`) | `±70.0 m` (`140 m`) | `0.0 m` | High (derived from published 160×140 m field) |
| **Central 11-Pitch Table** | `±11.5 m` (`22-yd` wickets `±10.06 m`) | `±16.5 m` | `0.02 m` | High (standard ICC cricket square scale) |
| **Ground Apron & Lower Perimeter Wall** | `82.5 m → 85.0 m` | `72.5 m → 75.0 m` | `0.0 m → 1.8 m` | Medium (`ESTIMATED`) |
| **Lower Bowl Seating (`Lower_Tier_Bowl`)** | `85.0 m → 115.0 m` | `75.0 m → 103.5 m` | `1.8 m → 15.0 m` | Medium (`ESTIMATED` 14 stepped seat bands across 12 blocks) |
| **Mid-Tier Club & LED Ribbon Ring** | `115.0 m → 123.0 m` | `103.5 m → 111.0 m` | `15.0 m → 18.8 m` | Medium (`ESTIMATED`) |
| **Upper Bowl Seating (`Upper_Tier_Bowl`)** | `122.0 m → 152.0 m` | `110.0 m → 138.0 m` | `19.0 m → 33.5 m` | Medium (`ESTIMATED` 16 stepped seat bands across 12 blocks) |
| **Elevated Pedestrian Podium & North Ramp** | Outer `162.0 m` (+40m N ramp apron) | Outer `148.0 m` | `0.0 m → 10.5 m` | Medium (`ESTIMATED` from 9–12 m Populous brief) |
| **42 Outer Y-Columns & Perimeter Piers** | Ring `154.0 m` | Ring `140.0 m` | `1.0 m → 35.5 m` | Medium–High (42 radial stations matching bay count) |
| **West Pavilion & GCA Clubhouse Glazed Mass** | `±38.0 m` span along West `-X` | `-106 m → -142 m` | `15.0 m → 34.5 m` | Medium (`ESTIMATED` architectural massing) |
| **PTFE Roof Canopy (`Roof_Canopy`)** | Inner `118.0 m → Outer 159.5 m` | Inner `105.0 m → Outer 145.5 m` | `35.0 m → 41.0 m` | High for cantilever/circumference (`~30 m` cantilever, `~960–1,000 m` outer ellipse) |
| **Integrated Roof-Lip LED Lighting Ring** | Inner `117.5 m` | Inner `104.5 m` | `34.6 m` | High (visible roof-edge LED luminaire ring) |

> **Perimeter Check against Published Roof Circumference:**  
> Ellipse with semi-axes $a = 159.5\text{ m}$ and $b = 145.5\text{ m}$ has Ramanujan perimeter:  
> $P \approx \pi \left[3(159.5 + 145.5) - \sqrt{(3\times159.5 + 145.5)(159.5 + 3\times145.5)}\right] \approx \mathbf{958.6\text{ m}}$ — matching the published `~1,000 m` outer roof circumference within ~4%!

### 1.4 Explicitly Unknown / Unavailable Information (NEVER Fabricated)
- Individual seat coordinates, exact seat row counts per bay, and seat numbering ranges (`A-1`, `R12-S40`, etc.).
- Exact stand boundary CAD polygons and official BCCI/GCA stand ticket block IDs.
- Exact perimeter turnstile lane coordinates, gate entrance elevations, and concourse restroom/first-aid interior partitions (`narendra-modi-stadium-data-register.md` classifies all seeded gates/facilities/nodes as `ESTIMATED`/`PLACEHOLDER`).
- Exact structural gusset welds, membrane pre-tension contours, and mechanical/HVAC plant geometry.

---

## 2. GLB Scene Graph & Node Naming Contract

To integrate cleanly with StadiumX's existing `DigitalTwinCanvas` / `DigitalTwinModel` layer toggles and approximate section highlighting, the generated binary GLB (`public/models/nms-ahm-estimated-v1.glb`, version `2.0.0-estimated`) strictly uses descriptive structural node groups inside Three.js `THREE_JS_Y_UP` meters:

```
NMS_AHM_ESTIMATED_ROOT
├── Ground_And_Pitch
│   ├── Turf_Outfield_Oval (8-ring vertex-shaded mowed grass bands)
│   ├── Boundary_Skirt_Apron
│   ├── Boundary_Cushion_Ring
│   ├── Inner_30Yard_Circle
│   ├── Central_Pitch_Square (9-strip clay table)
│   ├── Active_Wicket_Strip
│   ├── Pitch_Crease_Markings
│   └── North_South_Sightscreens
├── Lower_Tier_Bowl
│   ├── BLOCK_LOWER_N (Jio End / Historical GMDC corridor — Estimated)
│   ├── BLOCK_LOWER_NNE .. BLOCK_LOWER_SSE
│   ├── BLOCK_LOWER_S (Adani Pavilion End — Estimated)
│   ├── BLOCK_LOWER_SSW .. BLOCK_LOWER_NNW
│   ├── Lower_Bowl_Concrete_Aisles
│   ├── Lower_Bowl_Vomitories
│   └── Lower_Seat_Instances (4,752 GPU-instanced seat shells)
├── Hospitality_And_Facade
│   ├── MidTier_Club_Fascia
│   ├── Corporate_Box_Mullions_76
│   ├── MidTier_LED_Ribbon
│   ├── West_Pavilion_Clubhouse (multi-tier curved glazed hospitality decks)
│   ├── Elevated_Podium_Deck
│   ├── Exterior_Concourse_Facade_Drum
│   ├── Exterior_Site_Plaza_Base
│   ├── North_Approach_Ramp
│   ├── Exterior_YColumns_42Bays
│   └── Exterior_Roof_PipePiers_42Bays
├── Upper_Tier_Bowl
│   ├── BLOCK_UPPER_N .. BLOCK_UPPER_NNW (12 steeper parabolic sectors)
│   ├── Upper_Bowl_Concrete_Aisles
│   ├── Upper_Bowl_Vomitories
│   └── Upper_Seat_Instances (8,064 GPU-instanced seat shells)
└── Roof_Canopy
    ├── PTFE_Tensile_Membrane_Canopy (168-seg scalloped hypar membrane)
    ├── Roof_Outer_Truss_Ring (bi-chord planar perimeter ring + 84 diagonal struts)
    ├── Roof_Inner_Tension_Ring
    ├── Roof_Radial_Ribs_42 (42 ridge arms + underside cables + mid cable loop)
    └── Roof_Inner_LED_Lighting_Ring (continuous bar + 42 luminaire pods)
```
