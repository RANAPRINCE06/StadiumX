# StadiumX Enterprise Implementation Roadmap

**Document Version:** 1.0.0  
**Status:** Approved Implementation Master Plan  
**Target Architecture:** Option A (Java 21 / Spring Boot 3.x Modular Monolith + PostGIS + R3F 3D Engine)  
**Author:** Principal Software Architect  

---

## 1. Roadmap Strategy & Phasing Principles

To transition StadiumX into an enterprise digital twin platform without breaking existing web functionality or inducing operational downtime, development is divided into **6 independently testable, gated phases**.

Each phase specifies:
1. **Prerequisites & Dependencies**
2. **Key Deliverables**
3. **Independent Verification & Acceptance Criteria**
4. **Rollback & Safety Mechanisms**

```mermaid
gantt
    title StadiumX Phased Implementation Roadmap
    dateFormat  YYYY-MM-DD
    section Phase 0
    Architecture & Design Gate (Current)           :done,    p0, 2026-11-25, 2026-11-26
    section Phase 1
    Core Foundation, DB & Security Scaffold       :active,  p1, 2026-11-27, 2026-12-15
    section Phase 2
    Venues, PostGIS Spatial Engine & Wayfinding   :         p2, 2026-12-16, 2027-01-08
    section Phase 3
    Cricket Matches, Seating & High-Velocity Bookings :    p3, 2027-01-09, 2027-02-01
    section Phase 4
    3D Digital Twin Engine & R3F Integration      :         p4, 2027-02-02, 2027-02-24
    section Phase 5
    Real-Time Command Center, Incidents & Telemetry:        p5, 2027-02-25, 2027-03-20
    section Phase 6
    End-to-End Hardening, Load Testing & Cutover  :         p6, 2027-03-21, 2027-04-15
```

---

## 2. Detailed Phase Specifications

### Phase 0: Architectural Alignment & Approval Gate (Current Phase)
* **Goal:** Formalize architectural definitions, data models, modular monolith boundaries, and 3D specifications.
* **Deliverables:**
  * Architecture specifications in `docs/architecture/`.
  * Open technical decisions identified and documented for stakeholder sign-off.
* **Acceptance Criteria:**
  * Zero code modifications to existing React/Express application.
  * Stakeholder approval of Option A and documentation.

---

### Phase 1: Core Foundation, Persistence & Security Scaffold
* **Dependencies:** Phase 0 sign-off; PostgreSQL 16 + PostGIS 3.4 and Redis instances available.
* **Key Deliverables:**
  1. Initialize Java 21 / Spring Boot 3.4 Maven modular monolith repository structure.
  2. Configure Flyway migration pipeline with baseline V1 schemas for `users`, `stadiums`, and `stadium_levels`.
  3. Implement `com.stadiumx.identity` with Spring Security `FirebaseAuthenticationFilter` validating Firebase ID Tokens.
  4. Implement `com.stadiumx.users` with automated JIT user profile provisioning.
  5. Enforce module boundaries via ArchUnit tests.
* **Acceptance Criteria:**
  * Valid Firebase token authenticated through Spring Security yields correct `SecurityContext` and user profile in PostgreSQL.
  * Invalid or expired tokens receive standard 401 Unauthorized envelopes.
  * ArchUnit rules pass with zero cross-module dependency violations.

---

### Phase 2: Venues, PostGIS Spatial Engine & Indoor Wayfinding
* **Dependencies:** Phase 1 complete.
* **Key Deliverables:**
  1. Flyway migrations for `stands`, `seating_blocks`, `gates`, `facilities`, `nav_nodes`, and `nav_edges`.
  2. Implement `com.stadiumx.venues` CRUD and spatial query endpoints.
  3. Implement `com.stadiumx.navigation` Dijkstra / A* routing engine over PostGIS 3D spatial graphs (`ST_DWithin`, `ST_Distance`).
  4. OpenAPI / Swagger documentation for all spatial endpoints.
* **Acceptance Criteria:**
  * Wayfinding endpoint returns valid 3D polyline route from any Gate to any Seating Block within $< 15\text{ ms}$.
  * Dynamic penalty weighting reroutes navigation away from blocked or congested edges.

---

### Phase 3: Cricket Matches, Seating Locks & Razorpay Bookings
* **Dependencies:** Phase 2 complete; Razorpay sandbox credentials.
* **Key Deliverables:**
  1. Implement `com.stadiumx.matches` fixture management and collision detection engine.
  2. Implement `com.stadiumx.seating` high-concurrency Redis seat lock manager (`SETNX` with 10m TTL).
  3. Implement `com.stadiumx.bookings` checkout saga.
  4. Implement `com.stadiumx.payments` with Razorpay order generation and webhook signature verification.
  5. Implement `com.stadiumx.ticketing` HMAC-SHA256 QR code issuance and gate verification endpoint.
* **Acceptance Criteria:**
  * Concurrent checkout test: 1,000 simulated threads attempting to book the same seat results in exactly 1 confirmed booking and 999 lock conflicts (zero double-bookings).
  * Razorpay webhook signature verification accurately confirms booking and issues digital ticket.
  * Turnstile scan transitions ticket status from `VALID` to `SCANNED_IN` and prevents duplicate entry (anti-passback).

---

### Phase 4: 3D Digital Twin Engine & React Three Fiber Viewport
* **Dependencies:** Phase 2 and 3 complete; AWS S3 bucket and CloudFront CDN configured.
* **Key Deliverables:**
  1. Build Blender glTF/GLB export script enforcing StadiumX naming conventions.
  2. Create automated Draco compression and KTX2 texture processing pipeline.
  3. Develop `<StadiumCanvas />` and `<InstancedSeatManager />` in React 19 using React Three Fiber.
  4. Connect 3D viewport to Spring Boot binary matrix transform API.
  5. Implement animated 3D navigation spline visualizer.
* **Acceptance Criteria:**
  * 3D stadium renders at $\ge 60\text{ FPS}$ on desktop and modern mobile devices.
  * Stand selection smoothly flies camera to seating section and renders interactive seat instances.
  * 3D wayfinding path renders accurate 3D tube from assigned gate to target seat.

---

### Phase 5: Real-Time Command Center, Incidents & Operations
* **Dependencies:** Phase 3 and 4 complete; Redis Pub/Sub cluster operational.
* **Key Deliverables:**
  1. Configure Spring WebSocket (STOMP over SockJS) backed by Redis Pub/Sub backplane.
  2. Implement `com.stadiumx.incidents` reporting, triage, and automated responder dispatch.
  3. Implement `com.stadiumx.groups` fan peer-to-peer location sharing with Redis GEO indexing.
  4. Implement `com.stadiumx.notifications` FCM push delivery service.
  5. Connect Zenith Command Center dashboard to live STOMP telemetry topics.
* **Acceptance Criteria:**
  * Incident reported via API appears on Zenith Command Center radar in $< 100\text{ ms}$.
  * Closest available response team is calculated and dispatched automatically.
  * Group location updates stream smoothly to peers without exceeding Redis memory limits.

---

### Phase 6: End-to-End Hardening, Load Testing & Production Cutover
* **Dependencies:** Phases 1–5 complete.
* **Key Deliverables:**
  1. Distributed load testing with Gatling: Simulate 50,000 concurrent fans during ticket drops and gate entry bursts.
  2. Security audit: Penetration testing against API endpoints, HMAC signatures, and rate limiters.
  3. Docker multi-stage build optimization and CI/CD automated deployment pipelines.
  4. Blue/Green production deployment cutover with zero downtime.
* **Acceptance Criteria:**
  * System sustains 10,000 HTTP RPS and 50,000 concurrent WebSocket connections with $p99 \text{ latency} < 100\text{ ms}$.
  * Zero data loss or transaction inconsistency under simulated node failure.
