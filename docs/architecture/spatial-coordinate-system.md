# StadiumX — Spatial Coordinate System & Projection Strategy

## 1. Overview & Dual Coordinate Architecture

Stadium operations and 3D digital twins operate at two fundamentally different scales with conflicting geometric requirements:

1. **Global Geographic Frame (WGS 84 / EPSG:4326):**
   - Coordinates: Longitude ($\lambda$), Latitude ($\phi$) in decimal degrees.
   - Purpose: Outer geofencing, GPS navigation to stadium perimeter, city-scale GIS integration, external drone boundaries.
   - Limitation: Degree-based spherical coordinates suffer from longitudinal distortion ($\cos(\phi)$ scale factor). Euclidean metric distance formulas ($d = \sqrt{\Delta x^2 + \Delta y^2}$) are completely invalid on degree coordinates.

2. **Indoor Local Metric Frame (Cartesian / SRID 0 / Projected UTM EPSG:32643):**
   - Coordinates: Metric $(X, Y, Z)$ offsets in meters from a surveyed stadium origin (pitch center).
   - Purpose: Concourse navigation, turnstile queueing, seat row/column alignment, Three.js 3D mesh rendering, indoor pathfinding.
   - Advantage: Direct Euclidean calculations ($d = \sqrt{\Delta X^2 + \Delta Y^2}$), true-scale millimetric rendering, zero spherical distortion at stadium scale (< 2 km).

---

## 2. Mathematical Transformation Pipeline

The conversion between Global $(\lambda, \phi)$ and Local Metric $(X, Y)$ coordinates is handled by `CoordinateTransformationService`:

```
               +-------------------------------------------+
               |        Global Coordinates (WGS 84)        |
               |        Longitude (X), Latitude (Y)        |
               +-------------------------------------------+
                                     |
                       Tangential Equirectangular
                        Projection (Scale < 2km)
                                     v
               +-------------------------------------------+
               |         Metric East/North Offsets         |
               |         dx (East, m), dy (North, m)       |
               +-------------------------------------------+
                                     |
                        Rotation by True North
                           Bearing Angle (theta)
                                     v
               +-------------------------------------------+
               |     Indoor Local Cartesian Frame (SRID 0)  |
               |         Local X (m), Local Y (m)          |
               +-------------------------------------------+
```

### Forward Transformation (Global to Local):
Given stadium pitch origin $(\lambda_0, \phi_0)$ and target $(\lambda, \phi)$:
$$R = 6,378,137.0\text{ meters (WGS 84 semi-major axis)}$$
$$\Delta\lambda = (\lambda - \lambda_0) \times \frac{\pi}{180}$$
$$\Delta\phi = (\phi - \phi_0) \times \frac{\pi}{180}$$
$$\text{midLat} = \frac{\phi + \phi_0}{2} \times \frac{\pi}{180}$$
$$dx = R \times \Delta\lambda \times \cos(\text{midLat})$$
$$dy = R \times \Delta\phi$$

With pitch bearing rotation $\theta$ (True North offset):
$$X_{\text{local}} = dx \cos(\theta) - dy \sin(\theta)$$
$$Y_{\text{local}} = dx \sin(\theta) + dy \cos(\theta)$$

### Inverse Transformation (Local to Global):
$$dx = X_{\text{local}} \cos(\theta) + Y_{\text{local}} \sin(\theta)$$
$$dy = -X_{\text{local}} \sin(\theta) + Y_{\text{local}} \cos(\theta)$$
$$\phi = \phi_0 + \left(\frac{dy}{R}\right) \times \frac{180}{\pi}$$
$$\lambda = \lambda_0 + \left(\frac{dx}{R \times \cos(\phi_0 \times \frac{\pi}{180})}\right) \times \frac{180}{\pi}$$

---

## 3. Database Schema: `spatial_coordinate_references`

Each stadium defines an explicit transformation record in the database:

```sql
CREATE TABLE spatial_coordinate_references (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    stadium_id UUID NOT NULL REFERENCES stadiums(id) ON DELETE CASCADE,
    geographic_srid INTEGER NOT NULL DEFAULT 4326,
    projected_srid INTEGER NULL,
    local_origin_longitude NUMERIC(11, 8) NOT NULL,
    local_origin_latitude NUMERIC(11, 8) NOT NULL,
    local_origin_elevation NUMERIC(6, 2) NOT NULL DEFAULT 0.00,
    true_north_bearing_degrees NUMERIC(6, 2) NOT NULL DEFAULT 0.00,
    unit_of_measure VARCHAR(16) NOT NULL DEFAULT 'METERS',
    transformation_parameters JSONB NOT NULL DEFAULT '{}'::jsonb,
    coordinate_version VARCHAR(32) NOT NULL DEFAULT '1.0.0',
    provenance_status VARCHAR(32) NOT NULL DEFAULT 'VERIFIED'
);
```

---

## 4. PostGIS Querying Invariants

1. **Geographic Proximity Queries:**
   - Always cast `geometry(Point, 4326)` to `geography` when calculating distances or using `ST_DWithin` with metric radii:
   ```sql
   ST_DWithin(
       g.geographic_location::geography,
       ST_SetSRID(ST_MakePoint(:lon, :lat), 4326)::geography,
       :radiusMeters
   )
   ```
2. **Local Metric Queries:**
   - On `geometry(Point, 0)` or `geometry(Polygon, 0)`, direct Euclidean functions (`ST_Distance`, `ST_Contains`) operate in exact meters:
   ```sql
   ST_Contains(s.local_boundary, ST_SetSRID(ST_MakePoint(:x, :y), 0))
   ```
3. **Indexing:**
   - Every spatial column is indexed with GiST (`USING GIST(column_name)`) to guarantee sub-millisecond bounding box filtering.
