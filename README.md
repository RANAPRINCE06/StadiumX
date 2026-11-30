# StadiumX — Cricket-First Smart Stadium Ecosystem & 3D Digital Twin Platform 🏟️⚡

[![Java 21](https://img.shields.io/badge/Java-21%20LTS-007396?logo=openjdk&logoColor=white)](https://openjdk.org/projects/jdk/21/)
[![Spring Boot 3.4](https://img.shields.io/badge/Spring%20Boot-3.4.2-6DB33F?logo=springboot&logoColor=white)](https://spring.io/projects/spring-boot)
[![React 19](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-336791?logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![PostGIS](https://img.shields.io/badge/PostGIS-3.4-5B8A3C?logo=postgis&logoColor=white)](https://postgis.net/)
[![Three.js](https://img.shields.io/badge/Three.js-R3F-black?logo=three.js&logoColor=white)](https://threejs.org/)
[![Redis](https://img.shields.io/badge/Redis-7.2-DC382D?logo=redis&logoColor=white)](https://redis.io/)
[![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)](https://www.docker.com/)

**StadiumX** is a next-generation, enterprise-grade digital twin platform engineered specifically for world-class cricket venues (50,000–132,000+ seat stadiums like Narendra Modi Stadium, Eden Gardens, and Wankhede Stadium). 

It unifies **real-time transactional seat reservation**, **sub-meter PostGIS 3D indoor wayfinding**, **interactive 3D pitch sightline digital twins**, **automated gate turnstile verification**, and **Zenith Command Center safety operations** into a single cohesive ecosystem.

---

## 🌟 Architecture & System Topology

StadiumX implements a modern decoupled architecture combining a **React 19 + React Three Fiber Web App** with an enterprise **Java 21 / Spring Boot 3.4 Domain-Driven Modular Monolith**:

```mermaid
flowchart TB
    subgraph ClientLayer ["Client Presentation Tier (React 19 + TypeScript)"]
        FanPortal["🏏 Fan Experience Portal (Vite 6 / Tailwind 4 / Zustand)"]
        DigitalTwin["🕶️ 3D Stadium Digital Twin (React Three Fiber / Three.js)"]
        CommandCenter["🚨 Zenith Command Console (Staff / Safety Dashboard)"]
        GateScanner["📱 Staff Turnstile QR Scanner (HMAC Verification)"]
    end

    subgraph SecurityLayer ["Identity & Security Gateway"]
        FirebaseAuth["Firebase Authentication (Phone OTP / Social IdP)"]
        SpringSecurity["Spring Security Stateless Resource Server (JWT Filter)"]
    end

    subgraph BackendCore ["StadiumX Modular Monolith (Java 21 / Spring Boot 3.4)"]
        direction TB
        ModIdentity["Identity & JIT Users"]
        ModStadiums["Stadiums & Structural Levels"]
        ModNavigation["PostGIS 3D Spatial Wayfinding Engine"]
        ModSeating["High-Concurrency Seating & Redis Locks"]
        ModBookings["Bookings & Payments Saga (Razorpay)"]
        ModTicketing["Cryptographic Tickets & Gate Entry"]
        ModIncidents["Safety Incidents & Responder Dispatch"]
        ModWebSocket["Spring WebSocket STOMP Live Telemetry"]
    end

    subgraph DataTier ["Data & Spatial Storage Infrastructure"]
        Postgres[(PostgreSQL 16 + PostGIS 3.4 Spatial Database)]
        Redis[(Redis 7.2 Cluster - Distributed Locks & Pub/Sub)]
        S3Bucket[(AWS S3 / CloudFront - 3D GLB Models & KTX2 Textures)]
    end

    FanPortal -->|1. Authenticate (Phone OTP)| FirebaseAuth
    FirebaseAuth -->> FanPortal|2. Issue ID Token (JWT)|
    FanPortal -->|3. REST API (Bearer Token)| SpringSecurity
    CommandCenter -->|4. WebSocket STOMP| SpringSecurity
    DigitalTwin -->|5. Stream Compressed GLB| S3Bucket

    SpringSecurity --> BackendCore
    BackendCore --> Postgres
    BackendCore --> Redis
```

---

## 📚 Architectural Blueprints & Documentation

Full architectural decisions, domain models, and engineering plans are documented in [`docs/architecture/`](docs/architecture/):

| Document | Description |
| :--- | :--- |
| **[indoor-navigation-engine.md](docs/architecture/indoor-navigation-engine.md)** | Milestone 2.3 JGraphT 1.5.2 in-memory directed graph engine, multi-level transitions, and turn-by-turn guidance. |
| **[astar-routing-strategy.md](docs/architecture/astar-routing-strategy.md)** | Formal proof of admissibility/monotonicity for 3D Euclidean heuristic ($h \le d^*$) and benchmarks vs Dijkstra. |
| **[accessibility-routing.md](docs/architecture/accessibility-routing.md)** | Wheelchair invariant enforcement (zero stairs $w=\infty$), stair avoidance ($20\times+100\text{m}$), and elevator wait dynamics. |
| **[navigation-graph-cache.md](docs/architecture/navigation-graph-cache.md)** | In-memory graph lifecycle, thread-safe `AsWeightedGraph` view adaptation, and simulation vs live provenance quarantine. |
| **[milestone-2.3-navigation-audit.md](docs/audits/milestone-2.3-navigation-audit.md)** | Deep audit of navigation schema constraints, bidirectional graph modeling, and publication filtering. |
| **[STADIUMX_TECH_STACK.md](docs/architecture/STADIUMX_TECH_STACK.md)** | Technology decisions, justifications, integration topology, auth flows, and asset delivery pipelines. |
| **[BACKEND_ARCHITECTURE.md](docs/architecture/BACKEND_ARCHITECTURE.md)** | Modular Monolith specification defining boundaries, public APIs, and events for all 15 business modules. |
| **[DATABASE_ARCHITECTURE.md](docs/architecture/DATABASE_ARCHITECTURE.md)** | PostgreSQL 16 + PostGIS 3.4 DDL schema, spatial indexing (`GiST`), UUIDv7 strategy, and ER diagrams. |
| **[spatial-import-pipeline.md](docs/architecture/spatial-import-pipeline.md)** | Milestone 2.2 GeoJSON/CSV bulk import pipeline, topological validation, preview/dry-run, and publication lifecycle. |
| **[coordinate-transformation-validation.md](docs/architecture/coordinate-transformation-validation.md)** | Mathematical formulation, ellipsoidal Transverse Mercator (UTM Zone 43N), and Three.js scene axis mapping. |
| **[narendra-modi-stadium-data-register.md](docs/data/narendra-modi-stadium-data-register.md)** | Complete verification data register distinguishing public facts from estimated and placeholder spatial data. |
| **[milestone-2.1-spatial-validation-audit.md](docs/audits/milestone-2.1-spatial-validation-audit.md)** | Deep audit of Milestone 2.1 spatial implementation, projection limitations, and provenance corrections. |
| **[venue-management-architecture.md](docs/architecture/venue-management-architecture.md)** | Milestone 2.1 venue management architecture, entity hierarchy, provenance models, and modular service contracts. |
| **[spatial-coordinate-system.md](docs/architecture/spatial-coordinate-system.md)** | Dual-frame coordinate strategy (WGS 84 SRID 4326 vs. Local Cartesian Metric SRID 0), tangential projections, and mathematical transforms. |
| **[indoor-navigation-data-model.md](docs/architecture/indoor-navigation-data-model.md)** | Multi-floor pedestrian graph topology (`navigation_nodes`, `navigation_edges`), accessibility metadata, and in-memory routing decision. |
| **[venue-spatial-foundation-audit.md](docs/audits/venue-spatial-foundation-audit.md)** | Milestone 2.1 pre-implementation audit of schema gaps, spatial references, and non-destructive Flyway migrations. |
| **[firebase-authentication-audit.md](docs/audits/firebase-authentication-audit.md)** | Comprehensive audit of Firebase authentication flows, tokens, and Spring Boot verification. |
| **[STADIUM_3D_ENGINE.md](docs/architecture/STADIUM_3D_ENGINE.md)** | Reusable React Three Fiber 3D engine, Blender coordinate conventions, InstancedMesh rendering, and wayfinding splines. |
| **[IMPLEMENTATION_ROADMAP.md](docs/architecture/IMPLEMENTATION_ROADMAP.md)** | Implementation roadmap with dependencies, test gates, and acceptance criteria. |
| **[api-docs.md](docs/api-docs.md)** | Node/Express API documentation for AI proxy, gate scanners, and payments. |
| **[firestore-schema.md](docs/firestore-schema.md)** | Client-side Firestore rules and security dictionary. |

---

## 🏛️ Business Domain Modules

The Spring Boot backend (`backend-java/src/main/java/com/stadiumx`) is structured as a Domain-Driven Modular Monolith with compile-time ArchUnit boundary enforcement:

1. **`identity`**: Firebase ID token verification, stateless security context, and custom role resolution.
2. **`users`**: Concurrency-safe Just-In-Time (JIT) profile provisioning (`ROLE_FAN`, `ROLE_STAFF`, `ROLE_COMMAND_ADMIN`).
3. **`stadiums`**: Master venue catalog, WGS 84 geographic coordinates, and structural floor/tier levels.
4. **`venues`**: Entry/exit gates, turnstiles, restrooms, water stations, and medical kiosks *(Phase 2)*.
5. **`matches`**: Cricket fixtures, tournament schedules, and time collision detection *(Phase 3)*.
6. **`seating`**: Seating blocks, rows, tiers, and Redis TTL distributed locks preventing double-booking *(Phase 3)*.
7. **`bookings`**: Checkout sagas and seat reservation orders *(Phase 3)*.
8. **`payments`**: Razorpay checkout initialization and idempotent webhook verification *(Phase 3)*.
9. **`ticketing`**: HMAC-SHA256 encrypted dynamic QR tickets with anti-passback rules *(Phase 3)*.
10. **`navigation`**: High-performance in-memory JGraphT 1.5.2 routing engine with admissible 3D Euclidean A* pathfinding, accessibility routing, and turn-by-turn guidance *(Milestone 2.3 Completed)*.
11. **`groups`**: "Find My Tribe" peer-to-peer ephemeral fan location sharing with Redis GEO *(Phase 5)*.
12. **`incidents`**: Zenith Command Center triage, emergency priority scoring, and geotagging *(Phase 5)*.
13. **`response`**: Real-time staff dispatch (medical, security, marshals) via PostGIS proximity *(Phase 5)*.
14. **`notifications`**: Firebase Cloud Messaging (FCM) mobile push and emergency stadium alerts *(Phase 5)*.
15. **`analytics`**: Turnstile ingress velocity (scans/min) and crowd density heatmaps *(Phase 5)*.

---

## 🚀 Getting Started (Local Development)

### Prerequisites
- **Node.js**: `>= 18.0.0` & **npm**: `>= 9.0.0`
- **Java**: `21 LTS` (e.g. Eclipse Adoptium Temurin 21)
- **Maven**: `3.9+`
- **Docker & Docker Compose**: v2+

---

### 1. Clone & Set Up Environment
```bash
git clone https://github.com/RANAPRINCE06/StadiumX.git
cd StadiumX
```

Copy `.env.example` to `.env`:
```bash
cp .env.example .env
```

---

### 2. Start Infrastructure (PostgreSQL + PostGIS & Redis)
Launch persistent local data containers:
```bash
docker compose -f backend-java/docker-compose.yml up -d
```
* **PostgreSQL (PostGIS 3.4)**: `localhost:5432` (DB: `stadiumx_db`, User: `stadiumx_admin`)
* **Redis 7.2**: `localhost:6379`

---

### 3. Run Java 21 / Spring Boot Backend
```bash
cd backend-java
.\mvnw.cmd spring-boot:run -Dspring-boot.run.profiles=local
```
- **Service URL**: `http://localhost:8080`
- **Interactive Swagger UI**: [http://localhost:8080/swagger-ui.html](http://localhost:8080/swagger-ui.html)
- **OpenAPI 3.0 Contract**: [http://localhost:8080/v3/api-docs](http://localhost:8080/v3/api-docs)
- **Actuator Health**: [http://localhost:8080/actuator/health](http://localhost:8080/actuator/health)

---

### 4. Run React 19 Frontend & Express API
In the project root directory:
```bash
npm install --legacy-peer-deps
npm run dev
```
- **React Frontend**: [http://localhost:3000](http://localhost:3000)
- **Express API**: [http://localhost:3001/api](http://localhost:3001/api)

---

## 🧪 Testing & Verification

### Run Java Backend Tests (Unit, Repository & ArchUnit)
```bash
cd backend-java
.\mvnw.cmd test
```
* **11/11 tests pass** with 0 errors:
  - `ModularMonolithArchitectureTest`: 5 ArchUnit rules enforcing strict modular boundaries.
  - `StadiumXApplicationTests`: Spring Boot 3.4 context verification with Hibernate Spatial.
  - `FirebaseTokenVerifierTest`: Token signature decoding & claims extraction.
  - `UserServiceImplTest`: Concurrency-safe JIT provisioning.

### Run Frontend & Firestore Rules Tests
```bash
npm run test
npm run lint
npm run build
```

---

## 🔒 Security Highlights

1. **Zero Trust Authentication**: All Spring Boot endpoints cryptographically verify Firebase ID tokens via official Google JWKS public key rotation.
2. **Server-Enforced RBAC**: User roles are resolved strictly from the PostgreSQL database, eliminating client-side token spoofing or privilege escalation.
3. **Cryptographic Gate Verification**: Dynamic digital ticket QR codes contain HMAC-SHA256 signatures validated against rotating server secrets to prevent counterfeiting and duplicate entries.
4. **Secrets Isolation**: Cloud credentials and API keys are strictly loaded via environment variables; `.gitignore` guards sensitive configuration files.

---

## 📄 License
Proprietary & Confidential — **StadiumX Engineering Team**.
