# Narendra Modi Stadium (`NMS-AHM`) — 3D Geometry Provenance & Confidence Report

**Asset File:** `public/models/nms-ahm-estimated-v1.glb`  
**Reference Manifest:** `public/models/nms-ahm-estimated-v1.manifest.json`  
**Authoritative Classification:** **`ESTIMATED` (Reference Only — Not a Verified Operational Digital Twin)**  
**Target Coordinate Frame:** `THREE_JS_Y_UP` derived from StadiumX `SRID_0_LOCAL` (`+X` East, `+Y` Elevation, `-Z` North, origin at pitch center `(0, 0, 0)`)

---

## 1. Binary Asset Summary & Checksum Verification

| Property | Recorded Value | Verification Mechanism |
|---|---|---|
| **Model Name** | Narendra Modi Stadium — Approximate Visual Reference | Static Reference Manifest |
| **Model Version** | `1.0.0-estimated` | Semantic Version |
| **Format** | Binary glTF 2.0 (`.glb`) | `GLTFExporter` binary output |
| **File Size** | `615,508` bytes (`~0.59 MB`) | Generated artifact byte count |
| **SHA-256 Digest** | `4130a629c9ebb3e3dfc8216b28f0f9640aaabc9d618c847b5537ce10bb4c9dd0` | Node `crypto.createHash('sha256')` & WebCrypto runtime check |
| **Draw Calls / Meshes** | `39` meshes (reusable grouped wedges + merged 42-bay Y-columns & roof ribs) | Scene graph inspection |
| **Triangle Budget** | `20,159` triangles | Indexed `BufferGeometry` calculation |
| **Scene Bounds (`THREE_JS_Y_UP`)** | `296.00 m (X) × 41.44 m (Y) × 373.65 m (Z)` | `THREE.Box3.setFromObject` |

---

## 2. Provenance Governance Compliance

1. **Strict Separation of Technical Integrity and Real-World Verification:**
   - Although `nms-ahm-estimated-v1.glb` passes binary glTF parsing and SHA-256 verification, technical file integrity **does not** certify real-world survey accuracy.
   - Public discovery (`GET /api/v1/stadiums/{id}/3d-models/published`) continues to return empty for `NMS-AHM` unless an authorized `COMMAND_ADMIN` explicitly verifies and publishes a genuinely surveyed asset through `/model-governance`.
   - `validateDigitalTwinAsset()` keeps `canRenderPublicVerified = false` for `ESTIMATED` assets.
2. **Honest Public Behavior & Reference Mode Isolation:**
   - The default public Digital Twin state for `NMS-AHM` remains **`3D Digital Twin Not Yet Published`** (`DigitalTwinEmptyState`).
   - Viewing this reconstructed model inside `DigitalTwinViewer` requires explicit user selection of **`Launch Reference 3D Model (ESTIMATED)`**, which renders a persistent warning banner clarifying that the geometry is visually inferred (`ESTIMATED`) rather than surveyed CAD/BIM/LiDAR.

---

## 3. Feature-by-Feature Geometry Confidence Matrix

| Scene Component | Node / Group Name | Primary Sources | Confidence | Notes & Limitations |
|---|---|---|---|---|
| **Outfield Oval & Central Pitch Table** | `Ground_And_Pitch` | Wikimedia Commons aerial (`Brihaspati`), Walter P Moore (`160 m × 140 m` field), `narendra-modi-stadium-data-register.md` | **HIGH** (`~90%`) | Official N-S pitch alignment and oval dimensions grounded in published facts; turf strip markings are stylized. |
| **PTFE Roof Canopy & LED Halo** | `Roof_Canopy` | Walter P Moore (`~30 m` cantilever, `~1,000 m` circumference, `~10.5 m` depth), Wikimedia gallery/night photos | **HIGH** (`~85%`) | Scalloped catenary bays (`42` radial ribs) and roof-edge LED luminaire ring match structural references (~959 m modeled ellipse circumference). |
| **Two-Tier Bowl & Tricolor Blocks** | `Lower_Tier_Bowl`, `Upper_Tier_Bowl` | Populous brief (two equal tiers, 132,000 total scale), Wikimedia bowl panoramas | **MEDIUM-HIGH** (`~75%`) | Accurately distinguishes flatter lower tier vs steeper upper tier and saffron/orange, blue, yellow color sectors; stepped wedges approximate 132,000-seat bowl rather than modeling individual chairs. |
| **Mid-Tier Club Fascia, West Pavilion, Podium & Y-Columns** | `Hospitality_And_Facade` | Populous brief (`9–12 m` podium, `12 m` N ramp, `42` Y-columns `~30 m` tall, `76` boxes) | **MEDIUM** (`~70%`) | Captures 42-bay precast Y-column exoskeleton silhouette, West clubhouse glazing block, and northern ramp; architectural facade apertures are simplified massing. |
| **Individual Seats, Gates, Vomitories & Utilities** | *Not Modeled* | `narendra-modi-stadium-data-register.md` | **UNVERIFIED / OMITTED** | Intentionally omitted so the viewer never displays fabricated turnstile locations, seat numbers, or indoor routing geometry. |
