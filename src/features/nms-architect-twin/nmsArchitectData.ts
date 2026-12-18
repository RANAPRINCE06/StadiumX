/**
 * Independent data contract and architectural specification for the
 * High-Detail Narendra Modi Stadium 3D Digital Twin (Architecture v2).
 *
 * All structural dimensions and geometry are explicitly categorized by provenance:
 * - VERIFIED_FACT: Publicly documented engineering/architectural facts (Populous, Walter P Moore, L&T).
 * - APPROXIMATE: Documented nominal dimensions where exact CAD/BIM coordinates are private.
 * - ESTIMATED_GEOMETRY: Procedural visual reconstruction created for architectural visualization.
 */

export type ArchitecturalProvenanceClass =
  | 'VERIFIED_FACT'
  | 'APPROXIMATE'
  | 'ESTIMATED_GEOMETRY';

export type NmsLightingPresetId = 'daylight' | 'sunset' | 'night';

export type NmsCameraPresetId =
  | 'hero_aerial'
  | 'north_ramp'
  | 'top_plan'
  | 'interior_bowl'
  | 'bowler_runup'
  | 'upper_spectator';

export interface NmsCameraPreset {
  id: NmsCameraPresetId;
  label: string;
  shortLabel: string;
  description: string;
  position: readonly [number, number, number];
  target: readonly [number, number, number];
  fov: number;
  minDistance: number;
  maxDistance: number;
}

export interface NmsLayerVisibility {
  playingField: boolean;
  lowerBowlAndSuites: boolean;
  upperBowlAndFascia: boolean;
  yColumnsAndFacade: boolean;
  ptfeRoofAndLedRing: boolean;
  podiumAndCampus: boolean;
}

export const DEFAULT_NMS_LAYER_VISIBILITY: NmsLayerVisibility = {
  playingField: true,
  lowerBowlAndSuites: true,
  upperBowlAndFascia: true,
  yColumnsAndFacade: true,
  ptfeRoofAndLedRing: true,
  podiumAndCampus: true,
};

export type NmsArchitecturalZoneId =
  | 'ptfe_canopy'
  | 'y_columns'
  | 'led_ring'
  | 'seating_bowl'
  | 'cricket_square'
  | 'north_podium_ramp'
  | 'pavilion_suites';

export interface NmsArchitecturalZoneSpec {
  id: NmsArchitecturalZoneId;
  title: string;
  architectOrEngineer: string;
  provenanceClass: ArchitecturalProvenanceClass;
  provenanceBadge: string;
  summary: string;
  details: readonly { label: string; value: string; provenance: ArchitecturalProvenanceClass }[];
  focusPresetId: NmsCameraPresetId;
}

export const NMS_ARCHITECTURAL_SPEC = {
  stadiumCode: 'NMS-AHM',
  stadiumName: 'Narendra Modi Stadium',
  city: 'Motera, Ahmedabad, Gujarat, India',
  modelVersion: '2.5-architectural-estimated',
  overallProvenanceStatus: 'ESTIMATED' as const,
  disclaimerTitle: 'Architectural Visualization Preview — ESTIMATED 3D Geometry',
  disclaimerMessage:
    'Built from publicly documented Populous, Walter P Moore, and L&T architectural references. Exact CAD survey coordinates, official seat maps, and real-time ticketing inventory are not claimed by this model.',
  geometry: {
    // Field oval (nominal documented ~160-180m x ~140-150m playing surface)
    fieldRadiusX: 74,
    fieldRadiusZ: 82,
    pitchLengthMeters: 22.56,
    pitchWidthMeters: 3.05,
    squareWidthMeters: 34,
    squareLengthMeters: 27,
    // Bowl elliptical radii (Three.js Y-up, meters)
    bowlAspectZ: 1.075,
    lowerBowlInnerRadiusX: 84,
    lowerBowlOuterRadiusX: 118,
    lowerBowlStartY: 1.8,
    lowerBowlEndY: 17.5,
    lowerBowlStepCount: 22,
    concourseDeckY: 17.8,
    corporateBoxBottomY: 18.0,
    corporateBoxTopY: 24.4,
    upperBowlInnerRadiusX: 116,
    upperBowlOuterRadiusX: 158,
    upperBowlStartY: 24.8,
    upperBowlEndY: 44.6,
    upperBowlStepCount: 28,
    // Perimeter Structural & Roof System
    structuralBayCount: 48,
    podiumDeckY: 8.5,
    podiumOuterRadiusX: 196,
    yColumnBaseRadiusX: 162,
    yColumnTopRadiusX: 156,
    yColumnTopY: 46.8,
    roofOuterRadiusX: 165,
    roofInnerRadiusX: 109,
    roofOuterEdgeY: 47.2,
    roofInnerRingY: 45.4,
    roofCanopySpanMeters: 30, // Documented ~30m cantilever span
  },
} as const;

export const NMS_CAMERA_PRESETS: readonly NmsCameraPreset[] = [
  {
    id: 'hero_aerial',
    label: 'Hero Aerial Establish',
    shortLabel: 'Aerial Hero',
    description:
      'Elevated northwest architectural sweep showing the 48-bay PTFE tensile roof, perimeter Y-column colonnade, and elevated 12m podium.',
    position: [-235, 162, -255],
    target: [0, 14, 0],
    fov: 40,
    minDistance: 45,
    maxDistance: 560,
  },
  {
    id: 'north_ramp',
    label: 'North Arrival Ramp & Y-Columns',
    shortLabel: 'North Ramp',
    description:
      'Spectator plaza perspective highlighting the sweeping North pedestrian ramp ascending to the elevated podium colonnade.',
    position: [48, 30, -298],
    target: [0, 24, -125],
    fov: 44,
    minDistance: 25,
    maxDistance: 520,
  },
  {
    id: 'top_plan',
    label: 'Symmetric Aerial Plan',
    shortLabel: 'Top Plan',
    description:
      'Overhead orthographic-style view highlighting the radial 48-petal tensile canopy, oval playing turf, and 11-strip pitch square.',
    position: [0, 385, 22],
    target: [0, 0, 0],
    fov: 42,
    minDistance: 60,
    maxDistance: 620,
  },
  {
    id: 'interior_bowl',
    label: 'Two-Tier Bowl & Suites Sweep',
    shortLabel: 'Bowl Interior',
    description:
      'Interior mid-tier perspective across the column-free saffron & royal blue bowl, corporate boxes, and Adani Pavilion.',
    position: [-94, 34, -46],
    target: [28, 8, 22],
    fov: 48,
    minDistance: 20,
    maxDistance: 480,
  },
  {
    id: 'bowler_runup',
    label: "Pitch Level (Reliance End Run-Up)",
    shortLabel: 'Pitch Level',
    description:
      'Field-level perspective from behind the North bowling crease looking across the pitch toward the South Adani Pavilion sight screen.',
    position: [0, 2.35, -24],
    target: [0, 2.2, 65],
    fov: 46,
    minDistance: 5,
    maxDistance: 420,
  },
  {
    id: 'upper_spectator',
    label: 'Upper Deck Spectator Eye-Level',
    shortLabel: 'Spectator View',
    description:
      'Unobstructed spectator sightline from Upper Tier underneath the 30m cantilevered PTFE fiberglass roof & LED lighting halo.',
    position: [128, 39.5, -52],
    target: [0, 2.5, 0],
    fov: 50,
    minDistance: 8,
    maxDistance: 460,
  },
];

export const NMS_ARCHITECTURAL_ZONES: readonly NmsArchitecturalZoneSpec[] = [
  {
    id: 'ptfe_canopy',
    title: 'Cantilevered PTFE Tensile Membrane Roof',
    architectOrEngineer: 'Walter P Moore / Larsen & Toubro',
    provenanceClass: 'VERIFIED_FACT',
    provenanceBadge: 'Verified Architectural System',
    summary:
      'Lightweight translucent PTFE-coated fiberglass membrane suspended via radial steel cable trusses from a perimeter compression ring to minimize Seismic Zone 3 mass.',
    details: [
      { label: 'Cantilever Depth', value: '~30 m column-free overhang', provenance: 'APPROXIMATE' },
      { label: 'Seismic Design', value: 'Isolated from concrete seating bowl', provenance: 'VERIFIED_FACT' },
      { label: 'Roof Material', value: 'PTFE fiberglass composite membrane', provenance: 'VERIFIED_FACT' },
      { label: '48-Bay Geometry', value: 'Estimated anticlastic valley bays', provenance: 'ESTIMATED_GEOMETRY' },
    ],
    focusPresetId: 'hero_aerial',
  },
  {
    id: 'y_columns',
    title: 'Perimeter Steel Y-Column Colonnade',
    architectOrEngineer: 'Walter P Moore / Populous',
    provenanceClass: 'VERIFIED_FACT',
    provenanceBadge: 'Verified Structural Motif',
    summary:
      'Monumental steel diagonal and Y-shaped columns surround the bowl exterior, transferring roof canopy gravity and lateral wind/seismic forces down to the podium foundation.',
    details: [
      { label: 'Structural Role', value: 'Primary lateral & roof gravity support', provenance: 'VERIFIED_FACT' },
      { label: 'Colonnade Count', value: '48 radial structural bays (Visual Est.)', provenance: 'ESTIMATED_GEOMETRY' },
      { label: 'Clear Sightlines', value: 'No interior support columns inside bowl', provenance: 'VERIFIED_FACT' },
    ],
    focusPresetId: 'north_ramp',
  },
  {
    id: 'led_ring',
    title: 'Integrated Canopy LED Lighting Halo',
    architectOrEngineer: 'Stadium Lighting Integration',
    provenanceClass: 'VERIFIED_FACT',
    provenanceBadge: 'Verified Architectural Feature',
    summary:
      'Unlike legacy stadiums with tall floodlight masts, Narendra Modi Stadium embeds hundreds of LED luminaires directly along the inner roof tension ring for shadow-free match play.',
    details: [
      { label: 'Floodlight Towers', value: '0 traditional high-mast towers', provenance: 'VERIFIED_FACT' },
      { label: 'Luminaire Layout', value: '360° inner canopy perimeter halo', provenance: 'VERIFIED_FACT' },
      { label: '3D Rig Placement', value: 'Estimated inner ring luminaire pods', provenance: 'ESTIMATED_GEOMETRY' },
    ],
    focusPresetId: 'upper_spectator',
  },
  {
    id: 'seating_bowl',
    title: 'Two-Tier Continuous Precast Bowl',
    architectOrEngineer: 'Populous / Larsen & Toubro',
    provenanceClass: 'VERIFIED_FACT',
    provenanceBadge: 'Verified Bowl Massing',
    summary:
      'World’s largest cricket seating bowl (~132,000 spectator capacity) formed from modular precast concrete tiers with vibrant blue, saffron-orange, and ochre-gold seat clusters.',
    details: [
      { label: 'Documented Capacity', value: '132,000 spectators', provenance: 'VERIFIED_FACT' },
      { label: 'Corporate Suites', value: '76 corporate hospitality boxes', provenance: 'VERIFIED_FACT' },
      { label: 'Instanced 3D Seats', value: '28,000+ GPU-instanced visual clusters', provenance: 'ESTIMATED_GEOMETRY' },
    ],
    focusPresetId: 'interior_bowl',
  },
  {
    id: 'cricket_square',
    title: '11-Strip Central Square & Oval Turf',
    architectOrEngineer: 'ICC International Playing Area',
    provenanceClass: 'APPROXIMATE',
    provenanceBadge: 'Approximate Playing Surface',
    summary:
      'Broad 160m × 140m (approx.) playing oval with an 11-pitch central square combining red-soil and black-soil wickets plus North/South electronic sight screens.',
    details: [
      { label: 'Playing Turf Oval', value: '~164 m × 148 m (180 × 150 yd nominal)', provenance: 'APPROXIMATE' },
      { label: 'Central Square', value: '11 strips (22.56 m ICC pitch length)', provenance: 'VERIFIED_FACT' },
      { label: 'Sight Screens', value: 'North (Reliance) & South (Adani) Ends', provenance: 'VERIFIED_FACT' },
    ],
    focusPresetId: 'bowler_runup',
  },
  {
    id: 'north_podium_ramp',
    title: '12m Elevated Podium & North Plaza Ramp',
    architectOrEngineer: 'Populous Masterplan',
    provenanceClass: 'VERIFIED_FACT',
    provenanceBadge: 'Verified Circulation Concept',
    summary:
      'Spectators arrive from the north metro corridor up a wide 12-meter-high grand pedestrian ramp onto an elevated plaza deck, separating fans cleanly from ground-level traffic.',
    details: [
      { label: 'Campus Area', value: '~63 acres integrated sports precinct', provenance: 'APPROXIMATE' },
      { label: 'Traffic Separation', value: 'Pedestrian podium over vehicular deck', provenance: 'VERIFIED_FACT' },
      { label: 'Site Plaza Mesh', value: 'Estimated concourse & plaza context', provenance: 'ESTIMATED_GEOMETRY' },
    ],
    focusPresetId: 'north_ramp',
  },
  {
    id: 'pavilion_suites',
    title: 'Pavilion, Dressing Rooms & Mid-Tier Suites',
    architectOrEngineer: 'Populous Hospitality Architecture',
    provenanceClass: 'VERIFIED_FACT',
    provenanceBadge: 'Verified Building Program',
    summary:
      'Continuous glazed hospitality level separating the lower and upper tiers, anchored by 4 player dressing rooms, club facilities, and media/presidential galleries.',
    details: [
      { label: 'Dressing Rooms', value: '4 team dressing rooms integrated', provenance: 'VERIFIED_FACT' },
      { label: 'Athlete Facilities', value: 'Clubhouse & player recovery complex', provenance: 'VERIFIED_FACT' },
      { label: 'Suite Mullions', value: 'Estimated glazed facade detailing', provenance: 'ESTIMATED_GEOMETRY' },
    ],
    focusPresetId: 'interior_bowl',
  },
];

export const LIGHTING_PRESET_CONFIG: Readonly<
  Record<
    NmsLightingPresetId,
    {
      label: string;
      skyTop: string;
      skyHorizon: string;
      fogColor: string;
      ambientIntensity: number;
      sunColor: string;
      sunIntensity: number;
      sunPosition: readonly [number, number, number];
      floodlightIntensity: number;
      membraneEmissiveIntensity: number;
      suiteGlowIntensity: number;
    }
  >
> = {
  daylight: {
    label: 'Daylight Clear',
    skyTop: '#2c5c8f',
    skyHorizon: '#b9d6eb',
    fogColor: '#9ab9d1',
    ambientIntensity: 0.72,
    sunColor: '#fff6e6',
    sunIntensity: 2.35,
    sunPosition: [185, 250, 145],
    floodlightIntensity: 0.15,
    membraneEmissiveIntensity: 0.08,
    suiteGlowIntensity: 0.25,
  },
  sunset: {
    label: 'Golden Dusk',
    skyTop: '#162544',
    skyHorizon: '#d97a4a',
    fogColor: '#543c4d',
    ambientIntensity: 0.56,
    sunColor: '#ffb36b',
    sunIntensity: 2.1,
    sunPosition: [-240, 74, 150],
    floodlightIntensity: 2.2,
    membraneEmissiveIntensity: 0.32,
    suiteGlowIntensity: 0.85,
  },
  night: {
    label: 'Matchday Floodlit',
    skyTop: '#03060d',
    skyHorizon: '#0d1b30',
    fogColor: '#060a14',
    ambientIntensity: 0.42,
    sunColor: '#c7dcff',
    sunIntensity: 0.9,
    sunPosition: [90, 210, 110],
    floodlightIntensity: 4.5,
    membraneEmissiveIntensity: 0.52,
    suiteGlowIntensity: 1.25,
  },
};

/**
 * Generates an authentic Narendra Modi Stadium dual-tier seat color palette wave
 * combining deep royal blue, vibrant saffron-orange, and ochre-gold accents.
 */
export function resolveNmsSeatColorHex(
  bayIndex: number,
  rowIndex: number,
  isUpperTier: boolean,
): number {
  const wave = (bayIndex * 3 + Math.floor(rowIndex / 3)) % 12;
  if (isUpperTier) {
    if (wave <= 4) return 0x1e40af; // Deep royal blue
    if (wave <= 8) return 0xe85d1a; // Saffron orange
    if (wave === 9) return 0xf59e0b; // Marigold accent stripe
    return 0x2563eb; // Bright stadium blue
  }
  if (wave <= 3) return 0xe85d1a;
  if (wave <= 8) return 0x1d4ed8;
  if (wave === 9 || wave === 10) return 0xd97706;
  return 0xc2410c;
}
