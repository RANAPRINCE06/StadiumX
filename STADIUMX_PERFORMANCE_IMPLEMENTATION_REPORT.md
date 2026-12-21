# StadiumX — Performance Implementation Report
## Narendra Modi Stadium v2 Architectural Digital Twin (`src/features/nms-architect-twin/`)

---

## A. Executive Summary

### What Caused the Lag
Profiling and code inspection of the Narendra Modi Stadium Architectural 3D Digital Twin (v2) uncovered six compounding CPU and GPU bottlenecks:
1. **Duplicate Full-Scene GPU Render Pass (`transmission={0.28}` on PTFE Roof)**: Having `transmission > 0` on `ptfeGeometry` forced Three.js `WebGLRenderer` to render all opaque geometry a second time into an offscreen `transmissionRenderTarget` plus generate full mipmaps on every frame.
2. **Massive Shadow-Map Triangle Overload (`18.2M` Sub-Texel Chair & Bracket Triangles)**: Enabling `castShadow` on all `47,904` molded chairs (`284` tris each) and `47,904` steel riser brackets (`96` tris each) forced the directional shadow map pass to rasterize **18,203,520 additional triangles** per frame—exceeding **54.6M total triangles per frame** when combined with main + transmission passes.
3. **Unpartitioned Whole-Stadium Seating Batches & Over-Tessellated Bevels**: Rendering all `47,904` seats in two full-ring `InstancedMesh`es prevented frustum culling of seats behind the camera and forced `LOD 1` bevel geometry and steel brackets across the entire `340m` oval even when inspecting one stand close up.
4. **`47,904`-Instance Brute-Force Pointer Raycasting**: Attaching `onPointerMove` directly to beveled `InstancedMesh` batches caused Three.js/R3F to sequentially scan up to `47,904` instances (`4.72–5.05 ms` CPU per mousemove tick), including during camera orbit drags.
5. **Continuous Idle Re-Rendering (`frameloop="always"`, `dpr={[1, 2]}`)**: The GPU continuously rendered multi-million-triangle frames at up to `4x` HiDPI pixel fill rate even when idle, competing with UI clicks, scroll, and React updates.
6. **Cascading React Re-Renders**: Unselectored `useAppStore()` calls in `src/App.tsx` and `src/components/Layout.tsx`, plus un-memoized preset/inspector panels in `NmsArchitectTwinViewer.tsx` re-reconciled UI trees on hover state and unrelated store changes.

### What Was Optimized
- Replaced `transmission={0.28}` on the PTFE canopy with single-pass translucent satin shading (`opacity: 0.94`, `sheen: 0.35`, `clearcoat: 0.22`).
- Removed `castShadow` from all `47,904` chairs, brackets, and sub-texel props while keeping architectural shadows on bowls, Y-columns, roof canopy, mullions, and concourse structure (`1536x1536` tight shadow frustum).
- Reduced per-chair prototype topology (`LOD 1`: `284 -> 116` tris, `LOD 2`: `84 -> 48` tris, brackets: `96 -> 60` tris) and partitioned seating into 4 frustum-culled compass quadrants (`E`, `S`, `W`, `N`) with independent distance-based quadrant LODs.
- Built a 2-level bay AABB spatial index + `LOD 3` box proxy raycaster (`buildSeatSpatialIndex`, `raycastQuadrantSeatsAccelerated`), cutting CPU pointer raycast latency from `4.72–5.05 ms` to `0.211 ms` (`~22.4x` faster), combined with `< 3px` delta filtering, `requestAnimationFrame` hover coalescing, and drag-time disabling.
- Switched `<Canvas>` to `frameloop="demand"` with targeted scene invalidation, capped `dpr={[1, 1.5]}`, eliminated per-frame `useFrame` allocations, and split static matrix setup from sector tinting.
- Switched `App.tsx` and `Layout.tsx` to granular Zustand selectors and memoized scene children and bottom viewer panels independently of hover tooltips.

### Overall Result
- **Close-up seat + bracket rendered triangle load**: Reduced from **36,407,040** (`shadow + main`) / **~54.6M** (`shadow + transmission + main`) down to **3,570,480** total scene triangles (**-90.2%** / **-93.5%**), with rear quadrants additionally frustum-culled.
- **CPU pointer raycast latency across 47,904 seats**: Reduced from **4.72 ms** (`LOD 1`) / **5.05 ms** (`LOD 2`) to **0.211 ms** (**~22.4x speedup**).
- **Idle rendering overhead**: Eliminated continuous 60 Hz idle GPU/CPU rendering via `frameloop="demand"`.
- **All 251 Vitest tests, TypeScript check, and Vite production build pass** with full preservation of seat selection, `View From This Seat`, LOD, lighting modes, camera presets, interior concourse/vomitories, and `v1` backup integrity.

---

## B. Before vs After

Measurements below come directly from Three.js geometry/raycast profiling scripts (`npx tsx` in scratch) and build/test tooling run against the codebase before and after edits. Live Chromium DevTools GPU/FPS profiling was not executed in this session and is marked `Not Measured`.

| Metric / Scenario | Before | After | Change / Notes |
|---|---|---|---|
| Average FPS (All Scenarios) | `Not Measured` | `Not Measured` | No live Chromium WebGL run in session |
| Frame-Time in ms (Browser) | `Not Measured` | `Not Measured` | No live Chromium WebGL run in session |
| Renderer Memory / Textures (Browser GPU) | `Not Measured` | `Not Measured` | No live Chromium `WebGLRenderer.info` probe |
| Total Spectator Chair Instances (`Lower + Upper`) | `47,904` (`16,800 + 31,104`) | `47,904` (`16,800 + 31,104`) | Full chair density preserved |
| `LOD 1` Chair Topology | `852` verts / `284` tris | `348` verts / `116` tris | **-59.2%** triangles per detailed chair |
| `LOD 2` Chair Topology | `252` verts / `84` tris | `144` verts / `48` tris | **-42.9%** triangles per mid-range chair |
| `LOD 3` Chair Topology | `72` verts / `24` tris | `72` verts / `24` tris | Identical aerial silhouette |
| `LOD 1` Steel Riser Bracket Topology | `184` verts / `96` tris | `120` verts / `60` tris | **-37.5%** tris/bracket; local quadrant only (**-84.1%** total bracket tris) |
| Shadow-Pass Seat + Bracket Triangles | `18,203,520` tris/frame | `0` tris/frame | **-100%** (sub-texel chair `castShadow` removed) |
| PTFE Transmission Opaque Scene Re-Render Pass | `1` full extra scene pass/frame | `0` passes/frame | Eliminated `transmission={0.28}` double-render |
| Close-Up Seat + Bracket Tris (`E=LOD 1`, `N/S=LOD 2`, `W=LOD 3`) | `36,407,040` (`shadow+main`) / `~54.6M` (`with transmission`) | `3,570,480` (single pass) | **-90.2%** vs 2-pass / **-93.5%** vs 3-pass |
| Aerial (`LOD 3`) Seat Triangles | `2,299,392+` (`shadow+main` + trans) | `1,149,696` (single pass) | Single-pass `LOD 3`, zero shadow/trans bloat |
| Pointer Raycast Latency (`47,904` seats, active hit) | `4.72 ms` (`LOD 1`) / `5.05 ms` (`LOD 2`) | `0.211 ms` (8 quadrant meshes, hit) | **~22.4x faster** via Bay AABB + `LOD 3` proxy |
| One-Time Catalog + Spatial Index Init | `55.29 ms` (flat catalog) | `101.24 ms` (catalog+partition) + `68.47 ms` (bounds+spatial index) | Paid once on mount, `0 ms` per frame |
| Idle Scene Render Frequency | `60 Hz` continuous (`frameloop="always"`) | `0 Hz` idle (`frameloop="demand"`) | Redraws strictly on camera/UI demand |
| Max HiDPI Pixel Scale (`dpr`) | `[1, 2]` (up to `4x` pixels) | `[1, 1.5]` (up to `2.25x` pixels) | **-43.75%** max fragment fill load on 2x screens |
| Production Build (`npm run build`) | `20.41s` | `11.84s` | Clean build in `11.84s` (`exit 0`) |

---

## C. Bottleneck Analysis

1. **CPU Bottlenecks**:
   - Unaccelerated Three.js `InstancedMesh.raycast()` iterated sequentially across `47,904` matrices and tested beveled triangles on mousemove (`4.72–5.05 ms` per raw event).
   - `SeatingBowl.tsx` previously rebuilt all `47,904` `Object3D` transforms every time `selectedSector` or `lodTier` changed.
   - `LodMonitor` executed `camera.position.length()` on every frame regardless of whether the camera moved.
2. **GPU Bottlenecks**:
   - `transmission={0.28}` on `ptfeGeometry` triggered a hidden second full-scene opaque pass plus mipmap blur every frame.
   - `castShadow` on `47,904` sub-texel seats and `47,904` brackets dumped `18.2M` redundant triangles into the `2048x2048` directional shadow map every frame.
   - Single whole-bowl `InstancedMesh` prevented frustum culling of seats behind the camera and forced uniform `LOD 1` across the entire stadium.
   - `dpr={[1, 2]}` quadrupled pixel fill load on HiDPI monitors.
3. **React Rendering Issues**:
   - `App.tsx` and `Layout.tsx` subscribed to `useAppStore()` without selectors, re-rendering the app shell on unrelated store state updates.
   - Hovering over seats triggered `setHoveredSeat` inside `NmsArchitectTwinViewer`, reconciling all 15 camera preset cards, 8 stand buttons, 7 layer toggles, and 9 inspector panels repeatedly.
4. **Raycasting Issues**:
   - R3F ran full raycasts even while `OrbitControls` was actively dragging/panning (`e.buttons !== 0`) or while zoomed out at aerial overview (`LOD 3` + `explore`).
5. **LOD Issues**:
   - Global-only LOD forced far stands (`220–300m` away) to pay `LOD 1` triangle + bracket costs whenever the camera zoomed closely into one stand (`Seating Detail`).
6. **Memory & Texture Issues**:
   - `RoofAndFacade` physical transmission allocated an extra offscreen render target (`transmissionRenderTarget`). Procedural textures remain bounded (`19` cached canvas textures disposed on unmount via `textures.dispose()`).

---

## D. Files Changed

| File | Optimization Role |
|---|---|
| `src/features/nms-architect-twin/utils/seatSelectionUtils.ts` | Added quadrant partitioning (`partitionSeatCatalogByQuadrant`), `NMS_QUADRANT_CENTER_POINTS`, 2-level bay AABB index (`buildSeatSpatialIndex`), and zero-allocation accelerated raycaster (`raycastQuadrantSeatsAccelerated`). |
| `src/features/nms-architect-twin/components/SeatingBowl.tsx` | Streamlined `LOD 1`/`LOD 2` chair & bracket topology, split seating into 4 frustum-culled memoized `QuadrantSeatBatch` groups with local per-quadrant LODs, split matrix setup from sector coloring, removed chair/bracket/micro-prop `castShadow`, wired bay-AABB + `LOD 3`-proxy raycasting, and added rAF + `>= 3px` delta hover throttling + orbit-drag disable. |
| `src/features/nms-architect-twin/components/NmsArchitectScene.tsx` | Enabled `frameloop="demand"`, `DemandSceneInvalidator`, `dpr={[1, 1.5]}`, `1536x1536` tuned directional shadow bounds, camera-movement thresholded `LodMonitor` with per-quadrant LOD tracking, zero-allocation spectator look clamping, `isOrbitDragging` tracking, and `React.memo`. |
| `src/features/nms-architect-twin/components/RoofAndFacade.tsx` | Removed `transmission={0.28}` double-render pass on PTFE membrane; removed tiny clevis/collar `castShadow`; wrapped in `React.memo`. |
| `src/features/nms-architect-twin/components/InteriorConcourse.tsx` | Removed `castShadow` on small concourse props (counters, doors, benches, turnstiles); wrapped in `React.memo`. |
| `src/features/nms-architect-twin/components/CricketGround.tsx` | Removed `castShadow` on tiny wicket stumps and flat boundary cushions; wrapped in `React.memo`. |
| `src/features/nms-architect-twin/components/PodiumAndCampus.tsx` | Removed `castShadow` on distant parked cars and perimeter boundary posts; wrapped in `React.memo`. |
| `src/features/nms-architect-twin/components/NmsArchitectTwinViewer.tsx` | Isolated `cameraAndInspectorPanels` in `useMemo` away from hover/LOD updates and wrapped viewer in `React.memo`. |
| `src/App.tsx` | Converted unselectored `useAppStore()` to granular state selectors. |
| `src/components/Layout.tsx` | Converted unselectored `useAppStore()` to granular state selectors. |
| `src/features/nms-architect-twin/__tests__/nmsArchitectTwin.test.tsx` | Added regression tests verifying quadrant partitioning preservation and `raycastQuadrantSeatsAccelerated` accuracy across East quadrant seats. |

---

## E. Optimization Details

1. **Elimination of `transmissionRenderTarget` Pass (`RoofAndFacade.tsx`)**: Removing `transmission={0.28}` stops Three.js from running `_renderTransmissiveObjects` across the entire stadium every frame while preserving luminous membrane translucency via `transparent`, `opacity: 0.94`, `sheen: 0.35`, and `emissive`.
2. **Selective Shadow Pruning (`SeatingBowl.tsx`, `NmsArchitectScene.tsx`, `RoofAndFacade.tsx`, `InteriorConcourse.tsx`, `CricketGround.tsx`, `PodiumAndCampus.tsx`)**: Removing `castShadow` from sub-texel chairs, brackets, stumps, turnstiles, and distant cars eliminated `18.2M` invisible shadow-map triangles per frame while keeping `receiveShadow` so roof trusses and structural bowl edges cast authentic shadows across tiers.
3. **Quadrant Partitioning & Per-Quadrant LOD (`seatSelectionUtils.ts`, `SeatingBowl.tsx`, `NmsArchitectScene.tsx`)**: Partitioning `47,904` chairs into `E`, `S`, `W`, `N` `InstancedMesh` batches with `computeBoundingBox()` / `computeBoundingSphere()` allows GPU frustum culling of off-camera stands and confines `LOD 1` (`116` tris + `60`-tri steel brackets) strictly to the nearby stand being inspected, leaving orthogonal/far stands in `LOD 2` (`48` tris) or `LOD 3` (`24` tris).
4. **Bay AABB + `LOD 3`-Proxy Raycasting & rAF Coalescing (`seatSelectionUtils.ts`, `SeatingBowl.tsx`)**: Filtering rays through quadrant box -> ~12 bay AABBs -> seat AABB -> `LOD 3` box proxy cuts pointer raycasting from `4.72–5.05 ms` to `0.211 ms`. Disabling hover handlers during active `OrbitControls` drags (`isOrbitDragging`), in `spectator_view`, and at `LOD 3` in `explore` mode stops unnecessary raycasts while keeping click picking active.
5. **Demand Rendering & Allocation-Free `useFrame` (`NmsArchitectScene.tsx`)**: `frameloop="demand"` drops idle GPU usage to zero, calling `invalidate()` only during `SmoothCameraController` flight, `OrbitControls` interaction/damping, or React prop changes. `LodMonitor` early-exits when camera displacement `< 0.75 m` (`distanceToSquared < 0.5625`).
6. **React Render Isolation (`App.tsx`, `Layout.tsx`, `NmsArchitectTwinViewer.tsx`)**: Granular Zustand selectors and `useMemo`/`React.memo` boundaries isolate high-frequency pointer hover and camera distance updates from the app root and bottom camera/inspector control grids.

---

## F. Feature Preservation

Verified via static TypeScript checks, unit/SSR/Three.js raycast tests, and code inspection:
- Live 3D Narendra Modi Stadium exploration (`Explore Stadium`), orbit/pan/zoom, all 15 camera presets, 3 lighting presets (`Daylight Clear`, `Golden Dusk`, `Matchday Floodlit`), and 7 structural layers remain intact.
- Individual seat selection across both Lower (`16,800` seats) and Upper (`31,104` seats) tiers with globally unique IDs (`47,904` unique IDs), hover tooltip, selected seat overlay ring across `LOD 1`/`LOD 2`/`LOD 3`, and `Compare Previous Seat` remain functional.
- First-person **View From This Seat** spectator eye-height positioning (`1.20 m` above seat pan, `+0.20 m` forward clearance) and clamped horizontal/vertical head-look controls remain intact.
- `v1` GLB (`public/models/nms-ahm-estimated-v1.*`) and verified SHA-256 backup archive (`backups/nms-existing-model-v1-archive/BACKUP_VERIFICATION.json`) remain untouched and verified.

---

## G. Verification Results

All automated checks executed cleanly after the final code edit:
- **`npx tsc --noEmit`**: Passed (`exit 0`).
- **`npm test -- --run` (Vitest)**: **39 test files passed, 251 tests passed**, `0` failed, `0` skipped.
  - Includes all **10 tests** in `src/features/nms-architect-twin/__tests__/nmsArchitectTwin.test.tsx` (covering `v1` SHA-256 backup integrity, architectural zones, all 15 camera presets, LOD hysteresis transitions, lower red-orange & upper chevron color distribution, molded chair `LOD 1 > LOD 2 > LOD 3` geometry + `y = 0` riser brackets, quadrant partitioning preservation, brute-force & `raycastQuadrantSeatsAccelerated` `InstancedMesh` picking accuracy, spectator camera eye-height & head-look clamping, `NmsArchitectTwinViewer` rendering, and open-center podium clearance).
- **`npm run build` (`tsc --noEmit && vite build`)**: Passed in **`11.84s`** (`exit 0`), producing `dist/assets/NmsArchitectTwinViewer-BHkMn540.js` (`42.70 kB`) and `dist/assets/NmsArchitectScene-Cmn2lA5m.js` (`92.10 kB`).

---

## H. Browser Performance Verification

- **Automated Verification Performed**: Headless Vitest DOM/SSR tests, Three.js `InstancedMesh` CPU raycast benchmarks (`profile_baseline.ts` & `profile_after.ts` via `npx tsx`), TypeScript static compilation, and Vite production bundling.
- **Real Browser WebGL Verification Status**: **Not Performed** in this session. Live Chromium runtime FPS, millisecond frame-times, WebGL draw call counts, live texture VRAM consumption, and visual shader/shadow appearance across all eight interactive browser scenarios (`Initial loading`, `Overview`, `Close-up`, `Seat selection`, `Spectator mode`, `LOD transitions`, `Interior`, `Idle`) remain **`Not Measured`** until run interactively in a WebGL-capable browser session.

---

## I. Remaining Issues

1. **Live Chromium WebGL Profiling Pending**: Run a local authenticated Vite session in Chrome DevTools Performance + WebGL Inspector / `renderer.info` to capture actual desktop/laptop FPS, draw calls, and VRAM numbers across all 8 scenarios.
2. **Large Initial Vendor Chunk Notice**: Vite warns that `dist/assets/vendor-three-sLp75YTT.js` (`1,063.86 kB`) exceeds `500 kB` after minification (lazy-loaded on demand when entering the 3D viewer, so initial app login/home routes do not download Three.js).
3. **One-Time Synchronous Catalog Build on First 3D Mount**: `generateNmsSeatCatalog` + `partitionSeatCatalogByQuadrant` + initial quadrant matrix & bay-AABB indexing takes `~170 ms` once on initial 3D viewer mount (`0 ms` per frame thereafter); if sub-50ms initial mount is desired later, catalog generation can be moved to a lazy singleton cache or Web Worker.

---

## J. Git Safety

- **Current Branch**: `main`
- **Original HEAD**: `ac6fc90`
- **Final HEAD**: `ac6fc90`
- **Commit / Push Executed**: **None** (zero commits or pushes performed).
- **Pre-Existing Working-Tree Changes Preserved**:
  - `M backend-java/docker-compose.yml`
  - `?? backend-java/docker-compose.yml.bak`
  - `?? backend-java/src/main/resources/db/migration/V14__add_onboarding_validation_issue_updated_at.sql`
