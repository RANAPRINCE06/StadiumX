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
  | 'pitch_inspection'
  | 'lower_tier_inspection'
  | 'upper_tier_inspection'
  | 'upper_spectator'
  | 'facade_closeup'
  | 'concourse_interior'
  | 'vomitory_entrance'
  | 'vip_club_interior'
  | 'roof_inspection'
  | 'seating_inspection';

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
  concourseAndAmenities: boolean;
  podiumAndCampus: boolean;
}

export const DEFAULT_NMS_LAYER_VISIBILITY: NmsLayerVisibility = {
  playingField: true,
  lowerBowlAndSuites: true,
  upperBowlAndFascia: true,
  yColumnsAndFacade: true,
  ptfeRoofAndLedRing: true,
  concourseAndAmenities: true,
  podiumAndCampus: true,
};

export type NmsArchitecturalZoneId =
  | 'ptfe_canopy'
  | 'y_columns'
  | 'led_ring'
  | 'seating_bowl'
  | 'cricket_square'
  | 'north_podium_ramp'
  | 'pavilion_suites'
  | 'concourse_amenities'
  | 'campus_infrastructure';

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

export interface NmsStandSectorSpec {
  id: string;
  label: string;
  shortLabel: string;
  angleDeg: number;
  tierFocus: 'LOWER' | 'UPPER';
  gateRef: string;
  note: string;
  cameraPosition: readonly [number, number, number];
  cameraTarget: readonly [number, number, number];
}

export const NMS_ARCHITECTURAL_SPEC = {
  stadiumCode: 'NMS-AHM',
  stadiumName: 'Narendra Modi Stadium',
  city: 'Motera, Ahmedabad, Gujarat, India',
  modelVersion: '2.6-architectural-detailed-estimated',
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
    label: 'Stadium Overview',
    shortLabel: 'Stadium Overview',
    description:
      'Elevated northwest architectural sweep showing the 48-bay PTFE tensile roof, perimeter Y-column colonnade, elevated 12m podium, and surrounding campus.',
    position: [-235, 162, -255],
    target: [0, 14, 0],
    fov: 40,
    minDistance: 8,
    maxDistance: 580,
  },
  {
    id: 'north_ramp',
    label: 'North Arrival Ramp & Gates',
    shortLabel: 'North Ramp',
    description:
      'Spectator plaza perspective highlighting the sweeping North pedestrian ramp, Gate 1 turnstile arches, vertical core shafts, and Y-column colonnade.',
    position: [52, 29, -305],
    target: [0, 22, -135],
    fov: 44,
    minDistance: 6,
    maxDistance: 540,
  },
  {
    id: 'top_plan',
    label: 'Symmetric Aerial Plan',
    shortLabel: 'Top Plan',
    description:
      'Overhead plan view highlighting the radial 48-petal tensile canopy, dual practice/match ovals, campus parking bays, and 11-strip pitch square.',
    position: [0, 395, 22],
    target: [0, 0, 0],
    fov: 42,
    minDistance: 12,
    maxDistance: 640,
  },
  {
    id: 'interior_bowl',
    label: 'Two-Tier Bowl & Suites Sweep',
    shortLabel: 'Bowl Interior',
    description:
      'Interior mid-tier perspective across the red-orange lower tier, blue-orange-gold chevron upper tier, vomitory tunnels, hospitality boxes, and jumbo scoreboards.',
    position: [-94, 34, -46],
    target: [28, 9, 22],
    fov: 48,
    minDistance: 2,
    maxDistance: 480,
  },
  {
    id: 'bowler_runup',
    label: 'Ground Level (Reliance End Run-Up)',
    shortLabel: 'Ground Level',
    description:
      'Field-level view behind the North bowling crease looking across the wickets, boundary dugouts, LED fascia, and South Adani Pavilion sight screen.',
    position: [0, 2.35, -24],
    target: [0, 3.0, 72],
    fov: 46,
    minDistance: 2,
    maxDistance: 420,
  },
  {
    id: 'pitch_inspection',
    label: 'Central 11-Strip Pitch Inspection',
    shortLabel: 'Pitch Inspection',
    description:
      'Close-up ground view over the 11-strip red/black soil square, crease oak wickets, LED Zing bails, stump-cam housing, and 30-yard oval markings.',
    position: [7.5, 3.6, -15.5],
    target: [0, 0.35, 0],
    fov: 40,
    minDistance: 2,
    maxDistance: 360,
  },
  {
    id: 'lower_tier_inspection',
    label: 'Lower Tier Seating Inspection',
    shortLabel: 'Lower Tier',
    description:
      'Close interior framing across the red-orange lower seating tier, concrete riser steps, front balustrade parapet, and radial stair handrails.',
    position: [78, 12.2, -12],
    target: [99, 8.6, 8],
    fov: 44,
    minDistance: 2,
    maxDistance: 360,
  },
  {
    id: 'upper_tier_inspection',
    label: 'Upper Tier Chevron Gallery',
    shortLabel: 'Upper Tier',
    description:
      'Upper-gallery inspection showing the royal-blue, saffron-orange, and marigold-yellow chevron bands under the PTFE cantilever roof trusses.',
    position: [110, 37.5, -24],
    target: [136, 33.8, 10],
    fov: 46,
    minDistance: 2,
    maxDistance: 380,
  },
  {
    id: 'upper_spectator',
    label: 'Upper Deck Spectator Eye-Level',
    shortLabel: 'Spectator View',
    description:
      'Unobstructed spectator sightline from Upper Tier underneath the radial roof trusses, valley cables, under-canopy purlins, and LED lighting halo.',
    position: [128, 39.5, -52],
    target: [0, 2.5, 0],
    fov: 50,
    minDistance: 2,
    maxDistance: 460,
  },
  {
    id: 'facade_closeup',
    label: 'Exterior Y-Column & Gate Detail',
    shortLabel: 'Facade & Joints',
    description:
      'Architectural close-up showing concrete plinth shoes, bifurcated Y-column clevis nodes, perforated louver cassette facade, and perimeter turnstile gate pavilion.',
    position: [135, 22, -198],
    target: [96, 22, -138],
    fov: 42,
    minDistance: 3,
    maxDistance: 360,
  },
  {
    id: 'concourse_interior',
    label: 'Interior Concourse & Amenities',
    shortLabel: 'Interior Concourse',
    description:
      'Walkthrough inside the covered concourse corridor showing structural columns, beams, soffit lighting strips, F&B counters, digital menu boards, fire exits, and turnstiles.',
    position: [160, 12.2, -26],
    target: [154, 11.4, 24],
    fov: 50,
    minDistance: 2,
    maxDistance: 320,
  },
  {
    id: 'vomitory_entrance',
    label: 'Vomitory Tunnel & Seating Access',
    shortLabel: 'Vomitory Access',
    description:
      'Close-up view of a recessed concrete vomitory tunnel portal, retaining cheek walls, illuminated bowl-access signage, stairs, and safety guardrails.',
    position: [86, 14.5, 16.5],
    target: [108, 13.8, 7.2],
    fov: 44,
    minDistance: 2,
    maxDistance: 320,
  },
  {
    id: 'vip_club_interior',
    label: 'VIP Club & Hospitality Suite Lounge',
    shortLabel: 'VIP Club Lounge',
    description:
      'Mid-concourse hospitality deck showcasing upholstered navy VIP club armchairs, glazed corporate box mullions, bistro tables, and accessible viewing bays.',
    position: [105, 21.2, 16.5],
    target: [120, 19.2, 7.5],
    fov: 44,
    minDistance: 2,
    maxDistance: 320,
  },
  {
    id: 'roof_inspection',
    label: 'Roof Underside & Ring Trusses',
    shortLabel: 'Roof Underside',
    description:
      'Close-up structural inspection of bolted double-chord steel compression rings, Y-column clevis gusset plates, siphonic drainage gutters, radial purlin cross-bracing, and LED pods.',
    position: [88, 52, -135],
    target: [118, 46.2, -94],
    fov: 40,
    minDistance: 3,
    maxDistance: 340,
  },
  {
    id: 'seating_inspection',
    label: 'Close-Up Seating & Bowl Detail',
    shortLabel: 'Seating Detail',
    description:
      'Close-up spectator row view displaying armless molded polypropylene stadium chairs with contoured backrests, steel riser mounting brackets, galvanized stair handrails, and concrete steps.',
    position: [92.5, 13.4, 7.5],
    target: [99.5, 9.8, 14.5],
    fov: 40,
    minDistance: 2,
    maxDistance: 300,
  },
];

export const NMS_STAND_SECTORS: readonly NmsStandSectorSpec[] = [
  {
    id: 'N',
    label: 'North Stand (Reliance End • Gate 1)',
    shortLabel: 'North (Reliance)',
    angleDeg: -90,
    tierFocus: 'LOWER',
    gateRef: 'GATE 1',
    note: 'Direct North Plaza arrival alignment overlooking Reliance End sight screen & match strip.',
    cameraPosition: [0, 22, -126],
    cameraTarget: [0, 4, 24],
  },
  {
    id: 'NE',
    label: 'North-East Bowl (Gate 1/2 Corner)',
    shortLabel: 'North-East',
    angleDeg: -45,
    tierFocus: 'UPPER',
    gateRef: 'GATE 1B',
    note: 'Diagonal slip/third-man upper deck view framed under radial cantilever roof trusses.',
    cameraPosition: [98, 36, -104],
    cameraTarget: [0, 3, 0],
  },
  {
    id: 'E',
    label: 'East Stand (Square-of-Wicket)',
    shortLabel: 'East Gallery',
    angleDeg: 0,
    tierFocus: 'LOWER',
    gateRef: 'GATE 2',
    note: 'Broad square-of-the-wicket sightline with panoramic view of South Adani & North End.',
    cameraPosition: [108, 18, 0],
    cameraTarget: [0, 2, 0],
  },
  {
    id: 'SE',
    label: 'South-East Bowl (Gate 2/3 Corner)',
    shortLabel: 'South-East',
    angleDeg: 45,
    tierFocus: 'UPPER',
    gateRef: 'GATE 2B',
    note: 'Elevated upper-tier perspective looking toward North plaza & perimeter Y-columns.',
    cameraPosition: [98, 37, 104],
    cameraTarget: [0, 3, 0],
  },
  {
    id: 'S',
    label: 'South Adani Pavilion End (Gate 3)',
    shortLabel: 'South (Adani)',
    angleDeg: 90,
    tierFocus: 'LOWER',
    gateRef: 'GATE 3',
    note: 'Adani End multi-level players pavilion, team dugouts, and corporate hospitality balconies.',
    cameraPosition: [0, 26, 134],
    cameraTarget: [0, 4, -22],
  },
  {
    id: 'SW',
    label: 'South-West Bowl (Gate 3/4 Corner)',
    shortLabel: 'South-West',
    angleDeg: 135,
    tierFocus: 'UPPER',
    gateRef: 'GATE 3B',
    note: 'Upper southwest corner beneath scalloped PTFE canopy & LED catwalk lighting halo.',
    cameraPosition: [-98, 37, 104],
    cameraTarget: [0, 3, 0],
  },
  {
    id: 'W',
    label: 'West Clubhouse Flank (Gate 4)',
    shortLabel: 'West Club',
    angleDeg: 180,
    tierFocus: 'LOWER',
    gateRef: 'GATE 4',
    note: 'Clubhouse hospitality promenade & accessible mid-tier wheelchair viewing deck.',
    cameraPosition: [-108, 20, 0],
    cameraTarget: [0, 2, 0],
  },
  {
    id: 'NW',
    label: 'North-West Bowl (Gate 4/1 Corner)',
    shortLabel: 'North-West',
    angleDeg: -135,
    tierFocus: 'UPPER',
    gateRef: 'GATE 4B',
    note: 'Northwest elevated panorama framing pitch square, jumbo screens, and canopy ring.',
    cameraPosition: [-98, 37, -104],
    cameraTarget: [0, 3, 0],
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
      'Lightweight translucent PTFE-coated fiberglass membrane suspended from outer compression & inner tension ring trusses with visible underside purlins and diagonal cable bracing.',
    details: [
      { label: 'Cantilever Depth', value: '~30 m column-free overhang', provenance: 'APPROXIMATE' },
      { label: 'Seismic Design', value: 'Isolated from concrete seating bowl', provenance: 'VERIFIED_FACT' },
      { label: 'Roof Material', value: 'PTFE fiberglass composite membrane', provenance: 'VERIFIED_FACT' },
      { label: 'Under-Roof Frame', value: '48 radial trusses & purlin net', provenance: 'ESTIMATED_GEOMETRY' },
    ],
    focusPresetId: 'upper_spectator',
  },
  {
    id: 'y_columns',
    title: 'Perimeter Steel Y-Column Colonnade & Facade',
    architectOrEngineer: 'Walter P Moore / Populous',
    provenanceClass: 'VERIFIED_FACT',
    provenanceBadge: 'Verified Structural Motif',
    summary:
      '48 structural Y-shaped columns with tapered concrete plinth shoes, cast bifurcation collars, upper clevis pin joints, and multi-band perforated aluminum facade cassettes.',
    details: [
      { label: 'Structural Role', value: 'Primary lateral & roof gravity support', provenance: 'VERIFIED_FACT' },
      { label: 'Colonnade Count', value: '48 Y-column bays & louver fins', provenance: 'ESTIMATED_GEOMETRY' },
      { label: 'Connection Joints', value: 'Base shoes, saddles & top clevis pins', provenance: 'ESTIMATED_GEOMETRY' },
    ],
    focusPresetId: 'facade_closeup',
  },
  {
    id: 'led_ring',
    title: 'Integrated Canopy LED Lighting Halo',
    architectOrEngineer: 'Stadium Lighting Integration',
    provenanceClass: 'VERIFIED_FACT',
    provenanceBadge: 'Verified Architectural Feature',
    summary:
      'Continuous inner-ring catwalk truss housing 48 multi-emitter LED floodlight housings with acoustic glare baffles — eliminating traditional high-mast towers.',
    details: [
      { label: 'Floodlight Towers', value: '0 traditional high-mast towers', provenance: 'VERIFIED_FACT' },
      { label: 'Luminaire Layout', value: '360° inner canopy perimeter halo', provenance: 'VERIFIED_FACT' },
      { label: '3D Rig Placement', value: 'Estimated catwalk luminaire pods', provenance: 'ESTIMATED_GEOMETRY' },
    ],
    focusPresetId: 'upper_spectator',
  },
  {
    id: 'seating_bowl',
    title: 'Two-Tier Precast Bowl, Vomitories & Stairs',
    architectOrEngineer: 'Populous / Larsen & Toubro',
    provenanceClass: 'VERIFIED_FACT',
    provenanceBadge: 'Verified Bowl Massing',
    summary:
      '132,000-capacity two-tier precast bowl articulated with 48 stepped staircases, safety handrails, 48 vomitory spectator entry tunnels, section markers, and wheelchair decks.',
    details: [
      { label: 'Documented Capacity', value: '132,000 spectators', provenance: 'VERIFIED_FACT' },
      { label: 'Corporate Suites', value: '76 corporate hospitality boxes', provenance: 'VERIFIED_FACT' },
      { label: 'Stairs & Vomitories', value: '48 aisles + recessed entry tunnels', provenance: 'ESTIMATED_GEOMETRY' },
    ],
    focusPresetId: 'interior_bowl',
  },
  {
    id: 'cricket_square',
    title: '11-Strip Central Square, Dugouts & Sight Screens',
    architectOrEngineer: 'ICC International Playing Area',
    provenanceClass: 'APPROXIMATE',
    provenanceBadge: 'Approximate Playing Surface',
    summary:
      'Dual-cut oval turf (~164m × 148m) with 11 red/black soil pitches, 3D wickets, close-in & 30-yard circles, perimeter gutter track, team dugouts, and track-mounted sight screens.',
    details: [
      { label: 'Playing Turf Oval', value: '~164 m × 148 m (180 × 150 yd nominal)', provenance: 'APPROXIMATE' },
      { label: 'Central Square', value: '11 strips (22.56 m ICC pitch length)', provenance: 'VERIFIED_FACT' },
      { label: 'Sight Screens & LEDs', value: 'Rail-mounted screens + twin jumbotrons', provenance: 'ESTIMATED_GEOMETRY' },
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
      'Elevated 12m pedestrian plaza deck fed by the North Metro arrival ramp, terraced planters, reflection basins, and 4 cardinal ticket-scanning gate pavilions.',
    details: [
      { label: 'Campus Area', value: '~63 acres integrated sports precinct', provenance: 'APPROXIMATE' },
      { label: 'Traffic Separation', value: 'Pedestrian podium over vehicular deck', provenance: 'VERIFIED_FACT' },
      { label: 'Gate Infrastructure', value: 'Estimated turnstiles & plaza canopies', provenance: 'ESTIMATED_GEOMETRY' },
    ],
    focusPresetId: 'north_ramp',
  },
  {
    id: 'pavilion_suites',
    title: 'Adani Pavilion, Suites & Interior Lounges',
    architectOrEngineer: 'Populous Hospitality Architecture',
    provenanceClass: 'VERIFIED_FACT',
    provenanceBadge: 'Verified Building Program',
    summary:
      'Glazed corporate hospitality perimeter with visible interior ceiling soffits, lounge decks, steel mullions, 4 team dressing rooms, and the South Adani Players Pavilion.',
    details: [
      { label: 'Dressing Rooms', value: '4 team dressing rooms integrated', provenance: 'VERIFIED_FACT' },
      { label: 'Hospitality Depth', value: 'Interior lounge slabs & balcony rails', provenance: 'ESTIMATED_GEOMETRY' },
      { label: 'Broadcast Displays', value: 'Twin upper-bowl jumbo LED screens', provenance: 'ESTIMATED_GEOMETRY' },
    ],
    focusPresetId: 'interior_bowl',
  },
  {
    id: 'concourse_amenities',
    title: 'Concourse Corridors, Kiosks, Elevators & Signage',
    architectOrEngineer: 'Stadium Spectator Operations',
    provenanceClass: 'ESTIMATED_GEOMETRY',
    provenanceBadge: 'Estimated Operational Layout',
    summary:
      '3D concourse service pods around the podium promenade featuring F&B concessions, restroom portals, vertical elevator/stair cores, ticket turnstiles, and illuminated exit/wayfinding signage.',
    details: [
      { label: 'Concession Counters', value: '12 concourse F&B outlet structures', provenance: 'ESTIMATED_GEOMETRY' },
      { label: 'Vertical Cores', value: '8 glazed elevator & stair towers', provenance: 'ESTIMATED_GEOMETRY' },
      { label: 'Accessible Wayfinding', value: 'Ramps, wheelchair bays & exit signs', provenance: 'ESTIMATED_GEOMETRY' },
    ],
    focusPresetId: 'concourse_interior',
  },
  {
    id: 'campus_infrastructure',
    title: 'Campus Roads, Parking Bays & Practice Grounds',
    architectOrEngineer: 'Motera Precinct Context',
    provenanceClass: 'APPROXIMATE',
    provenanceBadge: 'Estimated Campus Context',
    summary:
      'Surrounding 63-acre sports complex with striped perimeter ring roads, East & West surface parking lots, team coach drop-off bays, security checkpoints, and net-enclosed practice ovals.',
    details: [
      { label: 'Practice Facilities', value: 'Practice cricket oval & batting nets', provenance: 'APPROXIMATE' },
      { label: 'Parking & Drop-Off', value: 'Marked bays & South VIP coach apron', provenance: 'ESTIMATED_GEOMETRY' },
      { label: 'Security Perimeter', value: 'Boundary walls & entry checkpoints', provenance: 'ESTIMATED_GEOMETRY' },
    ],
    focusPresetId: 'top_plan',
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
    skyTop: '#25568a',
    skyHorizon: '#c5ddef',
    fogColor: '#a6c3d9',
    ambientIntensity: 0.78,
    sunColor: '#fff7e8',
    sunIntensity: 2.45,
    sunPosition: [190, 260, 145],
    floodlightIntensity: 0.18,
    membraneEmissiveIntensity: 0.08,
    suiteGlowIntensity: 0.28,
  },
  sunset: {
    label: 'Golden Dusk',
    skyTop: '#162544',
    skyHorizon: '#e0824d',
    fogColor: '#5c4152',
    ambientIntensity: 0.58,
    sunColor: '#ffb266',
    sunIntensity: 2.25,
    sunPosition: [-245, 72, 148],
    floodlightIntensity: 2.4,
    membraneEmissiveIntensity: 0.34,
    suiteGlowIntensity: 0.92,
  },
  night: {
    label: 'Matchday Floodlit',
    skyTop: '#02050b',
    skyHorizon: '#0e1d36',
    fogColor: '#060a14',
    ambientIntensity: 0.44,
    sunColor: '#cfe0ff',
    sunIntensity: 0.95,
    sunPosition: [95, 215, 110],
    floodlightIntensity: 4.8,
    membraneEmissiveIntensity: 0.56,
    suiteGlowIntensity: 1.35,
  },
};

/**
 * Generates an authentic Narendra Modi Stadium dual-tier seat color palette
 * derived from interior bowl references:
 * - Lower Bowl: cohesive vibrant red-orange & saffron spectator blocks with subtle section tone depth.
 * - Upper Bowl: iconic 12-peak diagonal chevron wave combining deep royal navy blue, vibrant orange bands, and marigold yellow triangles.
 */
export function resolveNmsSeatColorHex(
  bayIndex: number,
  rowIndex: number,
  isUpperTier: boolean,
  colFraction = 0.5,
  totalRows = isUpperTier ? 24 : 19,
): number {
  const rowFrac = Math.min(1, Math.max(0, rowIndex / Math.max(1, totalRows - 1)));

  if (isUpperTier) {
    // 48 bays / 4 bays per peak = 12 geometric chevron peaks around upper bowl
    const cyclePhase = (((bayIndex + colFraction) % 4) + 4) % 4 / 4;
    const triWave = 1 - Math.abs(cyclePhase * 2 - 1); // 0 at cycle seam -> 1 at peak center
    const ridge = 0.14 + triWave * 0.72;

    if (rowFrac > ridge + 0.08) {
      return 0x1e40af; // Deep royal navy blue upper backdrop
    }
    if (rowFrac > ridge - 0.14) {
      return 0xe85d1a; // Saffron-orange diagonal chevron band
    }
    if (triWave > 0.34 && rowFrac > 0.16) {
      return 0xf59e0b; // Golden marigold chevron core triangle
    }
    if (rowIndex <= 1) {
      return 0xe85d1a; // Lower orange edge border along fascia
    }
    return 0x1e40af; // Deep royal blue lower corner pocket
  }

  // Lower tier: vibrant continuous red-orange & saffron spectator blocks with subtle bay shade articulation
  if (bayIndex % 6 === 2 && rowFrac > 0.75) {
    return 0xe85d1a;
  }
  const lowerTone = bayIndex % 3;
  if (lowerTone === 0) return 0xe04a1b; // Vibrant stadium red-orange
  if (lowerTone === 1) return 0xe85d1a; // Bright saffron-orange
  return 0xd63e1a; // Deeper terracotta red-orange
}
