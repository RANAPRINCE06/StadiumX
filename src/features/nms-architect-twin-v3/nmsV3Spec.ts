import type { NmsLightingPresetId } from '@/features/nms-architect-twin/nmsArchitectData';

export type NmsV3CameraPresetId =
  | 'aerial_comparison'
  | 'exterior_reference'
  | 'interior_bowl_comparison'
  | 'roof_profile_comparison'
  | 'seat_level_comparison'
  | 'north_ramp_12m'
  | 'pitch_22yd_square'
  | 'seismic_gap_closeup';

export interface NmsV3CameraPreset {
  id: NmsV3CameraPresetId;
  label: string;
  shortLabel: string;
  description: string;
  position: readonly [number, number, number];
  target: readonly [number, number, number];
  fov: number;
  minDistance: number;
  maxDistance: number;
}

export interface NmsV3LayerVisibility {
  playingFieldAndPitches: boolean;
  twoTierBowl: boolean;
  corporateBoxes76: boolean;
  yColumnsAndSeismicGap: boolean;
  ptfeTensileRoof30m: boolean;
  sculptedFacadeAndPodium: boolean;
  instancedChairs47904: boolean;
  practiceGroundsAndSite: boolean;
}

export const DEFAULT_NMS_V3_LAYER_VISIBILITY: NmsV3LayerVisibility = {
  playingFieldAndPitches: true,
  twoTierBowl: true,
  corporateBoxes76: true,
  yColumnsAndSeismicGap: true,
  ptfeTensileRoof30m: true,
  sculptedFacadeAndPodium: true,
  instancedChairs47904: true,
  practiceGroundsAndSite: true,
};

/**
 * Primary-source-informed geometric constants for NMS Architectural Twin v3.
 * Three.js Y-up, meters. Origin (0,0,0) = center of main cricket pitch square.
 */
export const NMS_V3_SPEC = {
  modelVersion: '3.0.0-reference-based-estimated',
  stadiumCode: 'NMS-AHM',
  stadiumName: 'Narendra Modi Stadium',
  location: 'Motera, Ahmedabad, Gujarat, India',
  officialCapacity: 132_000,
  historicalDesignCapacity: 110_000,
  proceduralChairCount: 47_904,
  siteAreaAcres: 63,
  siteAreaSqm: 254_952,
  totalStadiumAreaSqm: 238_714,
  geometry: {
    // GCA VERIFIED: 150 yd × 180 yd playing surface (1 yd = 0.9144 m)
    fieldRadiusX: 68.58, // 137.16 m / 2
    fieldRadiusZ: 82.30, // 164.59 m / 2
    // Match boundary rope (center-strip reference: ~70 m square / ~75.5 m straight)
    boundaryRopeRadiusX: 70.0,
    boundaryRopeRadiusZ: 75.5,
    // Standard cricket pitch (22 yd stumps = 20.12 m; prepared strip 22.56 m)
    stumpToStumpMeters: 20.12,
    pitchStripLengthMeters: 22.56,
    pitchStripWidthMeters: 3.05,
    centralStripCount: 11,
    // Precast structural engineering (L&T / SEI 2023)
    structuralBayCount: 42,
    corporateBoxCount: 76,
    mainEntryPointCount: 4,
    // Bowl elliptical radii (aligned harmoniously with reused 47,904-chair SeatingBowl)
    bowlAspectZ: 1.075,
    lowerBowlInnerRadiusX: 84,
    lowerBowlOuterRadiusX: 118,
    lowerBowlStartY: 1.8,
    lowerBowlEndY: 17.5,
    corporateBoxBottomY: 18.2,
    corporateBoxTopY: 24.0,
    upperBowlInnerRadiusX: 116,
    upperBowlOuterRadiusX: 158,
    upperBowlStartY: 24.8,
    upperBowlEndY: 44.6,
    // Populous 12 m elevated pedestrian podium (open center over field & lower bowl)
    podiumDeckY: 12.0,
    podiumInnerRadiusX: 150,
    podiumOuterRadiusX: 202,
    // Walter P Moore Roof System: 30 m cantilever, structurally isolated (Zone III gap)
    seismicIsolationGapMeters: 2.2,
    yColumnBaseRadiusX: 165,
    yColumnTopRadiusX: 161,
    yColumnTopY: 47.0,
    roofOuterCompressionRadiusX: 162, // dual-chord steel compression ring + gutter
    roofInnerTensionRadiusX: 132,     // exact 30.0 m cantilever inward!
    roofCantileverMeters: 30.0,
    roofOuterEdgeY: 47.4,
    roofInnerRingY: 49.4,
    roofRidgeAmpY: 1.65,              // alternating ridge/valley pre-stretched radial waves
    // 63-acre schematic site footprint (~505 m × 505 m equivalent reference square/oval)
    siteHalfExtentMeters: 295,
  },
} as const;

export const NMS_V3_CAMERA_PRESETS: readonly NmsV3CameraPreset[] = [
  {
    id: 'aerial_comparison',
    label: 'Top-Down Aerial Comparison',
    shortLabel: 'Top Aerial',
    description: 'Plan-view check comparing the exact 180×150 yd oval, 42-bay radial PTFE tensile membrane (30 m cantilever), 12 m podium, and 3 outdoor practice grounds.',
    position: [0, 415, 20],
    target: [0, 0, 0],
    fov: 42,
    minDistance: 14,
    maxDistance: 680,
  },
  {
    id: 'exterior_reference',
    label: 'Exterior Reference View',
    shortLabel: 'Exterior',
    description: 'Sculpted eye-shaped exterior facade, 42 precast Y-columns (~260 t ref.), 12 m pedestrian podium, and perimeter steel compression truss.',
    position: [-242, 118, -268],
    target: [0, 22, 0],
    fov: 38,
    minDistance: 10,
    maxDistance: 620,
  },
  {
    id: 'interior_bowl_comparison',
    label: 'Interior Bowl Comparison',
    shortLabel: 'Interior Bowl',
    description: 'Open 360° two-tier concrete seating bowl, 76 segmented corporate boxes, radial rakers, and roof-edge shadowless LED halo.',
    position: [-96, 36, -54],
    target: [28, 12, 26],
    fov: 50,
    minDistance: 3,
    maxDistance: 460,
  },
  {
    id: 'roof_profile_comparison',
    label: 'Roof Profile & Cantilever',
    shortLabel: 'Roof Profile',
    description: 'Engineering view showcasing the 30 m PTFE ridge/valley tensile cantilever, outer dual-chord compression ring, inner tension cable ring, and 2.2 m seismic isolation gap.',
    position: [176, 46, -118],
    target: [120, 44, -20],
    fov: 44,
    minDistance: 6,
    maxDistance: 480,
  },
  {
    id: 'seat_level_comparison',
    label: 'Seat-Level Sightline',
    shortLabel: 'Seat-Level',
    description: 'Lower-to-mid unobstructed spectator sightline across the 22-yard cricket pitch and 70–75.5 m boundary ropes.',
    position: [0, 22, -124],
    target: [0, 3, 25],
    fov: 48,
    minDistance: 2,
    maxDistance: 420,
  },
  {
    id: 'north_ramp_12m',
    label: '12m North Arrival Ramp',
    shortLabel: 'North Ramp',
    description: 'Sweeping pedestrian North ramp elevating spectators from ground level onto the 12 m concourse podium.',
    position: [48, 34, -310],
    target: [0, 18, -155],
    fov: 44,
    minDistance: 8,
    maxDistance: 560,
  },
  {
    id: 'pitch_22yd_square',
    label: '11-Strip Pitch Square',
    shortLabel: 'Pitch Square',
    description: 'Close-up inspection of the 11 alternating red/black soil pitches and exact 20.12 m (22 yd) stumps.',
    position: [14, 7.5, -24],
    target: [0, 0.2, 0],
    fov: 42,
    minDistance: 3,
    maxDistance: 320,
  },
  {
    id: 'seismic_gap_closeup',
    label: 'Y-Column & Seismic Gap',
    shortLabel: 'Seismic Gap',
    description: 'Structural detail view of the precast Y-column twin arms, elastomeric bearing caps, dual-chord compression ring, and Zone III separation above the RC bowl.',
    position: [194, 42, 42],
    target: [158, 45.5, 0],
    fov: 38,
    minDistance: 4,
    maxDistance: 320,
  },
] as const;

export const NMS_V3_LIGHTING_THEMES: Readonly<Record<NmsLightingPresetId, { label: string; bg: string; fog: string; ambient: number; key: number; keyColor: string; ledEmissive: number }>> = {
  daylight: { label: 'Daylight', bg: '#0D1726', fog: '#162436', ambient: 0.72, key: 1.55, keyColor: '#FFF5E4', ledEmissive: 0.25 },
  sunset: { label: 'Sunset', bg: '#16111D', fog: '#2B1D26', ambient: 0.45, key: 1.35, keyColor: '#FFB370', ledEmissive: 1.2 },
  night: { label: 'Night LED Halo', bg: '#04070D', fog: '#08101C', ambient: 0.22, key: 0.45, keyColor: '#7FB2FF', ledEmissive: 2.6 },
};
