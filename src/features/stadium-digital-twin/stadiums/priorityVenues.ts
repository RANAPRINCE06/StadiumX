import type { PriorityVenueId, StadiumArchitecturalSpec } from '../registry/stadiumRegistryTypes';

/**
 * Distinct, research-informed architectural specifications for the 4 new
 * Milestone 3 priority venues (Eden Gardens, Wankhede, M. Chinnaswamy, HPCA Dharamshala).
 *
 * Narendra Modi Stadium (`nms-ahm`) delegates directly to the untouched existing
 * NMS v1 / v2 / v3 implementations.
 *
 * Every stand geometry, roof silhouette, floodlight style, seat color palette,
 * and surrounding environment is distinct to its venue — never generic clones.
 */

export const EDEN_GARDENS_SPEC: StadiumArchitecturalSpec = {
  venueId: 'eden-gardens',
  registryId: 'ind-eden-gardens',
  code: 'EDEN-CCU',
  name: 'Eden Gardens',
  city: 'Kolkata',
  stateOrUT: 'West Bengal',
  modelVersion: '1.0.0-reference-estimated',
  aspectZ: 1.08,
  fieldRadiusX: 67.0,
  fieldRadiusZ: 77.0,
  boundaryRopeRadiusX: 66.0,
  boundaryRopeRadiusZ: 76.0,
  eyeHeightAboveSeatMeters: 1.18,
  seatPanHeightMeters: 0.24,
  floodlightTowerCount: 4, // Verified per Cricket Association of Bengal (4 LED high-mast towers)
  floodlightStyle: 'tall_mast',
  roofStyle: 'cantilever_steel',
  environmentStyle: 'historic_park',
  exteriorColor: '#CBD5E1',
  concreteColor: '#B8C1CC',
  roofColor: '#E2E8F0',
  accentColor: '#1E3A8A',
  grassPrimaryColor: '#2F7D3E',
  grassStripeColor: '#378C46',
  skyDayTop: '#0F1C2E',
  skyDayHorizon: '#1D334C',
  fogDayColor: '#1C2D42',
  stands: [
    { id: 'clubhouse', name: 'Dr. B.C. Roy Club House', shortLabel: 'Club House', tier: 2, startAngleRad: Math.PI * 1.32, endAngleRad: Math.PI * 1.68, innerRadiusX: 78, outerRadiusX: 98, baseElevationY: 2.2, topElevationY: 16.5, rows: 16, seatsPerRow: 56, seatColorHex: '#D97706', hasRoofOverhang: true, isPavilion: true },
    { id: 'blk-bc-l', name: 'Blocks B–D Lower', shortLabel: 'Blocks B–D (L)', tier: 1, startAngleRad: Math.PI * 1.72, endAngleRad: Math.PI * 2.24, innerRadiusX: 79, outerRadiusX: 102, baseElevationY: 1.6, topElevationY: 12.2, rows: 18, seatsPerRow: 74, seatColorHex: '#2563EB', hasRoofOverhang: false },
    { id: 'blk-bc-u', name: 'Blocks B–D Upper', shortLabel: 'Blocks B–D (U)', tier: 3, startAngleRad: Math.PI * 1.72, endAngleRad: Math.PI * 2.24, innerRadiusX: 101, outerRadiusX: 125, baseElevationY: 15.8, topElevationY: 31.0, rows: 18, seatsPerRow: 82, seatColorHex: '#4C1D95', hasRoofOverhang: true },
    { id: 'high-court-l', name: 'High Court End Lower (E–H)', shortLabel: 'High Court (L)', tier: 1, startAngleRad: Math.PI * 0.28, endAngleRad: Math.PI * 0.72, innerRadiusX: 79, outerRadiusX: 103, baseElevationY: 1.6, topElevationY: 12.4, rows: 18, seatsPerRow: 68, seatColorHex: '#16A34A', hasRoofOverhang: false },
    { id: 'high-court-u', name: 'High Court End Upper (E–H)', shortLabel: 'High Court (U)', tier: 3, startAngleRad: Math.PI * 0.28, endAngleRad: Math.PI * 0.72, innerRadiusX: 102, outerRadiusX: 127, baseElevationY: 16.0, topElevationY: 31.4, rows: 18, seatsPerRow: 76, seatColorHex: '#0EA5E9', hasRoofOverhang: true },
    { id: 'blk-jk-l', name: 'Blocks J–L Lower', shortLabel: 'Blocks J–L (L)', tier: 1, startAngleRad: Math.PI * 0.76, endAngleRad: Math.PI * 1.28, innerRadiusX: 79, outerRadiusX: 102, baseElevationY: 1.6, topElevationY: 12.2, rows: 18, seatsPerRow: 74, seatColorHex: '#EA580C', hasRoofOverhang: false },
    { id: 'blk-jk-u', name: 'Blocks J–L Upper', shortLabel: 'Blocks J–L (U)', tier: 3, startAngleRad: Math.PI * 0.76, endAngleRad: Math.PI * 1.28, innerRadiusX: 101, outerRadiusX: 125, baseElevationY: 15.8, topElevationY: 31.0, rows: 18, seatsPerRow: 82, seatColorHex: '#1E40AF', hasRoofOverhang: true },
  ],
  verifiedFacts: [
    'Official current seating capacity: ~68,000 (CAB / post-2011 renovation).',
    'Historic ends: Pavilion End & High Court End; iconic Dr. B.C. Roy Club House.',
    'Square boundaries ~66–68 m; straight boundaries ~76–78 m.',
    'Tubular steel cantilevered roof ring & 4 tall LED floodlight masts (CAB verified).',
  ],
  estimatedAssumptions: [
    'Exact block-by-block concrete riser elevations and steel truss member sections are estimated.',
    'Instanced procedural seats represent visualization geometry only (NOT official inventory).',
  ],
  unavailableData: [
    'Surveyed CAD/BIM drawings for individual Blocks B–L and Dr. B.C. Roy Club House interiors.',
    'Official seat-by-seat numbering polygons and turnstile coordinates.',
  ],
  overallProvenance: 'ESTIMATED_REFERENCE',
};

export const WANKHEDE_SPEC: StadiumArchitecturalSpec = {
  venueId: 'wankhede',
  registryId: 'ind-wankhede',
  code: 'WANKHEDE-BOM',
  name: 'Wankhede Stadium',
  city: 'Mumbai',
  stateOrUT: 'Maharashtra',
  modelVersion: '1.0.0-reference-estimated',
  aspectZ: 1.04,
  fieldRadiusX: 64.0,
  fieldRadiusZ: 69.5,
  boundaryRopeRadiusX: 63.0,
  boundaryRopeRadiusZ: 68.5,
  eyeHeightAboveSeatMeters: 1.19,
  seatPanHeightMeters: 0.23,
  floodlightTowerCount: 4, // Verified per CricWindow / structural docs (4 large anti-glare masts)
  floodlightStyle: 'slender_mast',
  roofStyle: 'folded_teflon',
  environmentStyle: 'urban_coastal',
  exteriorColor: '#E5E7EB',
  concreteColor: '#CBD5E1',
  roofColor: '#F8FAFC',
  accentColor: '#0284C7',
  grassPrimaryColor: '#2E7D3F',
  grassStripeColor: '#3B914B',
  skyDayTop: '#0A1A2F',
  skyDayHorizon: '#163A5C',
  fogDayColor: '#14304C',
  stands: [
    // Tier 1 / Lower Bowl (360° steep oval with crisp vomitory gaps; non-overlapping sweeps)
    { id: 'vijay-merchant', name: 'Vijay Merchant Pavilion (South Lower)', shortLabel: 'Vijay Merchant', tier: 1, startAngleRad: Math.PI * 1.36, endAngleRad: Math.PI * 1.64, innerRadiusX: 72.5, outerRadiusX: 91.5, baseElevationY: 1.4, topElevationY: 11.4, rows: 16, seatsPerRow: 124, seatColorHex: '#0284C7', hasRoofOverhang: false, isPavilion: true },
    { id: 'gavaskar-l', name: 'Sunil Gavaskar Stand (Lower Tier — East)', shortLabel: 'Gavaskar (L)', tier: 1, startAngleRad: Math.PI * 1.68, endAngleRad: Math.PI * 2.18, innerRadiusX: 72.5, outerRadiusX: 92.0, baseElevationY: 1.4, topElevationY: 11.6, rows: 24, seatsPerRow: 176, seatColorHex: '#1D4ED8', hasRoofOverhang: false },
    { id: 'divecha-l', name: 'Divecha / North-East Stand (Lower Tier)', shortLabel: 'Divecha (L)', tier: 1, startAngleRad: Math.PI * 0.22, endAngleRad: Math.PI * 0.48, innerRadiusX: 72.5, outerRadiusX: 91.5, baseElevationY: 1.4, topElevationY: 11.4, rows: 16, seatsPerRow: 135, seatColorHex: '#0EA5E9', hasRoofOverhang: false },
    { id: 'north-l', name: 'North Stand (Lower Tier)', shortLabel: 'North (L)', tier: 1, startAngleRad: Math.PI * 0.52, endAngleRad: Math.PI * 0.78, innerRadiusX: 72.5, outerRadiusX: 92.0, baseElevationY: 1.4, topElevationY: 11.6, rows: 20, seatsPerRow: 136, seatColorHex: '#F59E0B', hasRoofOverhang: false },
    { id: 'sachin-l', name: 'Sachin Tendulkar Stand (Lower Tier — West)', shortLabel: 'Sachin (L)', tier: 1, startAngleRad: Math.PI * 0.82, endAngleRad: Math.PI * 1.32, innerRadiusX: 72.5, outerRadiusX: 92.0, baseElevationY: 1.4, topElevationY: 11.6, rows: 26, seatsPerRow: 178, seatColorHex: '#2563EB', hasRoofOverhang: false },

    // Tier 2 / Club, Corporate, Media & Hospitality Ring + Tier 3 / Upper Bowl (sum = 33,108 EXACT)
    { id: 'garware', name: 'Garware Pavilion (Club, Corporate & Media Tier)', shortLabel: 'Garware Pav.', tier: 2, startAngleRad: Math.PI * 1.36, endAngleRad: Math.PI * 1.54, innerRadiusX: 90.0, outerRadiusX: 111.0, baseElevationY: 14.8, topElevationY: 26.8, rows: 18, seatsPerRow: 122, seatColorHex: '#0284C7', hasRoofOverhang: true, isPavilion: true },
    { id: 'presidents-mca', name: "President's Box & MCA Clubhouse", shortLabel: "President's / MCA", tier: 2, startAngleRad: Math.PI * 1.56, endAngleRad: Math.PI * 1.66, innerRadiusX: 90.0, outerRadiusX: 109.5, baseElevationY: 14.8, topElevationY: 25.4, rows: 14, seatsPerRow: 106, seatColorHex: '#F97316', hasRoofOverhang: true, isPavilion: true },
    { id: 'mca-se-wing', name: 'MCA South-East Hospitality Wing', shortLabel: 'MCA Wing', tier: 2, startAngleRad: Math.PI * 1.68, endAngleRad: Math.PI * 1.79, innerRadiusX: 90.0, outerRadiusX: 110.5, baseElevationY: 14.8, topElevationY: 26.2, rows: 16, seatsPerRow: 125, seatColorHex: '#0369A1', hasRoofOverhang: true, isPavilion: true },
    { id: 'gavaskar-u', name: 'Sunil Gavaskar Stand (Upper Tier — East)', shortLabel: 'Gavaskar (U)', tier: 3, startAngleRad: Math.PI * 1.81, endAngleRad: Math.PI * 2.20, innerRadiusX: 91.0, outerRadiusX: 114.0, baseElevationY: 15.2, topElevationY: 30.8, rows: 24, seatsPerRow: 172, seatColorHex: '#0EA5E9', hasRoofOverhang: true },
    { id: 'divecha-vengsarkar-u', name: 'Dilip Vengsarkar / Divecha Pavilion (North Upper)', shortLabel: 'Vengsarkar / Divecha', tier: 3, startAngleRad: Math.PI * 0.24, endAngleRad: Math.PI * 0.76, innerRadiusX: 91.0, outerRadiusX: 113.5, baseElevationY: 15.2, topElevationY: 30.6, rows: 20, seatsPerRow: 140, seatColorHex: '#1D4ED8', hasRoofOverhang: true, isPavilion: true },
    { id: 'sachin-u', name: 'Sachin Tendulkar Stand (Upper Tier — West)', shortLabel: 'Sachin (U)', tier: 3, startAngleRad: Math.PI * 0.80, endAngleRad: Math.PI * 1.32, innerRadiusX: 91.0, outerRadiusX: 114.0, baseElevationY: 15.2, topElevationY: 30.8, rows: 26, seatsPerRow: 184, seatColorHex: '#F97316', hasRoofOverhang: true },
  ],
  verifiedFacts: [
    'Official capacity: ~33,108 spectators (MCA post-2011 renovation).',
    'Architects: Shashi Prabhu & Associates + P.K. Das (2011 World Cup upgrade); built by L&T.',
    'Suspended pillar-less PTFE-coated glass fabric roof (~22–25 m cantilever) allowing Arabian Sea breeze ventilation.',
    'Compact urban Mumbai plot (~35,000 m²); BCCI headquarters.',
  ],
  estimatedAssumptions: [
    'Individual folded canopy wave profile and stand arc sweep angles are reference-derived estimates.',
    'Arabian Sea coastal horizon tone is atmospheric context only.',
  ],
  unavailableData: [
    'Surveyed CAD structural coordinates of Shashi Prabhu / Mahimtura Consultants trusses.',
    'Official seat numbering per block and corporate box interior plans.',
  ],
  overallProvenance: 'ESTIMATED_REFERENCE',
};

export const CHINNASWAMY_SPEC: StadiumArchitecturalSpec = {
  venueId: 'chinnaswamy',
  registryId: 'ind-chinnaswamy',
  code: 'CHINNASWAMY-BLR',
  name: 'M. Chinnaswamy Stadium',
  city: 'Bengaluru',
  stateOrUT: 'Karnataka',
  modelVersion: '1.0.0-reference-estimated',
  aspectZ: 1.05,
  fieldRadiusX: 62.0,
  fieldRadiusZ: 67.0,
  boundaryRopeRadiusX: 61.0,
  boundaryRopeRadiusZ: 66.0,
  eyeHeightAboveSeatMeters: 1.18,
  seatPanHeightMeters: 0.23,
  floodlightTowerCount: 4, // Verified per KSCA (4 modern unipole high-mast towers)
  floodlightStyle: 'angled_mast',
  roofStyle: 'tensile_solar',
  environmentStyle: 'garden_city_trees',
  exteriorColor: '#D6D3D1',
  concreteColor: '#C4C9D2',
  roofColor: '#F1F5F9',
  accentColor: '#DC2626',
  grassPrimaryColor: '#2D863D',
  grassStripeColor: '#379848',
  skyDayTop: '#0E1B2A',
  skyDayHorizon: '#1E3A4C',
  fogDayColor: '#192F40',
  stands: [
    { id: 'pavilion', name: 'KSCA Pavilion Stand (P1–P4)', shortLabel: 'Pavilion', tier: 2, startAngleRad: Math.PI * 1.28, endAngleRad: Math.PI * 1.72, innerRadiusX: 72, outerRadiusX: 94, baseElevationY: 1.8, topElevationY: 18.2, rows: 15, seatsPerRow: 54, seatColorHex: '#DC2626', hasRoofOverhang: true, isPavilion: true },
    { id: 'east-solar-l', name: 'East / G Stand Lower (Solar Roof)', shortLabel: 'East Solar (L)', tier: 1, startAngleRad: Math.PI * 1.76, endAngleRad: Math.PI * 2.24, innerRadiusX: 72, outerRadiusX: 91, baseElevationY: 1.4, topElevationY: 10.6, rows: 15, seatsPerRow: 62, seatColorHex: '#B91C1C', hasRoofOverhang: false },
    { id: 'east-solar-u', name: 'East / G Stand Upper (400 kW Solar Array)', shortLabel: 'East Solar (U)', tier: 2, startAngleRad: Math.PI * 1.76, endAngleRad: Math.PI * 2.24, innerRadiusX: 90, outerRadiusX: 112, baseElevationY: 13.4, topElevationY: 26.8, rows: 16, seatsPerRow: 66, seatColorHex: '#1F2937', hasRoofOverhang: true, hasSolarArray: true },
    { id: 'dravid-end', name: 'Rahul Dravid End Stands', shortLabel: 'Dravid End', tier: 2, startAngleRad: Math.PI * 0.28, endAngleRad: Math.PI * 0.72, innerRadiusX: 72, outerRadiusX: 106, baseElevationY: 1.5, topElevationY: 23.0, rows: 18, seatsPerRow: 62, seatColorHex: '#DC2626', hasRoofOverhang: true },
    { id: 'west-block', name: 'West Block & North Stands', shortLabel: 'West Block', tier: 2, startAngleRad: Math.PI * 0.76, endAngleRad: Math.PI * 1.24, innerRadiusX: 72, outerRadiusX: 106, baseElevationY: 1.5, topElevationY: 23.0, rows: 18, seatsPerRow: 62, seatColorHex: '#334155', hasRoofOverhang: true },
  ],
  verifiedFacts: [
    'Official capacity: ~40,000 spectators (KSCA / ICC).',
    'World’s first solar-powered cricket stadium: 400 kW (>1,400 panels) rooftop PV array over Eastern stands.',
    'Elevated ~920 m altitude; adjacent to Cubbon Park greenery.',
    'Anil Kumble End & Rahul Dravid End; 4 modern unipole floodlight towers (KSCA).',
  ],
  estimatedAssumptions: [
    'Solar panel module grid and Cubbon Park perimeter tree cluster placement are stylized reference estimates.',
    'Seat counts and tier elevations are visualization geometry only.',
  ],
  unavailableData: [
    'Surveyed CAD structural geometry and exact stand-by-stand seat numbering.',
  ],
  overallProvenance: 'ESTIMATED_REFERENCE',
};

export const HPCA_DHARAMSHALA_SPEC: StadiumArchitecturalSpec = {
  venueId: 'hpca-dharamshala',
  registryId: 'ind-hpca-dharamshala',
  code: 'HPCA-DHM',
  name: 'HPCA Cricket Stadium',
  city: 'Dharamshala',
  stateOrUT: 'Himachal Pradesh',
  modelVersion: '1.0.0-reference-estimated',
  aspectZ: 1.07,
  fieldRadiusX: 67.0,
  fieldRadiusZ: 72.5,
  boundaryRopeRadiusX: 66.5,
  boundaryRopeRadiusZ: 71.8,
  eyeHeightAboveSeatMeters: 1.18,
  seatPanHeightMeters: 0.23,
  floodlightTowerCount: 4,
  floodlightStyle: 'slender_mast',
  roofStyle: 'tibetan_sloping',
  environmentStyle: 'himalayan_dhauladhar',
  exteriorColor: '#E2E8F0',
  concreteColor: '#CBD5E1',
  roofColor: '#991B1B',
  accentColor: '#B91C1C',
  grassPrimaryColor: '#2F8546',
  grassStripeColor: '#3C9A55',
  skyDayTop: '#0F2540',
  skyDayHorizon: '#3B6E9C',
  fogDayColor: '#2E5377',
  stands: [
    { id: 'tibetan-pav', name: 'Main Tibetan-Style Pavilion', shortLabel: 'Main Pavilion', tier: 2, startAngleRad: Math.PI * 1.26, endAngleRad: Math.PI * 1.74, innerRadiusX: 78, outerRadiusX: 100, baseElevationY: 1.8, topElevationY: 13.8, rows: 14, seatsPerRow: 52, seatColorHex: '#DC2626', hasRoofOverhang: true, isPavilion: true },
    { id: 'east-stand', name: 'East Wing Sloping Roof Stand', shortLabel: 'East Stand', tier: 1, startAngleRad: Math.PI * 1.78, endAngleRad: Math.PI * 2.22, innerRadiusX: 78, outerRadiusX: 99, baseElevationY: 1.2, topElevationY: 11.4, rows: 15, seatsPerRow: 56, seatColorHex: '#B91C1C', hasRoofOverhang: true },
    { id: 'west-stand', name: 'West Wing Sloping Roof Stand', shortLabel: 'West Stand', tier: 1, startAngleRad: Math.PI * 0.78, endAngleRad: Math.PI * 1.22, innerRadiusX: 78, outerRadiusX: 99, baseElevationY: 1.2, topElevationY: 11.4, rows: 15, seatsPerRow: 56, seatColorHex: '#15803D', hasRoofOverhang: true },
    // Lower north open mountain bank preserving unobstructed Dhauladhar sightlines!
    { id: 'north-bank', name: 'North Open Mountain Bank (Dhauladhar View)', shortLabel: 'Mountain Bank', tier: 1, startAngleRad: Math.PI * 0.30, endAngleRad: Math.PI * 0.70, innerRadiusX: 78, outerRadiusX: 94, baseElevationY: 1.0, topElevationY: 7.2, rows: 10, seatsPerRow: 44, seatColorHex: '#E11D48', hasRoofOverhang: false },
  ],
  verifiedFacts: [
    'Official capacity: ~21,200–23,000 spectators (HPCA / Wikipedia).',
    'Altitude: 1,457 m (4,780 ft) above sea level — framed by snow-capped Dhauladhar Himalayan range.',
    'Blend of Tibetan & Himachali pitched red/crimson sloping roofs.',
    'Intimate open bowl with zero perimeter spectator fences.',
  ],
  estimatedAssumptions: [
    'Dhauladhar ridge geometry is an artistic reference-derived Himalayan horizon silhouette (NOT DEM-surveyed LiDAR).',
    'No fences are placed around the seating bowl toe, preserving the real venue character.',
  ],
  unavailableData: [
    'Surveyed terrain DEM elevation mesh and exact pavilion CAD drawings.',
    'Official seat-by-seat block inventory.',
  ],
  overallProvenance: 'ESTIMATED_REFERENCE',
};

export const PRIORITY_VENUE_SPECS: Readonly<
  Record<Exclude<PriorityVenueId, 'nms-ahm'>, StadiumArchitecturalSpec>
> = {
  'eden-gardens': EDEN_GARDENS_SPEC,
  wankhede: WANKHEDE_SPEC,
  chinnaswamy: CHINNASWAMY_SPEC,
  'hpca-dharamshala': HPCA_DHARAMSHALA_SPEC,
};

export const PRIORITY_VENUE_IDS: readonly PriorityVenueId[] = [
  'nms-ahm',
  'eden-gardens',
  'wankhede',
  'chinnaswamy',
  'hpca-dharamshala',
];
