# Indoor Navigation Engine Architecture

**StadiumX — Cricket-First Smart Stadium Ecosystem & 3D Digital Twin Platform**  
**Milestone 2.3: Indoor Navigation & Graph Routing Engine**  
**Date:** November 2026  
**Status:** Implemented & Verified

---

## 1. Executive Summary

The StadiumX Indoor Navigation Engine provides high-throughput, sub-millisecond pathfinding across complex, multi-level cricket stadiums. The initial reference deployment targets Narendra Modi Stadium, Ahmedabad—the world's largest cricket venue spanning 63 acres with a 132,000-seat capacity across multiple tiers, concentric concourses, 32 ramps, and intricate vertical transit infrastructure.

The navigation system is architected to decouple spatial persistence (PostgreSQL 16 + PostGIS 3.4) from real-time path computation (JGraphT 1.5.2 in-memory directed weighted graph). This provides sub-3ms routing times while strictly preserving data provenance quarantine, multi-level elevation continuity, accessibility compliance, and Three.js 3D digital twin visualization coordinates.

---

## 2. System Architecture & Modular Monolith Boundary

The `com.stadiumx.navigation` module operates as a dedicated domain module within the StadiumX Spring Boot 3.4 modular monolith, interacting with the `stadiums` module strictly through public APIs (`StadiumPublicService`, `CoordinateTransformationService`):

```mermaid
graph TD
    subgraph "Client Applications"
        Web[React 19 Fan App]
        Twin[Three.js 3D Digital Twin]
        StaffApp[Staff Operations Portal]
    end

    subgraph "com.stadiumx.navigation.web"
        NavController["NavigationController<br/>/api/v1/stadiums/{id}/navigation"]
    end

    subgraph "com.stadiumx.navigation.internal"
        NavService["NavigationPublicServiceImpl"]
        GraphProvider["NavigationGraphProvider<br/>(Concurrent Graph Cache)"]
        GraphBuilder["NavigationGraphBuilder"]
        WeightCalc["NavigationEdgeWeightCalculator"]
        AStar["AStarPathfinder<br/>(3D Euclidean Heuristic)"]
        Dijkstra["DijkstraPathfinder<br/>(Verification Baseline)"]
        TurnGen["TurnByTurnGenerator"]
    end

    subgraph "com.stadiumx.stadiums.api"
        StadiumPub["StadiumPublicService"]
        CoordTrans["CoordinateTransformationService"]
    end

    subgraph "Persistent Storage (PostgreSQL 16 + PostGIS)"
        NodesTable[(navigation_nodes)]
        EdgesTable[(navigation_edges)]
        SpatialRef[(spatial_coordinate_references)]
    end

    Web --> NavController
    Twin --> NavController
    StaffApp --> NavController

    NavController --> NavService
    NavService --> GraphProvider
    GraphProvider --> GraphBuilder
    GraphBuilder --> StadiumPub
    StadiumPub --> NodesTable
    StadiumPub --> EdgesTable

    NavService --> AStar
    NavService --> Dijkstra
    AStar --> WeightCalc
    Dijkstra --> WeightCalc

    NavService --> TurnGen
    NavService --> CoordTrans
    CoordTrans --> SpatialRef
```

---

## 3. In-Memory Graph Modeling (JGraphT 1.5.2)

### 3.1 Directed Graph Representation
The navigation topology is modeled as a `SimpleDirectedWeightedGraph<UUID, NavigationDirectedEdge>`:
- **Vertices (`UUID`):** Unique identifiers referencing `navigation_nodes`.
- **Edges (`NavigationDirectedEdge`):** Directed connections holding metric distance, travel mode, accessibility attributes, and structural edge type (`WALKWAY`, `STAIRS`, `ELEVATOR`, `RAMP`, `ESCALATOR`).
- **Bidirectionality:** Bidirectional corridors are decomposed into twin directed edges $(u \rightarrow v)$ and $(v \rightarrow u)$. This asymmetry is vital: stair ascents and descents incur different biomechanical impedance weights.

### 3.2 Dynamic Weight Adapter (`AsWeightedGraph`)
To prevent concurrent race conditions across simultaneous requests with varying user preferences (e.g., standard pedestrian vs wheelchair user), the base graph topology is immutable and shared. Request-specific impedance weights are calculated dynamically on-the-fly using `org.jgrapht.graph.AsWeightedGraph`:

```java
Graph<UUID, NavigationDirectedEdge> weightedView = new AsWeightedGraph<>(
    navigationGraph.getGraph(),
    edge -> weightCalculator.calculateWeight(edge, navigationGraph.getNodeMap(), preferences),
    false,
    false
);
```

---

## 4. Multi-Level Transitions & Digital Twin Integration

### 4.1 Vertical Elevation Continuity
Stadiums feature stacked spatial levels (Ground, Lower Concourse, Club Level, Upper Concourse, Skyboxes). Every navigation node carries explicit metric coordinates $(x_{local}, y_{local}, z_{elevation})$:
- Horizontal corridors connect nodes at identical elevations.
- Ramps connect nodes with mild gradients ($\le 8\%$).
- Staircases and elevators span disparate levels with vertical offsets ($\Delta z$).

### 4.2 Three.js 3D Coordinate Mapping
Every node along the computed route is transformed into Three.js scene coordinates $(x_{three}, y_{three}, z_{three})$ via `CoordinateTransformationService`:
$$\begin{aligned}
x_{three} &= x_{local} \\
y_{three} &= z_{elevation} \quad \text{(Three.js Y-up convention)} \\
z_{three} &= -y_{local}
\end{aligned}$$
This enables the 3D Digital Twin frontend to render 3D glowing path ribbons, animated waypoints, and multi-level camera transitions with zero client-side coordinate ambiguity.

---

## 5. Turn-by-Turn Guidance Engine

The `TurnByTurnGenerator` translates topological node sequences into natural, context-aware navigational guidance:
1. **Departure Instruction:** "Depart from Gate 1 on Ground Level".
2. **Angular Turn Calculation:** Uses the relative heading differential $\Delta\theta = \theta_2 - \theta_1$ across consecutive vector segments:
   - $|\Delta\theta| < 25^\circ$: `STRAIGHT`
   - $25^\circ \le \Delta\theta < 65^\circ$: `SLIGHT_RIGHT`
   - $65^\circ \le \Delta\theta < 125^\circ$: `TURN_RIGHT`
   - $\Delta\theta \ge 125^\circ$: `SHARP_RIGHT`
   - Negative counterparts for left turns.
3. **Vertical Transition Prompts:**
   - Stair climbing: "Climb stairs from Ground Level to Level 1 Concourse towards STAIR-102"
   - Stair descending: "Descend stairs from Club Level to Concourse"
   - Elevator: "Take elevator to Level 2 Club Concourse towards ELEV-201"
   - Ramp: "Take access ramp for 45m towards RAMP-N-01"
4. **Arrival Instruction:** "Arrive at destination: SEC-D-BAY (SECTOR_PORTAL) on Level 1 Concourse".
