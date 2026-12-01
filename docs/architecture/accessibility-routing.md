# Accessibility Routing & Traversal Policy

**StadiumX — Cricket-First Smart Stadium Ecosystem & 3D Digital Twin Platform**  
**Milestone 2.3 / 2.3.1: Indoor Navigation & Graph Routing Engine (Hardened)**  
**Date:** December 2026  
**Status:** Implemented & Verified

---

## 1. Explicit Traversal Policy Architecture

Accessibility and operational access restrictions are enforced prior to shortest-path search via `NavigationTraversalPolicy` and JGraphT `MaskSubgraph`, rather than relying solely on `Double.POSITIVE_INFINITY` sentinel edge weights. Both **nodes** and **edges** are validated against the active `RoutePreferences`.

---

## 2. Traversal Invariants Matrix

| Preference / Mode | Required Behavior | Node / Edge Enforcement |
| :--- | :--- | :--- |
| **`WHEELCHAIR`** | Automatically forces `accessibleOnly = true` and `avoidStairs = true`. Never traverses `STAIRS`, `STAIRCASE`, `STAIR_LANDING`, `ESCALATOR`, `ESCALATOR_LANDING`, or any item marked `wheelchair_accessible: false` or `step_free: false`. | Masked via `MaskSubgraph`. Elevators and ramps remain available when `OPEN`/`CONGESTED`. Failure returns `NO_ACCESSIBLE_ROUTE`. |
| **`accessibleOnly = true`** | Never traverses stairs, escalators, or attributes with `wheelchair_accessible: false` / `step_free: false`, regardless of base `TravelMode`. | Masked via `MaskSubgraph`. Failure returns `NO_ACCESSIBLE_ROUTE`. |
| **`avoidStairs = true`** (without `accessibleOnly`) | Applies documented soft stair penalty $20.0 \cdot d_{base} + 100.0$ (multiplied by $1.25$ if `CONGESTED`). Prefers ramps/elevators when available; uses stairs only when no step-free path exists. | Soft finite weight penalty in `NavigationEdgeWeightCalculator`. |
| **`WALK`** | Standard pedestrian routing across `OPEN` and `CONGESTED` `WALKING` edges (`STAIRS`, `RAMP`, `ESCALATOR`, `ELEVATOR`). Excludes `RESTRICTED`, `STAFF_ONLY`, `EMERGENCY`, and closed statuses. | `RESTRICTED` / privileged edges masked out. |
| **`STAFF_ONLY`** | Permits `STAFF_ONLY` and `RESTRICTED` operational corridors. **Strictly denied** to unauthenticated callers and `ROLE_FAN` via `NavigationAuthorizationService`. | Requires `ROLE_STAFF`, `ROLE_INCIDENT_RESPONDER`, or `ROLE_COMMAND_ADMIN`. |
| **`EMERGENCY`** | Permits `EMERGENCY` egress and `RESTRICTED` corridors under authorized routing policy. **Strictly denied** to unauthenticated callers and `ROLE_FAN`. | Requires `ROLE_STAFF`, `ROLE_INCIDENT_RESPONDER`, or `ROLE_COMMAND_ADMIN`. |

---

## 3. Closure & Operational Status Handling

The following edge and node statuses are treated as non-traversable across **all** modes (including `WHEELCHAIR` and `EMERGENCY`):
- `CLOSED`
- `CLOSED_EMERGENCY`
- `TEMPORARILY_UNAVAILABLE`
- `UNAVAILABLE`
- `MAINTENANCE`
- `INACTIVE`

### Automatic Accessibility Fallbacks
- **Elevator Temporarily Unavailable (`TEMPORARILY_UNAVAILABLE` / `CLOSED_EMERGENCY`):** Wheelchair routing automatically falls back to open `RAMP` transitions when connected.
- **Ramp Closed (`CLOSED`):** Wheelchair routing automatically falls back to open `ELEVATOR` transitions.
- **No Accessible Route Available / Stair-Only Destination:** If neither an elevator nor a ramp connects an accessible route (even when stairs remain open for walking fans), `NavigationPublicServiceImpl` throws `NoPathFoundException` with HTTP `422 Unprocessable Entity` and explicit error code **`NO_ACCESSIBLE_ROUTE`**.
