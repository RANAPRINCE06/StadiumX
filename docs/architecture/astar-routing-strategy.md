# A* Routing Strategy, Cost Semantics & Optimality Proof

**StadiumX — Cricket-First Smart Stadium Ecosystem & 3D Digital Twin Platform**  
**Milestone 2.3 / 2.3.1: Indoor Navigation & Graph Routing Engine (Hardened)**  
**Date:** December 2026  
**Status:** Implemented & Mathematically Verified

---

## 1. Cost Unit & Edge Weight Semantics

Edge weights represent **effective generalized-distance cost in meters**, combining physical edge length (`baseDistanceMeters`), vertical climb/descent effort, congestion multiplier, and elevator wait-time equivalents.

Let $d_{base} = \max(0.01, \text{edge.baseDistanceMeters})$, $\Delta z = z_{target} - z_{source}$, and congestion factor $c = 1.25$ if `traversalStatus == CONGESTED` else $1.0$:

| Edge Type | Preference / Condition | Edge Weight Formula $w(e)$ | Lower Bound |
| :--- | :--- | :--- | :--- |
| **`WALKWAY`** | Default / Any permitted mode | $c \cdot d_{base}$ | $\ge d_{base}$ |
| **`RAMP`** | Any permitted mode | $c \cdot 1.05 \cdot d_{base}$ | $\ge 1.05 \cdot d_{base}$ |
| **`ESCALATOR`** | Walk / Staff / Emergency | $c \cdot 1.0 \cdot d_{base}$ | $\ge d_{base}$ |
| **`ELEVATOR`** | Standard (`!preferElevator && !WHEELCHAIR`) | $c \cdot (d_{base} + 25.0)$ | $> d_{base}$ |
| **`ELEVATOR`** | `preferElevator` / `WHEELCHAIR` / `accessibleOnly` | $c \cdot (d_{base} + 6.0)$ | $> d_{base}$ |
| **`STAIRS`** | `avoidStairs = true` (non-wheelchair) | $c \cdot (20.0 \cdot d_{base} + 100.0)$ | $> d_{base}$ |
| **`STAIRS`** | Ascending ($\Delta z > 0$) | $c \cdot (1.5 \cdot d_{base} + 2.0 \cdot \Delta z)$ | $\ge 1.5 \cdot d_{base}$ |
| **`STAIRS`** | Descending ($\Delta z < 0$) | $c \cdot (1.1 \cdot d_{base} + 0.5 \cdot \|\Delta z\|)$ | $\ge 1.1 \cdot d_{base}$ |
| **`STAIRS`** | Level ($\Delta z = 0$) | $c \cdot 1.3 \cdot d_{base}$ | $\ge 1.3 \cdot d_{base}$ |

> [!IMPORTANT]
> **Hardening Fix (Milestone 2.3.1):** In Milestone 2.3, `ESCALATOR` used $0.7 \cdot d_{base}$ and `ELEVATOR` (`preferElevator`) used $0.8 \cdot d_{base} + 6.0$, both of which violated A* admissibility whenever edges were longer than $0$ or $30\text{ m}$ respectively. Setting both multipliers to $1.0$ ensures **$w(e) \ge d_{base}(e)$ for every traversable edge across all supported modes**, while escalators ($1.0 \cdot d_{base}$) remain strictly preferred over stairs ($\ge 1.1 \cdot d_{base} + 0.5|\Delta z|$).

---

## 2. 3D Euclidean Heuristic & Formal Proof

The heuristic (`AdmissibleEuclideanHeuristic`) is defined as the straight-line 3D Euclidean distance in stadium-local metric coordinates:
$$h(u, v_{goal}) = \|p_{goal} - p_u\|_2 = \sqrt{(x_{goal} - x_u)^2 + (y_{goal} - y_u)^2 + (z_{goal} - z_u)^2}$$

### Precondition Checked Per Graph Snapshot
At snapshot build time, `NavigationGraph.verifyEuclideanLowerBound(...)` checks every edge $e = (u, v)$ in the graph:
1. Both $u$ and $v$ have non-null $(x, y, z)$ coordinates.
2. $d_{base}(e) + 10^{-9} \ge \|p_v - p_u\|_2$.

### Proof of Consistency (Monotonicity) & Admissibility
When the snapshot precondition holds (`isEuclideanHeuristicAdmissible() == true`):
1. For every traversable edge $e = (u, v)$ filtered by `NavigationTraversalPolicy`, `NavigationEdgeWeightCalculator` guarantees:
   $$w(u, v) \ge d_{base}(u, v) \ge \|p_v - p_u\|_2$$
2. By the triangle inequality in Euclidean space $\mathbb{R}^3$:
   $$\|p_{goal} - p_u\|_2 \le \|p_v - p_u\|_2 + \|p_{goal} - p_v\|_2$$
3. Substituting $h$ and $w(u, v)$ yields:
   $$h(u, v_{goal}) \le w(u, v) + h(v, v_{goal})$$
   which establishes **consistency (monotonicity)** across every traversable edge, including asymmetric stairs, elevators, ramps, escalators, and staff/emergency corridors.
4. Consistency and $h(v_{goal}, v_{goal}) = 0$ immediately imply **admissibility**:
   $$h(u, v_{goal}) \le d^*(u, v_{goal}) \quad \forall u \in V$$

---

## 3. Automatic Zero-Heuristic / Dijkstra Fallback Strategy

If a venue graph contains **any** edge where `baseDistanceMeters < dist3D(u, v)` (e.g., compressed effective-time elevator links, rounded database measurements below Euclidean distance, or nodes with missing coordinates):
- `navigationGraph.isEuclideanHeuristicAdmissible()` returns `false`.
- `AStarPathfinder` automatically substitutes the zero heuristic $h(u, v_{goal}) = 0.0$ (mathematically equivalent to Dijkstra), increments `stadiumx.navigation.pathfinding.dijkstra_fallbacks`, logs a structured warning, and reports `RoutingAlgorithm.DIJKSTRA` in `RouteResponse`.
- Callers can also explicitly request `RoutingAlgorithm.DIJKSTRA` in `RoutePreferences`.

---

## 4. Verified Properties & Test Coverage
All claims above are verified directly in `NavigationMathematicalCorrectnessTest` against `DijkstraPathfinder` across:
- Pure vertical ascent and descent.
- Parallel `STAIRS`, `ELEVATOR`, `ESCALATOR`, and `RAMP` alternatives across all travel modes.
- Asymmetric one-way corridors and `STAFF_ONLY` shortcuts.
- Mixed/compressed distance edges triggering Dijkstra fallback (`usedDijkstraFallback() == true`).
- Explicit assertion of $h(u, g) \le d^*(u, g)$ and $h(u, g) \le w(u, v) + h(v, g)$ on every edge and node.
