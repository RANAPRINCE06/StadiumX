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
| **Model Version** | `2.0.0-estimated` | Semantic Version |
| **Format** | Binary glTF 2.0 (`.glb` + `EXT_mesh_gpu_instancing`) | `GLTFExporter` binary output |
| **File Size** | `4,427,992` bytes (`~4.22 MB`) | Generated artifact byte count |
| **SHA-256 Digest** | `0f7dc4e4519619bee65c2505b6fbc0125709174f2ed9d9991d8878abd6e7db36` | Node `crypto.createHash('sha256')` & WebCrypto runtime check |
| **Draw Calls / Meshes** | `53` meshes (`51` architectural meshes + `2` GPU `InstancedMesh` seat groups) | Scene graph inspection |
| **Instanced Seat Shells** | `12,816` (`4,752` lower + `8,064` upper) | `EXT_mesh_gpu_instancing` transforms + `_COLOR_0` |
| **Base Geometry Triangles** | `40,308` triangles (`~386.5k` rendered WebGL triangles including instances) | Indexed & non-indexed `BufferGeometry` calculation |
| **Scene Bounds (`THREE_JS_Y_UP`)** | `392.00 m (X) × 43.98 m (Y) × 490.00 m (Z)` | `THREE.Box3.setFromObject` |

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
| **Two-Tier Bowl & Instanced Seating** | `Lower_Tier_Bowl`, `Upper_Tier_Bowl` | Populous brief (two equal tiers, 132,000 total scale), Wikimedia bowl panoramas | **MEDIUM-HIGH** (`~80%`) | Uses parabolic progressive rake curves (`14` lower + `17` upper stepped tiers), `48` recessed vomitory tunnels, concrete stairways, and `12,816` GPU-instanced contoured seats reproducing saffron-orange, royal blue, and yellow block palettes without fabricating actual seat counts or bookable coordinates. |
| **Mid-Tier 76 Corporate Boxes, West Pavilion, Podium & Exoskeleton** | `Hospitality_And_Facade` | Populous brief (`9–12 m` podium, `12 m` N ramp, `42` Y-columns `~30 m` tall, `76` boxes) | **MEDIUM-HIGH** (`~75%`) | Models `76` corporate-box window mullions, multi-tier curved `West_Pavilion_Clubhouse` terraces, continuous `Exterior_Concourse_Facade_Drum`, `42` precast Y-columns + `42` outer inclined V-pipe steel piers, elevated podium rim, walled North ramp, and grounded plaza base. |
| **Individual Seat Numbers, Turnstile Gates & Utilities** | *Not Modeled* | `narendra-modi-stadium-data-register.md` | **UNVERIFIED / OMITTED** | Intentionally omitted so the viewer never displays fabricated turnstile locations, bookable seat IDs, or indoor routing geometry. |

---

## 4. Browser WebGL Visual Validation Summary (`v2.0.0-estimated`)

Verified in headless Chromium (`chromium-1148` with WebGL/SwiftShader + `three@0.187.0` `GLTFLoader` + `EXT_mesh_gpu_instancing` + `ACESFilmicToneMapping` + `PCFSoftShadowMap`) across **7 rendered viewpoints**:
- **Top-down (`nms-v2-01-top.png`):** Full oval roof canopy, North arrival ramp, cast shadow footprint, mowed grass bands, and 9-strip central pitch square rendered cleanly (`103` draw calls, `388,356` rendered triangles).
- **Isometric (`nms-v2-02-isometric.png`):** Crisp hypar PTFE bays, outer steel V-pier cage, corporate fascia, and two-tier seat curvature.
- **Front (`nms-v2-03-front.png`) & Exterior (`nms-v2-05-exterior.png`):** Sealed outer concourse facade drum behind 42 precast Y-columns and V-pipe piers without inter-sector holes.
- **Interior Ground-Facing (`nms-v2-04-interior.png`) & Matchday Evening (`nms-v2-07-evening-matchday.png`):** Distinct curved instanced seating rows, radial stairways, vomitory recesses, North/South sightscreens, corporate box glazing, and restrained evening perimeter floodlight balance without neon washout.
- **Roof Underside (`nms-v2-06-underside.png`):** Translucent backlit PTFE underside displaying radial trusses, circumferential mid-span tension cable ring, inner tension collar, and 42 inner-rim LED luminaire pods.

**Limitation:** WebGL screenshots were captured via an isolated local HTML harness against the built GLB asset matching `DigitalTwinCanvas` lighting/camera parameters; full click-through inside `<VenueExplorer>` at `localhost:3000` still requires an interactive Firebase Google OAuth session (`App.tsx` gates behind `<Login />`).
