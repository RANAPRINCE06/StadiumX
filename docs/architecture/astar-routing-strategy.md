# A* Routing Strategy, Cost Semantics & Optimality Proof

**StadiumX — Cricket-First Smart Stadium Ecosystem & 3D Digital Twin Platform**  
**Milestone 2.3.1.1: Final A* Optimality & Cost-Unit Verification**  
**Date:** December 2026  
**Status:** Verified & Hardened

---

## 1. Cost Unit & Edge Weight Semantics

`NavigationEdgeWeightCalculator` does **not** treat shortest-path optimization weights as raw physical distance or raw travel time in seconds. Instead, every traversable edge weight $w(u, v)$ is expressed in **distance-normalized generalized routing cost units**, where **`1.0` cost unit = `1.0` metre of unimpeded flat horizontal walking** (`WALKWAY`, `OPEN`).

Let $d_{\text{base}} = \max(0.01, \text{edge.baseDistanceMeters})$ (metres), $\Delta z = z_v - z_u$ (metres), and congestion multiplier $c = 1.25$ if `traversalStatus == CONGESTED` else $1.0$:

| Edge Type | Preference / Condition | Final Generalized Weight $w(u, v)$ | Unit Interpretation |
| :--- | :--- | :--- | :--- |
| **`WALKWAY`** | Standard (`WALK`, `WHEELCHAIR`, `STAFF_ONLY`, `EMERGENCY`) | $c \cdot 1.0 \cdot d_{\text{base}}$ | Flat walking distance baseline |
| **`RAMP`** | Any permitted mode | $c \cdot 1.05 \cdot d_{\text{base}}$ | $+5\%$ grade effort multiplier |
| **`ESCALATOR`** | Walk / Staff / Emergency | $c \cdot 1.0 \cdot d_{\text{base}}$ | Assisted vertical transit (0 climb surcharge) |
| **`ELEVATOR`** | Standard (`!preferElevator && !WHEELCHAIR`) | $c \cdot (d_{\text{base}} + 25.0)$ | $+25.0$ walking-equivalent boarding/wait penalty |
| **`ELEVATOR`** | `preferElevator` / `WHEELCHAIR` / `accessibleOnly` | $c \cdot (d_{\text{base}} + 6.0)$ | $+6.0$ walking-equivalent boarding/wait penalty |
| **`STAIRS`** | `avoidStairs = true` (non-wheelchair) | $c \cdot (20.0 \cdot d_{\text{base}} + 100.0)$ | Soft stair avoidance penalty |
| **`STAIRS`** | Ascending ($\Delta z > 0$) | $c \cdot (1.5 \cdot d_{\text{base}} + 2.0 \cdot \Delta z)$ | Horizontal + vertical climb effort |
| **`STAIRS`** | Descending ($\Delta z < 0$) | $c \cdot (1.1 \cdot d_{\text{base}} + 0.5 \cdot \|\Delta z\|)$ | Horizontal + gentle vertical descent effort |
| **`STAIRS`** | Level ($\Delta z = 0$) | $c \cdot 1.3 \cdot d_{\text{base}}$ | Stepped horizontal effort |

### Separation from Reported Physical Distance & Duration
- **Reported Physical Distance (`RouteResponse.totalDistanceMeters`):** Computed strictly by summing unpenalized edge `distanceMeters` (`baseDistanceMeters`), never the generalized optimization cost.
- **Reported Estimated Duration (`RouteResponse.estimatedDurationSeconds`):** Computed independently by `TurnByTurnGenerator` from segment distances, walking/wheelchair speeds, stair climb/descent speeds, and discrete 15s elevator boarding waits.
- **Unit Compatibility with Heuristic:** Because `AdmissibleEuclideanHeuristic` estimates straight-line distance in metres and unimpeded flat walking has cost rate `1.0` cost unit per metre, both $w(u, v)$ and $h(u, g)$ operate in compatible distance-normalized generalized cost units.

---

## 2. Per-Configuration Effective-Weight Validation

Unlike coarse graph-level validation that inspects only raw `baseDistanceMeters`, `AStarPathfinder.areEffectiveWeightsEuclideanAdmissible(...)` validates **per query configuration (`RoutePreferences`)** against the **actual final effective weights** of all traversable edges inside `MaskSubgraph`:

1. **When checked:** On every A\* pathfinding execution, after `NavigationTraversalPolicy` + `MaskSubgraph` filter out closed, restricted, unauthorized, and mobility-inaccessible nodes/edges.
2. **Exact precondition checked:** For **every** traversable directed edge $e = (u, v)$ in the active `maskedSubgraph`:
   - Both $u$ and $v$ have valid finite 3D coordinates $(x, y, z)$ (`localX`, `localY`, `elevationMeters`).
   - Actual final weight satisfies $w(u, v) + 10^{-9} \ge \|p_v - p_u\|_2 = \text{EuclideanDistance3D}(u, v)$.

---

## 3. Steep & Purely Vertical Descending Stairs Analysis

Consider a purely vertical descending stair edge ($dx = 0, dy = 0, \Delta z = -10\text{ m}$), giving $\text{EuclideanDistance3D}(u, v) = 10.0\text{ m}$:
- **When database `baseDistanceMeters` stores true 3D edge length ($\ge 10.0\text{ m}$):**
  $$w(u, v) = 1.1 \times 10.0 + 0.5 \times 10.0 = 16.0 \ge 10.0$$
  The effective weight strictly exceeds Euclidean distance, so the Euclidean heuristic remains admissible and consistent.
- **When database `baseDistanceMeters` stores horizontal plan distance ($< \text{dist}_{3D}$, e.g. $1.0\text{ m}$ on pure vertical stairs or $5.0\text{ m}$ on a steep $5\text{ m}$ horizontal / $10\text{ m}$ drop staircase):**
  - Pure vertical with $d_{\text{base}} = 1.0\text{ m}$: $w(u, v) = 1.1(1.0) + 0.5(10.0) = 6.1 < 10.0$.
  - Steep descent with $d_{\text{base}} = 5.0\text{ m}, \Delta z = -10\text{ m}$ ($\text{dist}_{3D} = 11.1803\text{ m}$): $w(u, v) = 1.1(5.0) + 0.5(10.0) = 10.5 < 11.1803$.
  - **Automatic Correction:** Because `areEffectiveWeightsEuclideanAdmissible(...)` inspects the actual effective weight $w(u, v)$ against $\text{dist}_{3D}(u, v)$, these sub-Euclidean descending stair weights are detected immediately under standard `WALK` mode and A\* safely drops to zero-heuristic Dijkstra fallback (`h = 0`), while `avoidStairs = true` (effective weight $20 d_{\text{base}} + 100 \ge 100 > 11.18$) retains admissible A\*.

---

## 4. Formal Proof of Consistency & Admissibility (When Effective Weights Pass Validation)

Whenever `areEffectiveWeightsEuclideanAdmissible(...) == true`:
1. For every traversable directed edge $(u, v)$ in the masked subgraph, $w(u, v) \ge \|p_v - p_u\|_2$.
2. By the Euclidean triangle inequality in $\mathbb{R}^3$:
   $$h(u, v_{\text{goal}}) = \|p_{\text{goal}} - p_u\|_2 \le \|p_v - p_u\|_2 + \|p_{\text{goal}} - p_v\|_2 \le w(u, v) + h(v, v_{\text{goal}})$$
3. Thus $h$ is **consistent (monotonic)** and therefore **admissible** ($h(u, v_{\text{goal}}) \le d^*(u, v_{\text{goal}})$), guaranteeing optimal shortest paths identical to `DijkstraPathfinder`.

When `areEffectiveWeightsEuclideanAdmissible(...) == false` (any missing coordinate or any traversable edge with $w(u, v) < \text{dist}_{3D}(u, v)$), `AStarPathfinder` substitutes $h(u, v) = 0.0$ and reports `RoutingAlgorithm.DIJKSTRA`.
