# StadiumX Reusable 3D Digital Twin Engine Architecture

**Document Version:** 1.0.0  
**Status:** Approved Architectural Specification  
**Rendering Stack:** Three.js / React Three Fiber (R3F) / WebGL 2.0 / WebGPU Ready  
**Target Authoring Tool:** Blender 4.x $\rightarrow$ glTF 2.0 / GLB Binary Pipeline  
**Author:** Principal Software Architect  

---

## 1. Architectural Overview & Design Philosophy

The StadiumX 3D Digital Twin Engine is a **venue-agnostic, declarative 3D runtime** capable of loading, rendering, and interactively navigating arbitrary cricket stadiums (e.g., Narendra Modi Stadium, Eden Gardens, Lord's).

The engine decouples **heavy visual geometries** (stored in S3/CloudFront as optimized GLB binaries) from **dynamic stadium business metadata** (seating availability, gate status, live fan locations, incident telemetry delivered via PostGIS REST/WebSocket).

```mermaid
graph TD
    subgraph DataPlane ["Dynamic Data Plane (Spring Boot + PostGIS)"]
        StadiumManifest["Stadium 3D Manifest API (/api/v1/stadiums/{id}/3d-manifest)"]
        LiveTelemetry["WebSocket Telemetry (/topic/stadium/{id}/telemetry)"]
    end

    subgraph AssetCDN ["Asset Edge (AWS S3 + CloudFront)"]
        GLBBase["stadium_macro_lod0.glb (Outer Shell & Pitch)"]
        GLBSections["stand_{code}_lod1.glb (Stands & Aisles)"]
        KTXTextures["Compressed Textures (*.ktx2 / Basis Universal)"]
    end

    subgraph RuntimeEngine ["StadiumX 3D Engine Runtime (React Three Fiber)"]
        EngineCore["<StadiumCanvas /> Root Viewport"]
        AssetLoader["Streaming Asset Manager (GLTFLoader + DRACOLoader + KTX2Loader)"]
        SceneGraph["Normalized Scene Graph (Coordinate Translator & Pivot Root)"]
        InstanceMgr["Instanced Seat Manager (InstancedMesh Matrix Buffers)"]
        SpatialRaycaster["Spatial Raycaster & Hover/Click Interactor"]
        NavOverlay["3D Wayfinding Path Visualizer (PostGIS Polyline Tubing)"]
        MarkerOverlay["HTML/Canvas 3D Billboards (Gates, First Aid, Food)"]
    end

    StadiumManifest --> AssetLoader
    GLBBase --> AssetLoader
    GLBSections --> AssetLoader
    KTXTextures --> AssetLoader
    LiveTelemetry --> InstanceMgr
    LiveTelemetry --> MarkerOverlay

    AssetLoader --> SceneGraph
    SceneGraph --> InstanceMgr
    SceneGraph --> SpatialRaycaster
    SceneGraph --> NavOverlay
    SceneGraph --> MarkerOverlay
    EngineCore --> SceneGraph
```

---

## 2. GLB Model Organization & Scene Graph Contract

Every stadium 3D model exported from Blender MUST conform to the **StadiumX Scene Graph Naming Standard**. This allows the engine to bind runtime database entities to 3D scene nodes deterministically without custom code per venue.

### 2.1 Standardized Node Hierarchy
```
Root: [Stadium_{STADIUM_CODE}]
├── PITCH_CENTROID (Empty / Transform Pivot at [0, 0, 0])
│   ├── Pitch_Wicket_Strip (Mesh)
│   ├── Outfield_Grass (Mesh)
│   └── Boundary_Rope_30Yard_Circle (Lines)
├── STRUCTURE
│   ├── Outer_Façade (Mesh)
│   ├── Roof_Canopy (Mesh)
│   └── Floodlight_Towers (Group: [Tower_1..4])
├── STANDS
│   ├── STAND_{STAND_CODE} (e.g., STAND_NORTH_PAVILION)
│   │   ├── BLOCK_{BLOCK_CODE} (e.g., BLOCK_N_TIER1)
│   │   │   ├── Aisle_Walkways (Mesh with Navigation Collision)
│   │   │   └── Seat_Instance_Origin (Empty: Transform baseline for InstancedMesh)
├── GATES
│   ├── GATE_{GATE_CODE} (e.g., GATE_G1_NORTH)
│   └── TURNSTILE_{CODE}
├── FACILITIES
│   ├── FACILITY_{ID} (Empty transform markers for dynamic billboard overlays)
└── NAV_GRAPH_ANCHORS
    └── NAV_NODE_{NODE_UUID} (Empty transform anchors aligning with PostGIS nodes)
```

---

## 3. Coordinate Conventions & Spatial Transformation

Cricket stadiums are circular or elliptical structures oriented to align the pitch along the North-South axis to prevent players from batting directly into low sun angles.

### 3.1 3D Engine Local Space Conventions
* **Origin $(0, 0, 0)$:** The exact physical center of the cricket pitch (between bowling and batting creases).
* **X-Axis:** Positive towards East (Cover / Point region for North pavilion bowler).
* **Y-Axis (Up):** Positive vertical elevation ($Y = 0\text{ m}$ is the turf level, $Y > 0$ ascends into stands and roof).
* **Z-Axis:** Positive towards South (Pavilion / Bowling End).
* **Pitch Alignment Vector:** The pitch strip runs precisely along the Z-axis ($Z = -10.06\text{ m}$ to $Z = +10.06\text{ m}$, representing the official 22-yard pitch).

### 3.2 PostGIS Geodetic to 3D Local Space Mapping
The engine maps real-world WGS 84 GPS coordinates (`longitude, latitude, elevation`) into local Three.js coordinates `(X, Y, Z)` via a planar affine transformation:

$$\begin{bmatrix} X \\ Z \end{bmatrix} = \mathbf{R}(\theta) \cdot \begin{bmatrix} (lon - lon_0) \cdot \cos(lat_0) \cdot K_{lon} \\ (lat - lat_0) \cdot K_{lat} \end{bmatrix}$$

Where:
* $(lon_0, lat_0)$ is the PostGIS geographic centroid of the pitch.
* $K_{lat} \approx 111,320\text{ m/deg}$, $K_{lon} \approx 111,320\text{ m/deg}$.
* $\mathbf{R}(\theta)$ is the stadium rotation matrix aligning true geographic north to local 3D orientation.
* $Y = elevation - elevation_0$.

---

## 4. Seating Section Mapping & High-Performance Instanced Rendering

Rendering 100,000 distinct seat geometries as independent Three.js `Mesh` objects causes massive draw-call overhead ($> 100,000$ draw calls), dropping browser frame rates below 2 FPS.

### 4.1 Solution: InstancedMesh & Matrix Buffers
* **Prototype Seat Mesh:** A single, low-poly seat model ($< 60$ triangles) is registered in the GPU once.
* **`InstancedMesh` Allocation:** Each `seating_block` renders a single `THREE.InstancedMesh(seatGeometry, seatMaterial, seatCount)`.
* **Dynamic State Buffers:**
  * **Matrix Buffer (`instanceMatrix`):** Precomputed local transforms (position, rotation, scale) for all seats in the block packed into a binary `Float32Array`.
  * **Color Buffer (`instanceColor`):** Dynamic 3-byte RGB buffer per seat representing real-time status:
    * `AVAILABLE`: Emerald Green `#10B981`
    * `RESERVED`: Amber `#F59E0B`
    * `BOOKED`: Neutral Grey `#4B5563`
    * `SELECTED`: Electric Blue `#3B82F6`
    * `VIP`: Rich Gold `#D97706`

```mermaid
sequenceDiagram
    autonumber
    participant Client as 3D Viewport (R3F)
    participant Engine as InstancedSeatManager
    participant Backend as Spring Boot Seating API
    participant WS as WebSocket STOMP

    Client->>Backend: GET /api/v1/stadiums/{id}/seats/binary-matrix?blockId={bId}
    Backend-->>Client: Returns Typed Binary Buffer (Seat IDs + 4x4 Transforms)
    Client->>Engine: Initialize InstancedMesh(geometry, material, count)
    Engine->>Engine: Set instanceMatrix from Binary Buffer
    Client->>WS: Subscribe /topic/match/{id}/seats/{blockId}
    WS-->>Engine: Push SeatStateUpdate(seatId, status: BOOKED)
    Engine->>Engine: Update instanceColor buffer at seat index -> Trigger needsUpdate = true
    Note over Engine,Client: Single draw call re-renders entire 5,000-seat stand at 60 FPS
```

---

## 5. Gates, Facilities & Incident Markers (HTML Billboards)

Dynamic objects (Turnstiles, Restrooms, First Aid, Fan SOS incidents) are rendered as **hybrid 3D/DOM billboard overlays** using `@react-three/drei`'s `<Html />` component.

* **Screen-Space Auto-Scaling:** Billboards scale dynamically based on camera distance so markers remain legible at both macro aerial view and micro seat view.
* **Occlusion Culling:** When a facility (e.g., ground floor medical room) is physically occluded by a concrete stand, the marker fades out or dims using depth-buffer raycasting.
* **Interaction:** Clicking a gate or facility marker flies the camera smoothly to that location and opens an interactive detail card.

---

## 6. Navigation Graph Integration & 3D Wayfinding

The 3D engine visualizes real-time pedestrian routes calculated by the Spring Boot PostGIS Navigation Module:

1. **Route Reception:** Client receives a GeoJSON / JSON array of 3D waypoints from `GET /api/v1/navigation/route`:
   `[[x1, y1, z1], [x2, y2, z2], ..., [xn, yn, zn]]`.
2. **Curve Generation:** Points are interpolated into a smooth 3D spline using `THREE.CatmullRomCurve3`.
3. **Animated 3D Tube:** A glowing path tube is rendered using `THREE.TubeGeometry` with an animated pulse shader (dash offset) guiding the fan from their current turnstile gate directly to their seat aisle.
4. **Floor/Level Transitions:** When transitioning between levels (e.g., ground to Tier 2 via Ramp 4), the path animates vertically through transparent stadium cross-sections.

---

## 7. Model Optimization, Lazy Loading & Progressive Streaming

To support fans on mobile 4G/5G connections entering cricket grounds, the engine enforces strict multi-tier progressive streaming:

| Asset Layer | Compression / Format | Initial Load Budget | Loading Trigger |
| :--- | :--- | :--- | :--- |
| **LOD 0 Macro Shell** | glTF 2.0 Binary + Draco | $< 3.5\text{ MB}$ | Immediate on page mount |
| **PBR Textures** | Basis Universal / KTX2 (GPU compressed) | $< 4.0\text{ MB}$ | Streamed in Web Worker |
| **Stand Geometries** | Stand-specific GLBs + Draco | $1.5\text{ MB}$ per stand | Lazy loaded when fan zooms into stand |
| **Seat Instance Matrices** | Binary Packed `Float32Array` | $< 500\text{ KB}$ | Fetched on block selection |

### 7.1 Memory Lifecycle & Garbage Collection
* **Frustum Culling:** Stands outside the camera view frustum are culled automatically by Three.js.
* **Texture Disposal:** Unused textures and geometry buffers are explicitly freed via `geometry.dispose()` and `material.dispose()` when switching stadiums or unmounting screens to prevent browser memory leaks on mobile devices.
