# StadiumX — Spatial Data Import Pipeline & Validation Engine

## 1. Overview & Objectives

High-density sports stadiums undergo frequent operational reconfigurations (e.g., dynamic turnstile barricades, temporary medical kiosks, VIP enclosures, hospitality lounges). The **Spatial Data Import Pipeline** provides an automated, transactional, and audit-trailed mechanism for ingesting spatial survey datasets (GeoJSON and CSV) into StadiumX without manual database manipulation.

### Key Capabilities:
- **Multi-Format Support:** Ingestion of GeoJSON `FeatureCollection` and delimited CSV files with spatial coordinates.
- **Topological & Schema Linting:** Pre-flight geometry validation (`ST_IsValid`, `ST_IsEmpty`, coordinate range checks, polygon closure).
- **Dual-Coordinate Generation:** Automatic transformation from global GPS ($(\lambda, \phi)$ in EPSG:4326) to localized metric Cartesian offsets ($(X, Y)$ in SRID 0).
- **Boundary Geofencing:** Verification that imported points and polygons fall within the stadium's surveyed perimeter boundary.
- **Dry-Run Validation:** Ability to preview import results and inspect error logs without persisting entities to production venue tables.
- **Controlled Publication Workflow:** Multi-stage provenance lifecycle ensuring unverified survey data is never exposed to user-facing wayfinding.

---

## 2. Publication Lifecycle & State Machine

```
      +-------------------------------------------+
      |      DRAFT / PENDING_VALIDATION           |
      |   (Uploaded file, raw payload recorded)   |
      +-------------------------------------------+
                            |
           Topological & Coordinate Linting
                            v
      +-------------------------------------------+
      |       VALIDATED / FAILED_VALIDATION       |
      | (Passes polygon closure, bounds, schemas) |
      +-------------------------------------------+
                            |
                   Commit to Domain
                            v
      +-------------------------------------------+
      |                 COMMITTED                 |
      |  (Entities persisted as PENDING_VERIF)   |
      +-------------------------------------------+
                            |
                 Field Surveyor Sign-Off
                            v
      +-------------------------------------------+
      |                 VERIFIED                  |
      |    (Ground control points checked)        |
      +-------------------------------------------+
                            |
                 Command Admin Publication
                            v
      +-------------------------------------------+
      |                 PUBLISHED                 |
      |    (Active for live fan navigation)       |
      +-------------------------------------------+
```

---

## 3. Supported File Formats & Schemas

### 3.1 GeoJSON (`FeatureCollection`)
Standard RFC 7946 GeoJSON format. Supported geometry types: `Point`, `Polygon`.

```json
{
  "type": "FeatureCollection",
  "features": [
    {
      "type": "Feature",
      "geometry": {
        "type": "Point",
        "coordinates": [72.5950, 23.0917]
      },
      "properties": {
        "code": "GATE-1",
        "name": "Gate 1 (VIP & Pavilion)",
        "gate_type": "VIP_VEHICULAR",
        "turnstile_count": 6,
        "is_accessible": true
      }
    }
  ]
}
```

### 3.2 CSV with Coordinate Columns
Delimited CSV format with header row matching entity schema attributes:

```csv
code,name,gate_type,longitude,latitude,turnstiles,accessible
GATE-1,Gate 1 (VIP & Pavilion),VIP_VEHICULAR,72.5950,23.0917,6,true
GATE-2,Gate 2 (South Club Entrance),PEDESTRIAN_OUTER,72.5960,23.0898,12,true
GATE-3,Gate 3 (South General Entrance),PEDESTRIAN_OUTER,72.5975,23.0895,18,true
```

---

## 4. Administrative REST API Endpoints

All endpoints are secured under `/api/v1/admin` and require `@PreAuthorize("hasRole('COMMAND_ADMIN')")` with a valid Firebase Bearer token:

| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/api/v1/admin/stadiums/{id}/spatial-imports/preview` | Dry-run preview of dataset without database persistence. |
| `POST` | `/api/v1/admin/stadiums/{id}/spatial-imports/validate` | Validates dataset, saves batch and error logs, without committing to venue domain. |
| `POST` | `/api/v1/admin/stadiums/{id}/spatial-imports/commit` | Persists valid entities into domain tables with `PENDING_VERIFICATION`. |
| `GET` | `/api/v1/admin/stadiums/{id}/spatial-imports` | Lists all import batches for a stadium with pagination. |
| `GET` | `/api/v1/admin/spatial-imports/{batchId}` | Retrieves batch metadata, execution state, and summary metrics. |
| `GET` | `/api/v1/admin/spatial-imports/{batchId}/report` | Retrieves itemized validation error report and severity breakdown. |
| `POST` | `/api/v1/admin/spatial-imports/{batchId}/verify` | Field surveyor approval; graduates entities to `VERIFIED`. |
| `POST` | `/api/v1/admin/spatial-imports/{batchId}/publish` | Administrative release; activates entities for public navigation (`PUBLISHED`). |
