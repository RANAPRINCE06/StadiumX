import type { V3ConfidenceLevel } from './nmsV3ReferenceManifest';

export type V3ValidationStatus =
  | 'VALIDATED_AGAINST_SOURCE'
  | 'CORRECTED_IN_V3'
  | 'PRESERVED_ESTIMATED'
  | 'UNAVAILABLE';

export interface NmsV3MeasurementRecord {
  id: string;
  component: string;
  sourceId: string;
  v1Value: string;
  v2Value: string;
  v3Value: string;
  confidence: V3ConfidenceLevel;
  validationStatus: V3ValidationStatus;
  assumptions: string;
}

export const NMS_V3_MEASUREMENT_MANIFEST: readonly NmsV3MeasurementRecord[] = [
  {
    id: 'CMP-FIELD-OVAL',
    component: 'Playing Field Oval (180 yd × 150 yd)',
    sourceId: 'SRC-GCA-OFFICIAL',
    v1Value: 'Approx. circular ~150 m',
    v2Value: '148 m × 164 m (r=74 × 82 m)',
    v3Value: '137.16 m × 164.59 m (r=68.58 × 82.30 m)',
    confidence: 'VERIFIED',
    validationStatus: 'CORRECTED_IN_V3',
    assumptions: 'Converted exactly from GCA 150 yd × 180 yd (1 yd = 0.9144 m).',
  },
  {
    id: 'CMP-BOUNDARY-ROPE',
    component: 'Match Boundary Rope (Straight / Square)',
    sourceId: 'SRC-FIELD-BOUNDARY',
    v1Value: 'Not distinguished from field edge',
    v2Value: 'Single perimeter ring',
    v3Value: '~75.5 m straight / ~70.0 m square (distinct rope)',
    confidence: 'REFERENCE_DERIVED',
    validationStatus: 'CORRECTED_IN_V3',
    assumptions: 'Varies by selected strip among 11 pitches; shown for center strip.',
  },
  {
    id: 'CMP-PITCH-SQUARE',
    component: 'Central 11-Strip Red/Black Soil Square',
    sourceId: 'SRC-PIB-1700231',
    v1Value: 'Single pitch strip',
    v2Value: '11-strip stylized square',
    v3Value: '11 alternating red/black strips, 20.12 m stumps (22 yd)',
    confidence: 'VERIFIED',
    validationStatus: 'VALIDATED_AGAINST_SOURCE',
    assumptions: 'Strip lateral spacing is estimated; length between creases exact 22 yd.',
  },
  {
    id: 'CMP-STRUCT-BAYS',
    component: 'Major Precast Structural Bays & Y-Columns',
    sourceId: 'SRC-SEI-2023',
    v1Value: 'Unsegmented ring',
    v2Value: '48 bays (arbitrary)',
    v3Value: '42 major structural bays with precast Y-columns (~260 t ref.)',
    confidence: 'REFERENCE_DERIVED',
    validationStatus: 'CORRECTED_IN_V3',
    assumptions: 'Bay count derived from L&T precast engineering docs; member steel thickness estimated.',
  },
  {
    id: 'CMP-ROOF-CANTILEVER',
    component: 'PTFE Tensile Roof Cantilever Span',
    sourceId: 'SRC-WPM-ROOF',
    v1Value: 'Solid flat canopy ring',
    v2Value: '~56 m span (165 m → 109 m, overspanned)',
    v3Value: '30.0 m cantilever (162 m → 132 m radial wave membrane)',
    confidence: 'VERIFIED',
    validationStatus: 'CORRECTED_IN_V3',
    assumptions: 'Matches Walter P Moore documented ~30 m cantilever projection.',
  },
  {
    id: 'CMP-ROOF-ISOLATION',
    component: 'Roof Seismic Isolation & Ring System',
    sourceId: 'SRC-WPM-ROOF',
    v1Value: 'Attached solid canopy',
    v2Value: 'Minimal clearance',
    v3Value: 'Dual-chord outer compression ring + gutter, inner tension cable ring, 2.2 m Zone III gap',
    confidence: 'REFERENCE_DERIVED',
    validationStatus: 'CORRECTED_IN_V3',
    assumptions: 'Gap height stylized for clear visual legibility of structural independence.',
  },
  {
    id: 'CMP-PODIUM-ELEV',
    component: 'Elevated Pedestrian Podium & North Ramp',
    sourceId: 'SRC-POPULOUS',
    v1Value: 'Ground slab',
    v2Value: '8.5 m podium height',
    v3Value: '12.0 m elevated podium (open center) + sweeping North ramp',
    confidence: 'REFERENCE_DERIVED',
    validationStatus: 'CORRECTED_IN_V3',
    assumptions: 'Populous cites 12 m North ramp approach; outer plaza footprint estimated.',
  },
  {
    id: 'CMP-CORP-BOXES',
    component: 'Corporate Hospitality Boxes',
    sourceId: 'SRC-GCA-OFFICIAL',
    v1Value: 'Continuous ribbon',
    v2Value: 'Stylized glazing band',
    v3Value: '76 individually segmented hospitality box bays (25 seats ref.)',
    confidence: 'VERIFIED',
    validationStatus: 'CORRECTED_IN_V3',
    assumptions: 'Count matches GCA (76); individual box interior finishes unavailable.',
  },
  {
    id: 'CMP-LED-HALO',
    component: 'Shadowless Roof-Edge LED Floodlights',
    sourceId: 'SRC-PIB-1700231',
    v1Value: 'Generic emissive ring',
    v2Value: 'Perimeter LED ring (no masts)',
    v3Value: '42 roof-ring LED luminaire banks (zero high-mast poles, 700 u/hr ref.)',
    confidence: 'VERIFIED',
    validationStatus: 'VALIDATED_AGAINST_SOURCE',
    assumptions: 'Mounting follows inner tension ring profile; fixture wattage optical sim is artistic.',
  },
  {
    id: 'CMP-EXT-FACADE',
    component: 'Eye-Shaped / Sculpted Exterior Facade',
    sourceId: 'SRC-POPULOUS',
    v1Value: 'Simple extruded wall',
    v2Value: 'Circular louver ring',
    v3Value: 'Sculpted undulating eye-shaped cladding fins + 4 entry portals',
    confidence: 'REFERENCE_DERIVED',
    validationStatus: 'CORRECTED_IN_V3',
    assumptions: 'Profile interpreted from aerial and perimeter photography.',
  },
  {
    id: 'CMP-PRACTICE-GROUNDS',
    component: 'Site Area (63 ac) & 3 Outdoor Practice Grounds',
    sourceId: 'SRC-GCA-OFFICIAL',
    v1Value: 'Absent',
    v2Value: 'Stylized campus apron',
    v3Value: '63-acre reference footprint (~254,952 m²) + 3 outdoor practice ovals',
    confidence: 'VERIFIED',
    validationStatus: 'CORRECTED_IN_V3',
    assumptions: 'Outdoor ground placement is schematic relative to main oval.',
  },
  {
    id: 'CMP-SEATING-COUNT',
    component: 'Individual Spectator Chairs (Procedural)',
    sourceId: 'SRC-GCA-OFFICIAL',
    v1Value: '12,816 instanced seats',
    v2Value: '47,904 instanced seats (EST.)',
    v3Value: '47,904 instanced seats reused (EST.) — official capacity 132,000',
    confidence: 'ESTIMATED',
    validationStatus: 'PRESERVED_ESTIMATED',
    assumptions: 'Performance-bounded visualization chairs; NOT official bookable seat inventory.',
  },
  {
    id: 'CMP-INTERIOR-ROOMS',
    component: 'Dressing Rooms (4), Gyms (2), Indoor Pitches (6)',
    sourceId: 'SRC-PIB-1700231',
    v1Value: 'Unavailable',
    v2Value: 'Unavailable',
    v3Value: 'Unavailable (internal CAD layouts not published)',
    confidence: 'UNAVAILABLE',
    validationStatus: 'UNAVAILABLE',
    assumptions: 'Documented as stadium specs; interior room geometry not fabricated.',
  },
] as const;

export const NMS_V3_SUMMARY_COUNTS = {
  totalComponents: NMS_V3_MEASUREMENT_MANIFEST.length,
  verified: NMS_V3_MEASUREMENT_MANIFEST.filter((m) => m.confidence === 'VERIFIED').length,
  referenceDerived: NMS_V3_MEASUREMENT_MANIFEST.filter((m) => m.confidence === 'REFERENCE_DERIVED').length,
  estimated: NMS_V3_MEASUREMENT_MANIFEST.filter((m) => m.confidence === 'ESTIMATED').length,
  unavailable: NMS_V3_MEASUREMENT_MANIFEST.filter((m) => m.confidence === 'UNAVAILABLE').length,
  correctedInV3: NMS_V3_MEASUREMENT_MANIFEST.filter((m) => m.validationStatus === 'CORRECTED_IN_V3').length,
} as const;
