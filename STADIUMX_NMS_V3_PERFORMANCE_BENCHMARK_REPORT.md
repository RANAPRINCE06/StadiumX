# StadiumX — NMS Architectural Digital Twin v3 Performance Benchmark Report

**Model Version:** `3.0.0-reference-based-estimated`  
**Rendering Architecture:** React Three Fiber + Three.js (`frameloop="demand"`, `dpr={[1, 1.75]}`)  
**Measurement Method:** Analytical geometry/triangle audit from exact source definitions + existing v2 instancing/LOD subsystem characteristics. Live hardware GPU frame-time/FPS numbers are **NOT** claimed (see Section 4).

---

## 1. v3 Structural Envelope Geometry Budget (Analytical Exact Counts)

Excluding the read-only reused v2 `SeatingBowl` (`47,904` instanced chairs):

| Subsystem | Primitive / Builder | Segment Config | Estimated Triangles |
|---|---|---|---|
| **PTFE 30 m Tensile Membrane** | `buildV3PtfeTensileMembraneGeometry()` | `168` angular × `10` radial (`1,859` verts) | **3,360** |
| **5 Steel/Cable/Gutter Rings** | `TubeGeometry` (`upper`, `lower`, `gutter`, `tension`, `ledRail`) | `5 × 128 × 8 × 2` | **10,240** |
| **42 Precast Y-Columns + Seismic Bearings** | Per bay: 1 pier + 2 V-arms + 2 10-sided bearing cylinders | `42 × (12 + 24 + 80)` | **4,872** |
| **42 Roof-Edge LED Banks** | `BoxGeometry` | `42 × 12` | **504** |
| **76 Segmented Corporate Boxes** | Per box: 1 glazing box + 1 mullion box | `76 × (12 + 12)` | **1,824** |
| **42 Raker Fins + 42 Facade Louver Ribs** | `BoxGeometry` | `84 × 12` | **1,008** |
| **4 Main Entry Portals** | 3 boxes + 1 signage plane each | `4 × 38` | **152** |
| **Playing Field Oval, Rope, Apron, 11 Pitches & Stumps** | `CircleGeometry`, `TubeGeometry`, `ShapeGeometry`, planes, 6 stumps | Mixed low-poly | **~2,800** |
| **12 m Open-Center Podium, Concourse & Site** | `ExtrudeGeometry` (96 curve segs) + North ramp + 3 practice ovals | Low-poly extruded slabs | **~2,400** |
| **Total v3 Structural Envelope** | **Low-poly engineering shell** | **Lazy chunked** | **~27,160 tris** |

---

## 2. Reused v2 Seating & Spatial Subsystem

Rather than duplicating high-polygon seating arrays, v3 reuses v2's optimized `SeatingBowl` read-only:

- **Total procedural chairs:** `47,904` GPU-instanced molded plastic spectator chairs (`ESTIMATED`).
- **Spatial partitioning:** 4 compass quadrants (`E`, `S`, `W`, `N`) with independent per-quadrant distance LOD.
- **3-Tier LOD thresholds (with 6 m hysteresis):**
  - `LOD 1` (`<= 135 m`): Close-up engineering detail.
  - `LOD 2` (`135 m .. 265 m`): Balanced mid-range bowl.
  - `LOD 3` (`> 265 m`): Aerial silhouette view with micro-fasteners culled.
- **Raycasting:** Quadrant-accelerated picking disabled during orbit dragging (`isOrbitDragging` guard).

---

## 3. Runtime Optimizations & Memory Safety

| Optimization | Implementation | Impact |
|---|---|---|
| **Demand-driven rendering** | `<Canvas frameloop="demand" />` + `DemandInvalidator` | **0 idle GPU renders** when camera & controls are static |
| **Capped pixel ratio** | `dpr={[1, 1.75]}` | Prevents 4K/HiDPI fill-rate spikes on laptops |
| **Bounded shadow map** | `shadow-mapSize={[1024, 1024]}` on single key directional light | Low VRAM and fast shadow pass |
| **Single-frame IBL** | `<Environment resolution={128} frames={1}>` | Eliminates per-frame environment map re-baking |
| **Lazy code splitting** | `lazy(() => import('./NmsV3Scene'))` & `LazyNmsV3DigitalTwinViewer` | Zero initial bundle cost until user opens v3 (`NmsV3Scene`: **23.00 kB** / 7.88 kB gzip; `NmsV3DigitalTwinViewer`: **29.54 kB** / 9.68 kB gzip) |
| **Explicit GPU disposal** | `useEffect(() => () => geo.dispose(), [geometries])` in all 3 v3 geometry components + `textures.dispose()` in `NmsV3Scene` | Prevents VRAM leaks when switching between v1 / v2 / v3 |

---

## 4. Hardware GPU Benchmark Status (Honest Disclosure)

- **Automated / headless Chrome environments** fall back to **SwiftShader software CPU WebGL rasterization**, which does NOT reflect real discrete or integrated GPU FPS.
- **Authenticated in-app profiling** inside `VenueExplorer` requires an interactive user Firebase session (not bypassed).
- Consequently, **no fabricated GPU FPS, frame-time (ms), or draw-call capture figures are reported here**. Once signed in on target hardware, profile with Chrome DevTools Performance + `renderer.info` across all 8 presets (especially `exterior_reference`, `interior_bowl_comparison`, and `seismic_gap_closeup`).
