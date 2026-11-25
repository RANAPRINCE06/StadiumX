# StadiumX Enterprise Technology Stack & System Integration Architecture

**Document Version:** 1.0.0  
**Status:** Approved Architecture Definition (Option A)  
**Author:** Principal Software Architect  
**Domain:** Cricket-First Smart Stadium Ecosystem & 3D Digital Twin Platform  

---

## 1. Executive Summary & Technology Stack Matrix

StadiumX is an enterprise-grade, digital twin smart stadium platform architected specifically for high-capacity cricket stadiums (e.g., 50,000–132,000 capacity venues such as Narendra Modi Stadium, Eden Gardens, Wankhede Stadium).

To fulfill stringent requirements for transactional consistency during extreme ticket sales flashes, sub-meter geospatial indoor wayfinding, real-time command-and-control operations, and low-latency 3D digital twin rendering on heterogeneous fan mobile devices, **Option A** has been selected as the production architecture.

### Target Technology Matrix

| Layer | Selected Technology | Version | Primary Responsibility |
| :--- | :--- | :--- | :--- |
| **Frontend UI** | React | 19.x | Component model and declarative rendering |
| **Language** | TypeScript | 5.7+ | Strict type safety across client and contract definitions |
| **Build & Tooling**| Vite | 6.x | Fast ESM HMR development and optimized production bundling |
| **Styling & Design**| Tailwind CSS + shadcn/ui | v4.x | High-performance atomic CSS, accessible Radix-based UI system |
| **Animation** | Motion (Framer Motion) | 12.x | Physics-based fluid interactions and gesture tracking |
| **3D Rendering** | Three.js & React Three Fiber | Latest Stable | WebGL 2.0 / WebGPU digital twin viewport and spatial visualization |
| **3D Asset Pipeline**| Blender / glTF / GLB / Draco | 4.x / glTF 2.0 | High-fidelity stadium modeling, geometry compression, KTX2 texturing |
| **Backend Runtime**| Java | 21 (LTS) | Virtual threads (Project Loom), pattern matching, high concurrency |
| **Backend Framework**| Spring Boot | 3.4.x | Enterprise application container, modular monolith core |
| **Security** | Spring Security | 6.4.x | Stateless JWT/OAuth2 Resource Server, fine-grained method RBAC |
| **Persistence** | Spring Data JPA / Hibernate | 6.6.x | Domain object relational mapping, spatial type mappings |
| **Database Migrations**| Flyway | 10.x | Deterministic, version-controlled relational database migrations |
| **Real-Time Gateway**| Spring WebSocket (STOMP) | 6.x | Bidirectional low-latency event push over SockJS |
| **API Contract** | OpenAPI 3.0 / Swagger | 2.7+ (Springdoc) | Interactive documentation, client SDK generation, contract testing |
| **Primary Database**| PostgreSQL | 16+ | ACID transactional storage, relational integrity |
| **Geospatial Engine**| PostGIS Extension | 3.4+ | Spatial indexes (GiST), 2D/3D indoor wayfinding, boundary polygons |
| **Cache & Real-Time**| Redis | 7.2+ | Distributed seat lock cache, session store, WebSocket Pub/Sub broker |
| **Containerization**| Docker & Docker Compose | 26+ | Multi-stage isolated container packaging and local orchestration |
| **Cloud Object Store**| AWS S3 & CloudFront CDN | S3 API | Versioned, geo-replicated storage for 3D GLB models and media |
| **Authentication** | Firebase Authentication | Admin SDK 9+ | Identity Provider (SMS OTP, Google OAuth, Email/Pass, Biometrics) |
| **Push Delivery** | Firebase Cloud Messaging (FCM)| v1 HTTP API | High-throughput push alerts and background telemetry pings |
| **Payment Gateway** | Razorpay | Standard API | UPI, NetBanking, Credit/Debit cards, webhooks for Indian cricket market |

---

## 2. Technology Justifications

### 2.1 Backend: Java 21 LTS & Spring Boot 3.x
* **Virtual Threads (Project Loom):** High-volume cricket ticketing sales induce severe thread pool exhaustion in standard reactive or platform-thread architectures when performing database and Redis I/O. Java 21 virtual threads allow millions of concurrent blocking I/O calls with near-zero memory footprint without the mental overhead of reactive stream debugging (`Mono`/`Flux`).
* **Strict Type Safety & Domain Modeling:** Complex stadium business domains (e.g., topological spatial graphs, seating tier matrix, gate access permissions) are fortified using Java 21 sealed interfaces, records, and pattern matching.
* **Enterprise Ecosystem:** Spring Boot 3.x provides mature integrations for Flyway, PostGIS (via `hibernate-spatial`), Redis clustering, and enterprise telemetry (Micrometer/Prometheus).

### 2.2 Database: PostgreSQL 16 + PostGIS 3.4
* **Cricket Stadiums are Geospatial Entities:** A cricket stadium is not merely a collection of tables; it is a complex physical asset containing multi-tiered concentric stands, entry ramps, security cordons, gates, food stalls, emergency exits, and topological navigation networks.
* **PostGIS Capabilities:** Enables sub-meter spatial queries (`ST_DWithin`, `ST_Contains`, `ST_Distance`), shortest-path navigation graph calculation (`pgRouting`), and geofencing of security zones and ticket gates directly at the database engine level using spatial R-Tree/GiST indexes.

### 2.3 3D Digital Twin: Three.js + React Three Fiber + Blender GLB
* **Interactive Seating & Fan Experience:** Standard 2D seating grids fail in large cricket grounds with varying pitch angles, sightline blockages, and complex tiered canopies. A 3D digital twin enables fans to preview actual 3D field sightlines from specific seats (e.g., Long-off, Cover boundary, Pavillion End).
* **Decoupled 3D Architecture:** R3F acts as a declarative wrapper over Three.js, executing within the React 19 tree while maintaining separate rendering lifecycles without blocking the main DOM thread.

### 2.4 Infrastructure: Redis 7.2 & AWS S3
* **Distributed Seat Locking:** High-concurrency ticket drops require sub-millisecond atomic seat reservations (TTL locks) using Redis `SET key value NX PX 600000` (10-minute hold) before initiating checkout.
* **Asset Offloading:** 3D stadium meshes (30MB–80MB per venue before Draco compression) cannot be served from the application server. Storing them on AWS S3 behind Amazon CloudFront CDN ensures worldwide edge caching with HTTP/2 and Range requests.

### 2.5 Payments: Razorpay (India Focus)
* Cricket infrastructure in India mandates native UPI (Google Pay, PhonePe, Paytm), NetBanking across 50+ Indian banks, and RuPay card tokenization. Razorpay provides resilient webhook-based settlement, instant refunds for canceled matches, and automated reconciliation.

---

## 3. Integration Architecture

The architecture bridges the existing React 19 frontend and Firebase ecosystem with the enterprise Spring Boot backend through a clean, non-disruptive decoupled topology.

```mermaid
flowchart TB
    subgraph ClientLayer ["Client Presentation Layer (React 19 + TypeScript)"]
        WebBrowser["Fan Web Portal (React 19 / Vite / Tailwind 4)"]
        CommandPortal["Zenith Command Center (Staff / Admin Portal)"]
        ThreeCanvas["Digital Twin 3D Viewport (React Three Fiber / Three.js)"]
    end

    subgraph EdgeLayer ["Edge & Ingress Layer"]
        CDN["Amazon CloudFront CDN (3D GLB Assets, Textures, Static UI)"]
        APIGW["Reverse Proxy / Spring Cloud Gateway / NGINX"]
    end

    subgraph AuthLayer ["Identity & Access Management"]
        FirebaseAuth["Firebase Authentication (IdP)"]
        FCM["Firebase Cloud Messaging (FCM Push)"]
    end

    subgraph BackendCore ["StadiumX Modular Monolith (Java 21 / Spring Boot 3.x)"]
        SecurityFilter["Firebase Token Verification Filter (Spring Security)"]
        
        subgraph BusinessModules ["Domain Business Modules"]
            ModIdentity["Identity & Users"]
            ModStadiums["Stadiums & Venues"]
            ModMatches["Matches & Events"]
            ModTicketing["Ticketing & Seating"]
            ModBookings["Bookings & Payments"]
            ModNav["PostGIS Spatial Navigation"]
            ModIncident["Incidents & Dispatch"]
            ModRealtime["WebSocket STOMP Broker"]
        end
    end

    subgraph DataStorage ["Data & Cache Infrastructure"]
        Postgres[(PostgreSQL 16 + PostGIS 3.4)]
        RedisCache[(Redis 7.2 Cluster - Locks & PubSub)]
        S3Storage[(AWS S3 Bucket - 3D Models & Assets)]
    end

    subgraph ExternalServices ["External Systems"]
        RazorpayGateway["Razorpay Payment Gateway"]
        WeatherRadar["Live Match Weather / Radar Telemetry"]
    end

    %% Client Interactions
    WebBrowser -->|1. Sign-In / Phone OTP| FirebaseAuth
    FirebaseAuth -->> WebBrowser|2. Mint Firebase ID Token (JWT)|
    WebBrowser -->|3. REST API with Bearer Token| APIGW
    CommandPortal -->|4. WebSocket STOMP| APIGW
    ThreeCanvas -->|5. Fetch 3D GLB Model| CDN
    CDN --> S3Storage

    %% Edge to Backend
    APIGW --> SecurityFilter
    SecurityFilter --> BusinessModules

    %% Backend to Data
    BusinessModules --> Postgres
    BusinessModules --> RedisCache
    ModBookings --> RazorpayGateway
    ModRealtime --> RedisCache
    ModIncident --> FCM
```

---

## 4. Authentication & Security Flow

Firebase Authentication serves as the external Identity Provider (IdP), handling multi-factor authentication, phone OTP (critical for Indian sports fans), and social sign-in. Spring Security acts as the stateless Policy Enforcement Point (PEP).

```mermaid
sequenceDiagram
    autonumber
    actor Fan as Cricket Fan / Operator
    participant Client as React 19 Frontend
    participant Firebase as Firebase Authentication
    participant SpringSec as Spring Security (FirebaseTokenFilter)
    participant UserMod as User Business Module
    participant DB as PostgreSQL (users table)

    Fan->>Client: Enter Phone Number / Credentials
    Client->>Firebase: Authenticate (Phone OTP / OAuth)
    Firebase-->>Client: Returns Firebase ID Token (JWT containing uid, phone, email)
    
    Note over Client,SpringSec: Client attaches Bearer Token in Authorization header
    Client->>SpringSec: GET /api/v1/bookings (Authorization: Bearer <ID_TOKEN>)
    
    SpringSec->>SpringSec: Cryptographically verify token signature against Google Public Keys (JWKS cache)
    alt Token Invalid or Expired
        SpringSec-->>Client: 401 Unauthorized (Error Envelope: INVALID_AUTH_TOKEN)
    else Token Signature Valid
        SpringSec->>UserMod: Extract Firebase UID & Claims
        UserMod->>DB: Query User Profile & Assigned Roles by Firebase UID
        alt First-Time User (Just-in-Time Provisioning)
            UserMod->>DB: INSERT INTO users (firebase_uid, role, status) VALUES (...)
        end
        DB-->>UserMod: User Entity (id, role: FAN / STAFF / INCIDENT_RESPONDER / ADMIN)
        UserMod-->>SpringSec: Build SecurityContext (Principal: UserDetails, Authorities: [ROLE_...])
        SpringSec->>Client: Forward Request to API Controller -> Return 200 OK Response
    end
```

### Security & Invariant Guarantees
1. **Zero Trust Gateway:** Every incoming HTTP/WebSocket request to the Java backend undergoes signature validation against Google's rotating public X.509 certs (cached locally in memory with TTL matching Google's `Cache-Control`).
2. **Role-Based Access Control (RBAC):** Roles (`ROLE_FAN`, `ROLE_STAFF`, `ROLE_COMMAND_ADMIN`, `ROLE_DISPATCHER`) are managed in PostgreSQL and populated into the Spring Security Context, preventing client-side role tampering.
3. **No Service Account Key in Client:** The frontend contains only public Firebase client configs; privileged admin actions run exclusively through the Spring Boot backend utilizing service accounts stored in enterprise environment variables.

---

## 5. Data Storage Strategy

| Data Type | Target Storage | Storage Engine Details | Rationale |
| :--- | :--- | :--- | :--- |
| **Relational & Transactional** | PostgreSQL 16 | ACID Tables, Foreign Keys, CHECK constraints | Match details, seat classifications, bookings, payments, and ticket audit trails must have strict transactional consistency to prevent double-booking. |
| **Geospatial & Topologies** | PostgreSQL + PostGIS | `geometry(PointZ, 4326)`, `geometry(PolygonZ, 4326)` | Multi-level stadium geometries, entry gate coordinates, facility waypoints, and 3D walkable navigation edges. |
| **High-Speed Cache** | Redis 7.2 | In-memory key-value with TTL | Stadium metadata, seat catalog cache, and rate-limit buckets. |
| **Atomic Seat Locks** | Redis 7.2 | Lua scripts / `SETNX` with 10m TTL | Prevents database row locking contention when 50,000 users attempt to checkout identical seats simultaneously. |
| **Pub/Sub Broker** | Redis 7.2 | Redis Streams & Pub/Sub Channels | Backplane for WebSocket nodes to broadcast real-time telemetry across distributed instances. |
| **3D Assets & Meshes** | AWS S3 + CloudFront | S3 Standard / Glacier for historical models | High-capacity storage for optimized `.glb` models, bin files, and high-resolution PBR textures. |
| **Real-Time Client Fallback**| Firebase Firestore | NoSQL Collections | Maintained for legacy client state synchronization during progressive migration without breaking existing web clients. |

---

## 6. 3D Asset Delivery Strategy

Large-scale cricket stadium digital twins represent significant polygon and texture payloads. To ensure instantaneous loading on mobile devices in low-bandwidth stadium conditions, the pipeline enforces strict asset optimization.

```mermaid
flowchart LR
    Blender["1. 3D CAD / Blender Model (High-Poly Stadium)"] --> Export["2. Export glTF 2.0 Binary (.glb)"]
    Export --> Draco["3. Draco Geometry Compression (10:1 ratio)"]
    Draco --> KTX2["4. Basis Universal Texture Compression (KTX2 / BC7 / ASTC)"]
    KTX2 --> S3["5. Upload to AWS S3 Bucket with Immutable Semantic Tagging"]
    S3 --> CloudFront["6. Amazon CloudFront CDN (Global Edge Caching & Brotli)"]
    CloudFront --> R3F["7. React Three Fiber Viewport (useGLTF Hook with DRACOLoader)"]
```

### Optimization Standards
* **Hierarchical Level of Detail (LOD):**
  * `LOD 0 (Macro View)`: Outer shell, pitch, general stand silhouettes, floodlight towers (< 50,000 polygons, ~2.5 MB).
  * `LOD 1 (Section View)`: Selected stand, tier ramps, entry tunnels, concessions (< 200,000 polygons, ~8 MB).
  * `LOD 2 (Micro View)`: Specific seat row, seat armrest, cup holder, individual pitch sightline (< 15,000 polygons dynamically streamed).
* **Mesh Instancing:** Stadium seats are not duplicated meshes; a single seat prototype mesh is rendered 100,000 times using Three.js `InstancedMesh` with spatial matrix transforms loaded from a compact binary buffer.
* **HTTP Range Requests & Draco Decoders:** Models stream asynchronously via Web Workers to prevent frame drops in the React 19 main thread.

---

## 7. Real-Time Communication Strategy

Cricket matches generate bursty real-time operational events. StadiumX utilizes a dual-path communication topology:

```mermaid
flowchart TD
    subgraph EventSources ["Operational Event Producers"]
        Turnstiles["Smart Gate Turnstiles (Entry Validations)"]
        Sensors["Crowd Density Heat Sensors"]
        IncidentDispatch["Command Center Operators"]
        MatchScore["Live Match State / Inning Change"]
    end

    subgraph CoreEngine ["Spring Boot Real-Time Engine"]
        EventBus["Spring ApplicationEventPublisher"]
        RedisPubSub["Redis Pub/Sub & Stream Backplane"]
        STOMPBroker["Spring WebSocket In-Memory STOMP Broker"]
        FCMPusher["FCM Push Delivery Service"]
    end

    subgraph ClientConsumers ["Real-Time Consumers"]
        AdminDashboard["Zenith Command Console (WebSockets)"]
        FanApp["Fan Mobile Web (WebSocket + FCM Alerts)"]
        StaffScanners["Staff Handheld Scanners (Low-Latency Push)"]
    end

    Turnstiles --> EventBus
    Sensors --> EventBus
    IncidentDispatch --> EventBus
    MatchScore --> EventBus

    EventBus --> RedisPubSub
    RedisPubSub --> STOMPBroker
    EventBus --> FCMPusher

    STOMPBroker -->|/topic/stadium/{id}/crowd-density| AdminDashboard
    STOMPBroker -->|/topic/match/{id}/incidents| AdminDashboard
    STOMPBroker -->|/user/queue/ticket-validation| StaffScanners
    STOMPBroker -->|/topic/group/{id}/locations| FanApp
    FCMPusher -->|High-Priority Push Notification| FanApp
```

* **Spring WebSocket (STOMP over SockJS):** For active in-session users (incident dispatch, active navigation, group location sharing, turnstile throughput radar).
* **Redis Pub/Sub Cluster:** Allows multiple horizontally scaled Spring Boot instances to deliver WebSocket messages across instances without sticky sessions.
* **Firebase Cloud Messaging (FCM):** For out-of-app alerts (weather interruptions, gate change announcements, emergency evacuation orders).

---

## 8. Deployment Strategy

StadiumX employs a containerized, cloud-agnostic deployment architecture using Docker and blue/green rolling deployments.

### Multi-Stage Production Docker Packaging
* **Stage 1 (Maven Builder):** Java 21 Eclipse Temurin JDK, compiling code, running architectural unit tests, generating optimized layered JARs via Spring Boot `layertools`.
* **Stage 2 (Runtime Image):** Distroless or Alpine Temurin 21 JRE, non-root user execution, memory limits optimized for container cgroups (`-XX:+UseZGC -XX:MaxRAMPercentage=75.0`).
* **Flyway Migration Isolation:** Flyway migrations run as an init container or pre-startup pipeline step before the Spring Boot application container starts traffic routing, guaranteeing schema compatibility.

### Zero-Downtime Blue/Green Rollout Topology
1. NGINX / Cloud Ingress directs production traffic to the active `Green` container cluster.
2. New revisions deploy to the idle `Blue` cluster with Flyway backward-compatible schema migrations (`expand-and-contract` database pattern).
3. Automated synthetic health checks (`/actuator/health/readiness`, PostGIS spatial query validation, Redis ping) verify `Blue`.
4. Ingress flips traffic to `Blue` with zero dropped HTTP connections or WebSocket reconnect cascades.
