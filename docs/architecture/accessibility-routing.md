# Accessibility Routing & Physical Constraint Modeling

**StadiumX — Cricket-First Smart Stadium Ecosystem & 3D Digital Twin Platform**  
**Milestone 2.3: Indoor Navigation & Graph Routing Engine**  
**Date:** November 2026  
**Status:** Implemented & Verified

---

## 1. Overview & Accessibility Mandate

StadiumX is engineered to provide universal access across smart stadiums. At venues like Narendra Modi Stadium, navigating from outer entry gates to designated accessible viewing platforms or club seats requires strict routing rules that account for wheelchair mobility, reduced mobility, and elderly attendees.

The routing engine guarantees:
1. **Zero Stair Traversal:** Absolute elimination of steps, escalators, and steep grade hazards for wheelchair users ($w = \infty$).
2. **Elevator Preference:** Seamless routing through elevators and gentle access ramps ($\le 1:12$ slope).
3. **Stair Avoidance Preference:** Soft-penalty avoidance for ambulant attendees with mobility preferences without hard failure if only stairs connect an isolated upper bay.

---

## 2. Invariant Rules Matrix

| Travel Mode / Preference | Stair Edges (`STAIRS`) | Elevator Edges (`ELEVATOR`) | Ramp Edges (`RAMP`) | Escalators (`ESCALATOR`) | Closed / Restricted |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **`WALK` (Default)** | Standard ($1.5\times$ climb / $1.1\times$ descent) | Base + 25m wait penalty | $1.05\times$ base | $0.7\times$ base (Assisted) | $\infty$ (Blocked) |
| **`WALK` (`avoidStairs=true`)** | Heavily Penalized ($20\times + 100\text{m}$) | Base + 6m wait | $1.05\times$ base | $0.7\times$ base | $\infty$ (Blocked) |
| **`WHEELCHAIR`** | **$\infty$ (Impermissible)** | **$0.8\times$ base + 6m wait (Preferred)** | **$1.05\times$ base (Friendly)** | **$\infty$ (Impermissible)** | $\infty$ (Blocked) |
| **`STAFF_ONLY`** | Standard | Standard | Standard | Standard | Staff permitted |
| **`EMERGENCY`** | Standard | Emergency protocols | Emergency protocols | Emergency protocols | Egress permitted |

---

## 3. Mathematical Weight Penalization

### 3.1 Wheelchair Absolute Exclusion Invariant
When `preferences.travelMode() == TravelMode.WHEELCHAIR` or `preferences.accessibleOnly() == true`:
$$\begin{aligned}
\text{isStaircase} &\implies w(e) = \infty \\
\text{isEscalator} &\implies w(e) = \infty \\
\text{wheelchair\_accessible} = \text{false} &\implies w(e) = \infty
\end{aligned}$$
This guarantees that JGraphT will never relax an inaccessible edge, rendering it impossible for a wheelchair user to be routed to stairs.

### 3.2 Ambulant Stair Avoidance Penalty
When an attendee requests `avoidStairs = true` (e.g. parents with strollers or elderly visitors who can walk ramps/elevators):
$$w(e_{stair}) = 20.0 \times \text{baseDistanceMeters} + 100.0$$
The algorithm will explore alternative routes via elevators and ramps even if the alternative detour is up to 500 meters longer, reverting to stairs only when no alternative physical connectivity exists.

### 3.3 Dynamic Vertical Stair Ascents vs Descents
For standard pedestrians, walking up stairs requires significantly more effort than descending:
$$w(e_{stair}) = \begin{cases}
1.5 \times \text{baseDistance} + 2.0 \times \Delta z & \text{if } \Delta z > 0 \text{ (Ascending)} \\
1.1 \times \text{baseDistance} + 0.5 \times |\Delta z| & \text{if } \Delta z < 0 \text{ (Descending)} \\
1.3 \times \text{baseDistance} & \text{if } \Delta z = 0
\end{cases}$$

### 3.4 Elevator Wait Time Modeling
Elevators eliminate vertical effort but incur boarding and door wait times.
- For pedestrians: $+25\text{m}$ wait equivalent penalty prevents the algorithm from routing through elevators for a 1-story change when an adjacent open concourse ramp exists.
- For mobility users: $+6\text{m}$ small wait overhead with a $0.8\times$ traversal multiplier ensures elevators are actively preferred.
