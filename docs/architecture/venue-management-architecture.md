# StadiumX — Venue Management Architecture

## 1. Executive Summary & Purpose

StadiumX delivers a cricket-first smart stadium ecosystem and 3D Digital Twin platform. The venue management architecture provides an extensible, enterprise-grade spatial data foundation for:
1. Multi-stadium operations across Indian international cricket grounds.
2. Vertical concourses, stands, and hospitality levels.
3. Turnstile throughput and perimeter gate security.
4. Seating sections, bay hierarchies, and sightline geometry.
5. Critical venue amenities (medical rooms, accessible restrooms, water stations, food kiosks).
6. Multi-floor indoor pathfinding and navigation graphs.
7. WebGL / Three.js 3D Digital Twin model anchoring.

Pilot Venue: **Narendra Modi Stadium, Motera, Ahmedabad, Gujarat, India** (Capacity: 132,000).

---

## 2. Domain & Modular Monolith Architecture

The `stadiums` module serves as the primary system of record for venue geometry and structural levels, following strict modular boundary isolation:

```mermaid
graph TD
    Client[Web & Mobile Clients / Admin Portal] -->|HTTPS REST| WebLayer[com.stadiumx.stadiums.web]
    WebLayer -->|DTOs & Commands| PublicService[StadiumPublicService & StadiumSpatialService]
    PublicService -->|Encapsulated Logic| InternalService[com.stadiumx.stadiums.internal]
    InternalService -->|Spatial Queries & Transforms| Persistence[com.stadiumx.stadiums.infrastructure.persistence]
    Persistence -->|JPA & PostGIS SQL| DB[(PostgreSQL 16 + PostGIS 3.4)]

    subgraph Internal Subsystems
        CoordService[CoordinateTransformationService]
        ValService[SpatialValidationService]
    end
    InternalService --> CoordService
    InternalService --> ValService
```

### Module Encapsulation Invariants
- External business modules (e.g., `ticketing`, `bookings`, `navigation`, `incidents`) interact with venue data solely through `StadiumPublicService` and `StadiumSpatialService`.
- Repository interfaces and JPA entity classes are strictly encapsulated inside `infrastructure.persistence` and are inaccessible to outside modules (enforced via ArchUnit).
- Administrative mutations under `/api/v1/admin/stadiums/**` require `@PreAuthorize("hasRole('COMMAND_ADMIN')")` based on verified PostgreSQL user roles.

---

## 3. Data Model Hierarchy

```
Stadium
 ├── SpatialCoordinateReference (SRID 4326 <-> Local Metric Frame)
 ├── StadiumLevels (Ground Level 0, Concourse 1, Club 2, Upper Deck 3)
 ├── VenueGates (Turnstiles, Accessible Entrances, VIP Gates)
 ├── SeatingSections (Lower Stands, Club Lounges, Upper Tiers)
 ├── StadiumFacilities (Medical Posts, Restrooms, Drinking Water, F&B)
 └── NavigationGraph
      ├── NavigationNodes (Gates, Escalators, Corridors, Section Doors)
      └── NavigationEdges (Metric Distances, Step-Free Attributes, Traversal Status)
```

---

## 4. Entity Specifications & Responsibilities

| Entity | Primary Keys / Foreign Keys | Spatial Attributes | Responsibility |
|---|---|---|---|
| `StadiumEntity` | `id` (UUIDv7), `code` (Unique), `slug` | `location` (Point, 4326), `boundary` (Polygon, 4326) | Stadium master metadata, perimeter geofence, 3D glTF manifest link. |
| `StadiumLevelEntity` | `id`, `stadium_id` | `elevation_meters`, `local_origin_metadata` | Vertical level index, concourse type, relative height above pitch. |
| `SpatialCoordinateReferenceEntity` | `id`, `stadium_id`, `coordinate_version` | `local_origin_longitude`, `local_origin_latitude`, `bearing` | Mathematical transformation parameters between GPS and local metric grid. |
| `VenueGateEntity` | `id`, `stadium_id`, `level_id`, `gate_code` | `geographic_location` (4326), `local_location` (0) | Perimeter gates, turnstile counts, accessibility, throughput status. |
| `SeatingSectionEntity` | `id`, `stadium_id`, `level_id`, `section_code` | `geographic_boundary` (4326), `local_boundary` (0) | Stand / bay polygon boundaries, tier classification, capacity limits. |
| `StadiumFacilityEntity` | `id`, `stadium_id`, `level_id`, `facility_type` | `geographic_location` (4326), `local_location` (0) | Concourse amenities, accessible features, emergency and maintenance states. |
| `NavigationNodeEntity` | `id`, `stadium_id`, `level_id`, `node_code` | `local_position` (Point, 0), `elevation_meters` | Waypoints for indoor pedestrian pathfinding and 3D pinpoints. |
| `NavigationEdgeEntity` | `id`, `stadium_id`, `source_node_id`, `target_node_id` | `distance_meters`, `geometry_line` (LineString, 0) | Navigable connections with accessibility and congestion weights. |

---

## 5. Provenance & Quarantine Strategy

To guarantee data integrity and prevent unverified approximations from corrupting production navigation or spatial safety audits, every spatial record enforces strict provenance tagging:

1. `DRAFT`: Newly captured or ingested coordinates from unverified blueprints. Quarantined from user-facing turn-by-turn routing.
2. `PENDING_VERIFICATION`: Awaiting field surveyor or stadium operations officer sign-off.
3. `VERIFIED`: Mathematically validated and cross-referenced with surveyed ground control points (GCPs).
4. `PUBLISHED`: Deployed to production 3D digital twins and live fan applications.

---

## 6. Pilot Implementation: Narendra Modi Stadium

The initial pilot configuration seeds verified public baseline data for the Narendra Modi Stadium (Ahmedabad):
- **Coordinates:** $23.0917^\circ\text{ N}, 72.5975^\circ\text{ E}$ (WGS 84).
- **Pitch Azimuth:** $358.5^\circ$ (aligned roughly North-South).
- **Capacity:** 132,000 spectators across 4 vertical tiers.
- **Enclosure:** Motera complex perimeter boundary polygon.
- **Entry Gates:** Gate 1 (VIP & Pavilion), Gate 2 (Club), Gate 3 (South General), Gate 4 (East Concourse).
- **Stands:** Reliance End (Lower & Upper), Adani End (Lower & Upper), East & West Pavilion stands.
- **Facilities:** Emergency Medical Post, Braille/Wheelchair-accessible Restrooms, RO Drinking Water stations, and Concourse Food Kiosks.
