# StadiumX Modular Monolith Backend Architecture

**Document Version:** 1.0.0  
**Status:** Approved Architectural Blueprint  
**Runtime:** Java 21 LTS | Framework: Spring Boot 3.4.x  
**Author:** Principal Software Architect  
**Architecture Pattern:** Domain-Driven Modular Monolith (Clean / Hexagonal Architecture per Module)  

---

## 1. Architectural Philosophy & Modularity Rules

StadiumX is structured as a **Modular Monolith**. It avoids the operational complexity, distributed transaction pitfalls (two-phase commit / saga orchestration overhead), and network latency penalties of microservices while enforcing strict domain separation and boundaries at compile time.

```mermaid
graph TD
    Client["Clients (Web / Admin / Mobile Scanners)"] --> Ingress["Spring Security & REST / STOMP Ingress"]
    
    subgraph MonolithCore ["StadiumX Modular Monolith Core (Spring Boot 3.x)"]
        direction TB
        
        subgraph CoreDomains ["Core Foundation Domains"]
            M1["1. Identity Module"]
            M2["2. Users Module"]
            M3["3. Stadiums Module"]
            M4["4. Venues Module"]
        end
        
        subgraph OperationsDomains ["Cricket Match & Commerce Domains"]
            M5["5. Matches Module"]
            M9["9. Seating Module"]
            M7["7. Bookings Module"]
            M8["8. Payments Module"]
            M6["6. Ticketing Module"]
        end
        
        subgraph SpatialRealtimeDomains ["Geospatial, Safety & Telemetry Domains"]
            M10["10. Navigation Module (PostGIS)"]
            M11["11. Groups Module"]
            M12["12. Incidents Module"]
            M13["13. Response Teams Module"]
            M14["14. Notifications Module"]
            M15["15. Analytics Module"]
        end
        
        CoreDomains --> OperationsDomains
        OperationsDomains --> SpatialRealtimeDomains
    end
    
    MonolithCore --> Postgres[(PostgreSQL + PostGIS)]
    MonolithCore --> Redis[(Redis Cluster)]
    MonolithCore --> ExternalIntegrations["Razorpay / FCM / S3"]
```

### 1.1 Strict Boundary Rules & Invariants
1. **Module Independence:** Each module resides in its own isolated Java package (`com.stadiumx.<module>`).
2. **Explicit Public APIs:** A module may only expose interfaces and DTOs located within its `api` subpackage (`com.stadiumx.<module>.api`). All internal domain models, JPA entities, repositories, and private services are package-private (`internal`) and forbidden from direct access by other modules.
3. **No Cross-Module Database Joins:** Hibernate entities from Module A must never directly `@OneToMany` or `@ManyToOne` reference entities in Module B. Associations across module boundaries are maintained strictly by ID reference (e.g., `UUID stadiumId`).
4. **Asynchronous Decoupling via Domain Events:** Inter-module communication for side-effects (e.g., Booking confirmed $\rightarrow$ Generate Ticket $\rightarrow$ Send Push Notification) must be decoupled using asynchronous Spring Domain Events (`ApplicationEventPublisher` with `@TransactionalEventListener`).
5. **Architectural Verification:** Module boundaries are strictly enforced via **ArchUnit** tests in continuous integration to prevent boundary leakage.

---

## 2. Standardized Internal Module Structure

Each module implements Hexagonal / Clean Architecture:

```
com.stadiumx.<module>/
├── api/                             # Public API exposed to other modules & controllers
│   ├── dto/                         # Immutable Java 21 Records (Request/Response DTOs)
│   ├── events/                      # Public Domain Events published by this module
│   └── <Module>PublicService.java   # Public Interface for synchronous query/command invocation
├── web/                             # HTTP REST Controllers & WebSocket Endpoints
│   ├── <Module>Controller.java
│   └── request/response/            # Web-specific validation schemas
├── domain/                          # Pure business logic (No Spring/Hibernate dependencies)
│   ├── model/                       # Rich Domain Entities & Value Objects
│   └── service/                     # Pure Domain Services
├── infrastructure/                  # Framework & Persistence implementations
│   ├── persistence/                 # JPA Repositories, Spring Data Interfaces, Mappers
│   │   ├── entity/                  # Database Entities (@Entity)
│   │   └── <Module>JpaRepository.java
│   └── adapter/                     # Outbound adapters (External APIs, S3, etc.)
└── internal/                        # Internal business services implementing api interfaces
    └── <Module>ServiceImpl.java
```

---

## 3. Detailed Specification of the 15 Business Modules

### 1. Identity Module (`com.stadiumx.identity`)
* **Core Responsibilities:**
  * Validates external Firebase ID Tokens (JWT) using public key caches.
  * Establishes the Spring Security `AuthenticationToken` and `SecurityContext`.
  * Manages API Keys and service tokens for automated turnstiles and IoT scanners.
* **Key Invariants:** No unauthorized request ever passes the Identity security filter; tokens must be cryptographically valid and not expired.
* **Public Interface:**
  * `IdentityPublicService`: `Claims extractClaims(String bearerToken)`, `boolean validateServiceKey(String apiKey)`.
* **Events Published:** `UserAuthenticatedEvent`, `AuthenticationFailedEvent`.

---

### 2. Users Module (`com.stadiumx.users`)
* **Core Responsibilities:**
  * Manages user profile lifecycle (Fan, Staff, Incident Responder, Command Admin).
  * Performs Just-in-Time (JIT) provisioning when a new Firebase UID authenticates.
  * Maintains user preferences (favorite cricket team, accessibility requirements, dietary flags).
* **Key Invariants:** Every profile is uniquely bound to an immutable `firebase_uid`. Role escalation cannot be requested by users.
* **Public Interface:**
  * `UserPublicService`: `UserProfileDto getUserByFirebaseUid(String uid)`, `UserProfileDto getUserById(UUID userId)`, `void assignRole(UUID userId, UserRole role)`.
* **Events Published:** `UserProfileCreatedEvent`, `UserRoleUpdatedEvent`.

---

### 3. Stadiums Module (`com.stadiumx.stadiums`)
* **Core Responsibilities:**
  * Master catalog of cricket stadiums (e.g., Narendra Modi Stadium, Eden Gardens).
  * Physical structural hierarchy: Levels, Pavilions, Stands (North, South, East, West), Tiers, and Roof structures.
  * Links physical venues to AWS S3 3D digital twin assets (`.glb` manifest URLs, Draco compression metadata).
* **Key Invariants:** Stadium geographic centroid and boundary polygon must be a valid PostGIS `GEOMETRY(Polygon, 4326)`.
* **Public Interface:**
  * `StadiumPublicService`: `StadiumSummaryDto getStadium(UUID stadiumId)`, `Stadium3DManifestDto get3DManifest(UUID stadiumId)`.
* **Events Published:** `StadiumRegisteredEvent`, `StadiumModelUpdatedEvent`.

---

### 4. Venues Module (`com.stadiumx.venues`)
* **Core Responsibilities:**
  * Manages points of interest (POIs) within each stadium: Entry/Exit Gates, Turnstiles, First Aid Stations, Drinking Water, Restrooms, Merchandise Hubs, Concession Stands.
  * PostGIS spatial indexing of facilities with 3D elevations (Floor/Level identifier).
  * Live status tracking for gates and facilities (e.g., `GATE_4B_CONGESTED`, `RESTROOM_2F_MAINTENANCE`).
* **Public Interface:**
  * `VenuePublicService`: `List<FacilityDto> getFacilities(UUID stadiumId, FacilityType type)`, `GateDto getGateDetails(UUID gateId)`.
* **Events Published:** `GateStatusChangedEvent`, `FacilityStatusUpdatedEvent`.

---

### 5. Matches Module (`com.stadiumx.matches`)
* **Core Responsibilities:**
  * Schedules cricket fixtures (IPL matches, International Tests, ODIs, T20s).
  * Match lifecycle state machine: `SCHEDULED` $\rightarrow$ `GATES_OPEN` $\rightarrow$ `TOSS` $\rightarrow$ `IN_PROGRESS` $\rightarrow$ `INNINGS_BREAK` $\rightarrow$ `COMPLETED` $\rightarrow$ `ABANDONED`.
  * Scheduling collision detection engine ensuring no two matches or rehearsals occupy the same stadium simultaneously.
* **Key Invariants:** `startTime` must precede `endTime`; venue must not have overlapping bookings.
* **Public Interface:**
  * `MatchPublicService`: `MatchDetailsDto getMatch(UUID matchId)`, `MatchStatus getMatchStatus(UUID matchId)`.
* **Events Published:** `MatchScheduledEvent`, `MatchStatusChangedEvent`, `MatchGatesOpenedEvent`.

---

### 6. Ticketing Module (`com.stadiumx.ticketing`)
* **Core Responsibilities:**
  * Issues cryptographic digital tickets upon confirmed booking.
  * Generates anti-counterfeiting dynamic QR codes signed with rotating HMAC-SHA256 tokens and time-based rotating tokens (TOTP).
  * Verifies tickets at physical gates via staff handheld scanners and automated turnstiles.
  * Enforces anti-passback rules (once scanned for entry, a ticket cannot be re-used until exit is logged).
* **Key Invariants:** A ticket is unique to a match and seat. Gate entry status transitions monotonically (`VALID` $\rightarrow$ `SCANNED_IN` $\rightarrow$ `SCANNED_OUT` or `REVOKED`).
* **Public Interface:**
  * `TicketingPublicService`: `TicketDto issueTicket(IssueTicketCommand cmd)`, `GateVerificationResult verifyTicketAtGate(String qrPayload, UUID gateId)`.
* **Events Published:** `TicketIssuedEvent`, `TicketScannedAtGateEvent`, `TicketTamperDetectedEvent`.

---

### 7. Bookings Module (`com.stadiumx.bookings`)
* **Core Responsibilities:**
  * Orchestrates the ticket checkout saga.
  * Verifies temporary seat locks in Redis before creating a `Booking` record.
  * Transitions bookings through states: `PENDING` $\rightarrow$ `PAYMENT_PROCESSING` $\rightarrow$ `CONFIRMED` $\rightarrow$ `EXPIRED` $\rightarrow$ `REFUNDED`.
  * Enforces cart limits (maximum 6 tickets per cricket fan per IPL match).
* **Key Invariants:** Total booking amount must equal sum of seat prices plus taxes/convenience fee.
* **Public Interface:**
  * `BookingPublicService`: `BookingDto createBooking(CreateBookingCommand cmd)`, `BookingDto getBooking(UUID bookingId)`.
* **Events Published:** `BookingCreatedEvent`, `BookingConfirmedEvent`, `BookingCancelledEvent`.

---

### 8. Payments Module (`com.stadiumx.payments`)
* **Core Responsibilities:**
  * Integrates Razorpay orders, payments, refunds, and webhooks.
  * Generates Razorpay Order ID and signs checkout payloads.
  * Verifies Razorpay HMAC-SHA256 signatures on payment success webhooks.
  * Idempotent processing of webhook deliveries to prevent duplicate credit/ticket issuance.
* **Key Invariants:** Webhook verification must occur before any payment status is marked `PAID`.
* **Public Interface:**
  * `PaymentPublicService`: `PaymentOrderDto initializePayment(UUID bookingId, BigDecimal amount, String currency)`, `PaymentResultDto processWebhook(String payload, String signature)`.
* **Events Published:** `PaymentCapturedEvent`, `PaymentFailedEvent`, `RefundProcessedEvent`.

---

### 9. Seating Module (`com.stadiumx.seating`)
* **Core Responsibilities:**
  * Spatial seat inventory management: Stands, Blocks, Rows, Seat Numbers.
  * Tier classification (VIP Box, Corporate Lounge, Pavilion Stand, Club House, General Stand).
  * High-concurrency seat locking engine using Redis TTL keys (`seat_lock:{matchId}:{seatId}`) with 10-minute expirations.
  * Prevents double-booking race conditions during major match ticket drops.
* **Public Interface:**
  * `SeatingPublicService`: `SeatLockResult acquireLock(UUID matchId, List<UUID> seatIds, UUID userId)`, `void releaseLock(UUID matchId, List<UUID> seatIds, UUID userId)`, `List<SeatAvailabilityDto> getAvailableSeats(UUID matchId, UUID standId)`.
* **Events Published:** `SeatLockedEvent`, `SeatLockExpiredEvent`, `SeatBookedEvent`.

---

### 10. Navigation Module (`com.stadiumx.navigation`)
* **Core Responsibilities:**
  * Indoor and outdoor pedestrian wayfinding across complex multi-tiered cricket stadiums.
  * Topological routing graph stored in PostGIS (`stadium_nav_nodes`, `stadium_nav_edges`).
  * Calculates shortest, accessible, and crowd-optimized paths using Dijkstra / A* routing algorithms (via `pgRouting` or in-memory JGraphT).
  * Dynamic edge weighting: If Gate 3 or Stairwell B is congested or under an incident cordon, edges are penalized or disabled.
* **Public Interface:**
  * `NavigationPublicService`: `NavigationRouteDto calculateRoute(UUID stadiumId, NavigationRequest request)`.
* **Events Published:** `RouteCalculatedEvent`, `NavigationGraphEdgeModifiedEvent`.

---

### 11. Groups Module (`com.stadiumx.groups`)
* **Core Responsibilities:**
  * "Find My Family / Tribe" peer-to-peer location sharing during crowded cricket matches.
  * Ephemeral group sessions with invite codes.
  * Fan location updates stored in Redis with geospatial geo-indexing (`GEOADD`) and broadcasted via WebSocket STOMP.
* **Key Invariants:** Group session expires 4 hours after match completion; location broadcasts are strictly opt-in.
* **Public Interface:**
  * `GroupPublicService`: `GroupSessionDto createGroup(UUID hostUserId, UUID matchId)`, `void joinGroup(String inviteCode, UUID userId)`.
* **Events Published:** `GroupCreatedEvent`, `MemberLocationUpdatedEvent`.

---

### 12. Incidents Module (`com.stadiumx.incidents`)
* **Core Responsibilities:**
  * Zenith Command Center safety and emergency incident management.
  * Incident reporting (Fan SOS, Crowd Crush risk, Medical Emergency, Fire, Pitch Invasion, Structural hazard).
  * Priority triage (`LOW`, `MEDIUM`, `HIGH`, `CRITICAL`), geotagging at specific stadium coordinates, and status tracking.
* **Public Interface:**
  * `IncidentPublicService`: `IncidentDto reportIncident(ReportIncidentCommand cmd)`, `void updateIncidentStatus(UUID incidentId, IncidentStatus status)`.
* **Events Published:** `IncidentReportedEvent`, `IncidentEscalatedEvent`, `IncidentResolvedEvent`.

---

### 13. Response Teams Module (`com.stadiumx.response_teams`)
* **Core Responsibilities:**
  * Manages stadium personnel on the ground: Medical First Responders, Police / Security Cordons, Fire Safety, Crowd Marshals.
  * Real-time GPS/indoor location tracking of staff.
  * Automated dispatch algorithm: Matches the closest available response team to high-priority incidents based on PostGIS distance.
* **Public Interface:**
  * `ResponseTeamPublicService`: `void dispatchTeam(UUID incidentId, UUID teamId)`, `List<ResponseTeamDto> getAvailableTeams(UUID stadiumId)`.
* **Events Published:** `TeamDispatchedEvent`, `TeamArrivedAtSceneEvent`.

---

### 14. Notifications Module (`com.stadiumx.notifications`)
* **Core Responsibilities:**
  * Unified dispatch engine for alerts and communications.
  * Multichannel delivery: Firebase Cloud Messaging (FCM) mobile push, SMS alerts for critical stadium announcements, in-app WebSocket broadcasts.
  * Emergency stadium-wide broadcast alerts with override priority.
* **Public Interface:**
  * `NotificationPublicService`: `void sendPush(UUID userId, PushNotificationMessage msg)`, `void broadcastEmergency(UUID stadiumId, EmergencyBroadcastDto alert)`.
* **Events Published:** `NotificationDispatchedEvent`.

---

### 15. Analytics Module (`com.stadiumx.analytics`)
* **Core Responsibilities:**
  * Real-time stadium operational telemetry and post-match business intelligence.
  * Turnstile ingress velocity (scans per minute per gate), crowd density heatmaps.
  * Revenue attribution per stand, food/beverage consumption metrics, incident resolution SLA metrics.
* **Public Interface:**
  * `AnalyticsPublicService`: `StadiumOccupancyTelemetryDto getRealTimeOccupancy(UUID matchId)`, `TurnstileVelocityDto getGateVelocities(UUID matchId)`.
* **Events Published:** `TelemetrySnapshotCalculatedEvent`.

---

## 4. Inter-Module Event Decoupling & Workflow Example

The checkout-to-admission flow illustrates how domain events ensure zero direct coupling between `Bookings`, `Payments`, `Ticketing`, and `Notifications`:

```mermaid
sequenceDiagram
    autonumber
    participant PayMod as Payments Module
    participant EventBus as Spring Domain Event Bus
    participant BookMod as Bookings Module
    participant TktMod as Ticketing Module
    participant NotifMod as Notifications Module
    participant NavMod as Navigation Module

    PayMod->>PayMod: Capture Razorpay Webhook -> Payment SUCCESS
    PayMod->>EventBus: Publish PaymentCapturedEvent (bookingId, amount, paymentId)
    
    par Asynchronous Event Listeners (@TransactionalEventListener)
        EventBus->>BookMod: onPaymentCaptured -> Update Booking Status = CONFIRMED
        EventBus->>TktMod: onPaymentCaptured -> Generate Cryptographic Tickets (HMAC-SHA256 QR)
        TktMod->>EventBus: Publish TicketIssuedEvent (ticketId, userId, seatId, gateId)
    end

    par Downstream Event Consumption
        EventBus->>NotifMod: onTicketIssued -> Send FCM Push: "Your Ticket is Ready!"
        EventBus->>NavMod: onTicketIssued -> Pre-calculate Route from Gate to Seat
    end
```
