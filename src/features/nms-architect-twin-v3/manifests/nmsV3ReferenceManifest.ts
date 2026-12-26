/**
 * Primary-source research & provenance manifest for Narendra Modi Stadium
 * Architectural Digital Twin v3.
 *
 * Strictly distinguishes verified public specifications, reference-derived
 * engineering concepts, estimated procedural geometry, and unavailable CAD data.
 * Never claims official BIM/CAD survey accuracy.
 */

export type V3ConfidenceLevel =
  | 'VERIFIED'
  | 'REFERENCE_DERIVED'
  | 'ESTIMATED'
  | 'UNAVAILABLE';

export interface NmsV3SourceReference {
  id: string;
  title: string;
  publisher: string;
  url: string;
  yearOrEdition: string;
  confidence: V3ConfidenceLevel;
  keyFactsExtracted: readonly string[];
}

export const NMS_V3_PRIMARY_SOURCES: readonly NmsV3SourceReference[] = [
  {
    id: 'SRC-GCA-OFFICIAL',
    title: 'Narendra Modi Stadium — Official Venue Specifications',
    publisher: 'Gujarat Cricket Association (GCA)',
    url: 'https://gujaratcricketassociation.com/narendra-modi-stadium/',
    yearOrEdition: 'Current Official Portal',
    confidence: 'VERIFIED',
    keyFactsExtracted: [
      'Official current listed seating capacity: 132,000 spectators.',
      'Field size specification: 180 yards × 150 yards (~164.59 m × 137.16 m oval).',
      'Site area: 63 acres (~254,952 m²).',
      '76 corporate boxes (approximately 25 seats each).',
      'Four entry points, four team dressing rooms, indoor cricket academy with 6 indoor practice pitches, 3 outdoor practice grounds.',
    ],
  },
  {
    id: 'SRC-POPULOUS',
    title: 'Narendra Modi Stadium Architectural Showcase',
    publisher: 'Populous (Lead Architect)',
    url: 'https://populous.com/showcases/narendra-modi-stadium',
    yearOrEdition: 'Official Project Showcase',
    confidence: 'VERIFIED',
    keyFactsExtracted: [
      'Two-tier symmetrical seating bowl enabling lower-tier-only smaller events.',
      'Single large concourse serving both tiers for rapid crowd flow.',
      '12 m elevated pedestrian podium approached via sweeping North ramp.',
      'Unobstructed 360-degree spectator sightlines via parametric bowl geometry.',
      'Historical design reference notes 110,000 capacity (superseded by current 132,000 GCA/BCCI listing).',
    ],
  },
  {
    id: 'SRC-WPM-ROOF',
    title: 'Narendra Modi Stadium Roof Design',
    publisher: 'Walter P Moore (Roof Structural Engineer)',
    url: 'https://www.walterpmoore.com/projects/narendra-modi-stadium-roof-design',
    yearOrEdition: 'Official Engineering Project',
    confidence: 'VERIFIED',
    keyFactsExtracted: [
      'Lightweight PTFE-coated fiberglass tensile membrane roof.',
      'Approximately 30-metre cantilever projection over upper seating bowl.',
      'Two-chord structural steel outer compression ring with integrated lower-chord rainwater gutter.',
      'Single-looped inner tension cable ring.',
      'Pre-stretched radial cables creating alternating ridge and valley membrane panels.',
      'Roof structurally separated from heavy reinforced concrete bowl for Seismic Zone III resilience.',
    ],
  },
  {
    id: 'SRC-WPM-DESIGN',
    title: 'Designing Narendra Modi Stadium',
    publisher: 'Walter P Moore (Structural Engineering Perspectives)',
    url: 'https://www.walterpmoore.com/perspectives/designing-narendra-modi-stadium',
    yearOrEdition: 'Engineering Commentary',
    confidence: 'REFERENCE_DERIVED',
    keyFactsExtracted: [
      'Seismic Zone III lateral load strategy driving lightweight roof separation.',
      'Perimeter steel Y-shaped/V-shaped roof support framing transferring gravity & lateral loads to concourse concrete.',
    ],
  },
  {
    id: 'SRC-PIB-1700231',
    title: 'Motera / Narendra Modi Stadium Technical Specifications',
    publisher: 'Press Information Bureau (Government of India)',
    url: 'https://www.pib.gov.in/PressReleasePage.aspx?PRID=1700231&lang=2&reg=48',
    yearOrEdition: 'PRID 1700231',
    confidence: 'VERIFIED',
    keyFactsExtracted: [
      '132,000 seating capacity; 63 acres land area; 238,714 m² total stadium area.',
      'Architect: Populous; Main Contractor: Larsen & Toubro (L&T); PMC: STUP Consultants.',
      'Precast concrete Y-columns (~260 tonnes each); 114,126 m³ concrete; 13,306 MT reinforcement.',
      '11 central pitches with red and black soil combinations; sub-soil drainage clearing rain within 30 minutes.',
      'Perimeter roof-mounted shadowless LED floodlights (700 units/hr vs 1,350 traditional high-mast).',
      '4 team dressing rooms with two gymnasiums.',
    ],
  },
  {
    id: 'SRC-SEI-2023',
    title: 'Roof Design and Construction of the Narendra Modi Stadium — The World’s Largest Cricket Stadium',
    publisher: 'Structural Engineering International (Vol. 33, Issue 2, 2023)',
    url: 'https://www.tandfonline.com/doi/full/10.1080/10168664.2022.2121011',
    yearOrEdition: 'Patel, Acharya & Waggoner (2023)',
    confidence: 'REFERENCE_DERIVED',
    keyFactsExtracted: [
      'Cable-net radial ridge/valley tensile roof spanning outer dual compression ring to single inner tension ring.',
      'Accelerated precast concrete bowl construction by L&T organized across 42 major structural bays (5 MT–285 MT elements).',
    ],
  },
  {
    id: 'SRC-FIELD-BOUNDARY',
    title: 'Playing Field & Match Boundary Reference Disambiguation',
    publisher: 'Public Cricket Ground Reference Compilation',
    url: 'https://gujaratcricketassociation.com/narendra-modi-stadium/',
    yearOrEdition: 'Disambiguated Specification',
    confidence: 'REFERENCE_DERIVED',
    keyFactsExtracted: [
      'GCA field size 180 yd × 150 yd (164.59 m × 137.16 m) describes the overall oval playing surface.',
      'Typical match boundary ropes measure ~75–76 m straight and ~70 m square depending on which of the 11 strips is used.',
      'Standard cricket pitch strip between stumps is 22 yards (20.12 m); total prepared strip ~22.56 m.',
    ],
  },
] as const;

export const NMS_V3_CAPACITY_DISCREPANCY = {
  currentListedCapacity: 132_000,
  currentAuthority: 'Gujarat Cricket Association / BCCI / PIB PRID 1700231',
  historicalDesignCapacity: 110_000,
  historicalAuthority: 'Early Populous / pre-inauguration design publications',
  proceduralGeometryChairCount: 47_904,
  note:
    'Current official sources list 132,000 spectators, whereas historical design briefs cite 110,000. Procedural 3D seats (47,904 instanced meshes reused from v2 for real-time WebGL performance) are ESTIMATED visualization geometry and MUST NOT be treated or sold as official bookable inventory.',
} as const;

export const NMS_V3_UNAVAILABLE_DATA: readonly string[] = [
  'Official surveyed CAD/BIM coordinates and exact structural member section dimensions.',
  'Official seat-by-seat numbering, exact row counts per block, and verified stand boundary polygons.',
  'Exact internal room layouts for the 4 dressing rooms, gymnasiums, and 6 indoor practice pitches.',
  'Surveyed gate turnstile polygons and real-time operational statuses.',
] as const;
