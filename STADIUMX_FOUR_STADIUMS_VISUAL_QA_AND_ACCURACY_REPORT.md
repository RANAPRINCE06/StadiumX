# StadiumX — Four Indian Cricket Stadiums Visual QA & Architectural Accuracy Audit Report

**Date:** 2026-12-28  
**Branch / HEAD:** `main` @ `313a30b` (zero commits or pushes performed)  
**Scope:** Strictly Eden Gardens (`EDEN-CCU`), Wankhede Stadium (`WANKHEDE-BOM`), M. Chinnaswamy Stadium (`CHINNASWAMY-BLR`), and HPCA Cricket Stadium (`HPCA-DHM`).  
**NMS Preservation:** `src/features/nms-architect-twin/`, `src/features/nms-architect-twin-v3/`, NMS v1, backup archive — **100% untouched**.

---

## 1. Floodlight Tower Count Audit & Data Consistency Fixes

Independent web verification caught **three real-world metadata/geometry discrepancies** — ALL fixed and synchronized across `priorityVenues.ts`, `indiaStadiumRegistry.ts`, `V21__india_stadium_registry_metadata.sql`, `architecture-analysis.md`, `PriorityVenueScene.tsx`, and unit tests:

| Venue | Previous State | Verified Real-World Fact | Authoritative Evidence | Action Taken |
|---|---|---|---|---|
| **Wankhede Stadium (`WANKHEDE-BOM`)** | Model `4` / Registry & SQL `6` (mismatch!) | **`4` asymmetric high-mast LED floodlight towers** (2025 LED upgrade) | Structural brief, `cricwindow.com`, `tndindia.com`, `skyqi.in` | Synced `indiaStadiumRegistry.ts`, `V21`, and `WANKHEDE-BOM/architecture-analysis.md` to **`4`**. |
| **Eden Gardens (`EDEN-CCU`)** | Model, Registry & SQL all `6` (wrong!) | **`4` tall LED high-mast lattice towers** | **Cricket Association of Bengal** (`cricketassociationofbengal.com`) | Fixed `6` → **`4`** across `priorityVenues.ts`, `indiaStadiumRegistry.ts`, `V21`, `EDEN-CCU/architecture-analysis.md`, and tests! |
| **M. Chinnaswamy (`CHINNASWAMY-BLR`)** | Model `4` lattice masts | **`4` modern tapered UNIPOLE high-mast towers** (KSCA replaced older lattice masts!) | **KSCA** (`ksca.cricket`), `republicworld.com` | Upgraded `PriorityVenueScene.tsx` to render solid **tapered cylindrical unipole masts** for Chinnaswamy only, plus synced registry/SQL/docs. |
| **HPCA Dharamshala (`HPCA-DHM`)** | Model & Registry `4` | **`4` floodlight towers** | `crictracker.com`, `himtimes.com` | Confirmed consistent across all files. |

---

## 2. Stadium-by-Stadium Architectural Accuracy Audit

| Venue | Verified Features Modeled | Estimated / Simplified Features | Remaining Architectural Differences vs Real Photos | Confidence |
|---|---|---|---|---|
| **Eden Gardens (`EDEN-CCU`)** | `68,000` cap ref., 3-tier bowl, Dr. B.C. Roy Club House arched glazing & fascia, `4` tall LED lattice masts (fixed!), `66–68 × 76–78 m` oval, Maidan park perimeter trees, heritage space-frame scalloped canopy & underside trusses. | Exact block-by-block riser heights (B–L), interior Club House rooms, exact L/B corporate box count partitions (`7`/`8` noted), uniform mast spacing (`45°` symmetric). | Real Eden bowl has slight historic polygonal irregularity and distinct signage per alphabetical block (B–L) not yet individually textured. | **Medium-High** |
| **Wankhede (`WANKHEDE-BOM`)** | `33,108` cap ref., compact 3-tier urban coastal bowl, `4` asymmetric LED masts (fixed!), folded white PTFE canopy waves, underside trusses, roof exhaust ventilation cowls, Garware Pavilion glass suites, open Arabian Sea horizon westward. | Exact `25 m` N/S vs `8.65 m + 5 m` E/W asymmetric cantilever transitions, landward urban perimeter massing blocks, exact Garware/MCA floor elevations. | Real Wankhede has asymmetric **West/East narrower pergola spans** vs wider North/South roofs and distinct Marine Drive / railway adjacency not yet DEM-modeled. | **Medium-High** |
| **M. Chinnaswamy (`CHINNASWAMY-BLR`)** | `40,000` cap ref., compact 2-tier bowl (`~920 m` alt.), glossy `400 kW` tilted PV solar array texture & frame on East/G Stand, **`4` tapered UNIPOLE masts** (fixed!), Cubbon Park green perimeter canopy. | Exact solar module tilt angle & Western stand expansion array, Cubbon Park tree distribution, exact KSCA Pavilion P1–P4 setback terraces. | Real Chinnaswamy features multi-level recessed P1–P4 facade terraces and street-level metro/Cubbon Road interface not yet individually sculpted. | **Medium-High** |
| **HPCA Dharamshala (`HPCA-DHM`)** | `23,000` cap ref., `1,457 m` altitude, low-rise open-air bowl, zero lower-tier fences, open north mountain bank, crimson standing-seam Tibetan/Himachali sloping roofs + white eaves trim, `4` floodlight masts, 3-band parallax snow-capped Dhauladhar backdrop. | Terrain silhouette is artistic parallax (NOT surveyed DEM LiDAR); pavilion gable dormers & ridge ornaments simplified. | Real Dharamshala pavilion has multi-tier cantilevered ornate Tibetan wooden-style eaves, dormer windows, and exact hillside approach ramps not yet sculpted. | **Medium-High** |

---

## 3. Shared Remaining Generic Elements Identified (Honest Self-Audit)

To avoid over-claiming perfection:
1. All 4 venues currently share the same **4 symmetric `45°` panoramic stair/elevator core tower positions** and **symmetric mast placement angles** around `maxOuter + 14`.
2. **Stadium-specific facade block signage** (Eden `B–L`, Wankhede `Sachin`/`Gavaskar`/`Divecha`, Chinnaswamy `P1–P4`) is rendered via metadata chips & stand selector rather than painted onto 3D fascia textures.
3. **Concourse interiors** (F&B kiosks, restrooms, turnstiles) remain simplified relative to NMS v2's dedicated `InteriorConcourse.tsx`.

---

## 4. Visual Browser QA & Hardware GPU Status (Honest Disclosure)

- **Chrome binary:** Present at `C:\Program Files\Google\Chrome\Application\chrome.exe`.
- **Local services:** Ports `3000` (Vite), `8080` (Spring Boot), and `9222` (Chrome CDP) are **not currently running**; live authenticated in-app browser screenshots require interactive Firebase sign-in (authentication was **never** bypassed).
- Consequently, **zero live browser screenshots, live FPS, draw-call, or VRAM numbers are fabricated or claimed here**.

---

## 5. Seating, Geometry & Build Verification Results

| Check | Status | Actual Output |
|---|---|---|
| TypeScript (`npx tsc --noEmit`) | **PASS** | `0` errors |
| Vitest Full Suite (`npx vitest run`) | **PASS** | **47/47 test files passed, 295/295 tests passed** (`13.20s`; `indiaStadiumEcosystem`: `13/13`, `nmsArchitectTwin`: `10/10`, `nmsV3`: `7/7`, `venueExplorerUi`: `8/8`) |
| Production Build (`npm run build`) | **PASS** | `✓ built in 21.30s` (`PriorityVenueScene`: `34.35 kB` / `11.17 kB` gzip; shared `SeatingBowl`: `26.76 kB` / `6.57 kB` gzip) |
| Non-bookable seat safeguard | **PASS** | All `22,696` procedural seats (`EDEN-CCU` `9,104`, `WANKHEDE-BOM` `5,716`, `CHINNASWAMY-BLR` `5,028`, `HPCA-DHM` `2,848`) enforce `ESTIMATED_NON_BOOKABLE` |
| Floodlight count consistency check | **PASS** | All 4 priority venues verified `4` masts each across `priorityVenues.ts`, `indiaStadiumRegistry.ts`, `V21`, `architecture-analysis.md`, and tests |
| NMS Preservation Check | **PASS** | Zero modifications inside `src/features/nms-architect-twin/`, `src/features/nms-architect-twin-v3/`, or `backups/`. `HEAD` unchanged at `313a30b`. |

### Verified Reference Links Consulted
- `https://www.cricketassociationofbengal.com/` (Eden Gardens 4 LED floodlight towers)
- `https://www.ksca.cricket/` (Chinnaswamy 4 modern unipole floodlight towers)
- `https://www.cricwindow.com/` & `https://tndindia.com/` & `https://skyqi.in/` (Wankhede 4 asymmetric high-mast LED floodlights, 2025 upgrade)
- `https://www.crictracker.com/` & `https://www.himtimes.com/` (HPCA Dharamshala 4 floodlight towers)
- Full 31-source library: [docs/research/stadium-reference-library/](file:///c:/Users/Prince/Desktop/StadiumX/docs/research/stadium-reference-library/)
