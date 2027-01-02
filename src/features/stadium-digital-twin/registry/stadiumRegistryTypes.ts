/**
 * StadiumX — India Cricket Stadium Digital Twin Ecosystem
 * Core registry types with strict field-level provenance and non-bookable safeguards.
 */

export type StadiumClassification =
  | 'ACTIVE_INTERNATIONAL'
  | 'ACTIVE_DOMESTIC'
  | 'HISTORICAL'
  | 'UNDER_CONSTRUCTION'
  | 'UNVERIFIED';

export type ModelReadinessStatus =
  | '3D_READY'
  | 'RESEARCHED_ONLY'
  | 'UNVERIFIED';

export type ProvenanceConfidence =
  | 'VERIFIED'
  | 'REFERENCE_DERIVED'
  | 'ESTIMATED'
  | 'UNAVAILABLE';

export type PriorityVenueId =
  | 'nms-ahm'
  | 'eden-gardens'
  | 'wankhede'
  | 'chinnaswamy'
  | 'hpca-dharamshala'
  | 'ma-chidambaram-chennai'
  | 'arun-jaitley-delhi'
  | 'rajiv-gandhi-hyderabad'
  | 'ekana-lucknow'
  | 'mca-pune'
  | 'sawai-mansingh-jaipur'
  | 'holkar-indore';

export interface FieldProvenance<T> {
  readonly value: T;
  readonly source: string;
  readonly confidence: ProvenanceConfidence;
}

export interface StadiumBoundaryDimensions {
  readonly squareMeters: number | null;
  readonly straightMeters: number | null;
  readonly note: string;
  readonly source: string;
  readonly confidence: ProvenanceConfidence;
}

export interface IndiaStadiumRegistryEntry {
  readonly id: string;
  readonly code: string;
  readonly officialName: string;
  readonly alternateNames: readonly string[];
  readonly city: string;
  readonly stateOrUT: string;
  readonly coordinates: FieldProvenance<{ readonly lat: number; readonly lng: number }>;
  readonly capacity: FieldProvenance<number | null>;
  readonly classification: StadiumClassification;
  readonly modelStatus: ModelReadinessStatus;
  readonly modelPrioritySlug?: PriorityVenueId;
  readonly operatorOrAssociation: string;
  readonly architectureType: string;
  readonly tiersCount: number | null;
  readonly roofStructure: string;
  readonly floodlightConfig: string;
  readonly elevationMeters: number | null;
  readonly boundaryDimensions: StadiumBoundaryDimensions;
  readonly pavilionAndStands: readonly string[];
  readonly notableFeatures: readonly string[];
  readonly entryGatesNote: string;
  readonly hospitalityNote: string;
  readonly practiceFacilitiesNote: string;
  readonly primaryReferences: readonly string[];
  readonly researchNotes: string;
}

export interface StadiumStandSpec {
  readonly id: string;
  readonly name: string;
  readonly shortLabel: string;
  readonly tier: 1 | 2 | 3;
  readonly startAngleRad: number;
  readonly endAngleRad: number;
  readonly innerRadiusX: number;
  readonly outerRadiusX: number;
  readonly baseElevationY: number;
  readonly topElevationY: number;
  readonly rows: number;
  readonly seatsPerRow: number;
  readonly seatColorHex: string;
  readonly hasRoofOverhang: boolean;
  readonly isPavilion?: boolean;
  readonly hasSolarArray?: boolean;
  readonly obstructionNote?: string;
}

export interface StadiumArchitecturalSpec {
  readonly venueId: PriorityVenueId;
  readonly registryId: string;
  readonly code: string;
  readonly name: string;
  readonly city: string;
  readonly stateOrUT: string;
  readonly modelVersion: string;
  readonly aspectZ: number;
  readonly fieldRadiusX: number;
  readonly fieldRadiusZ: number;
  readonly boundaryRopeRadiusX: number;
  readonly boundaryRopeRadiusZ: number;
  readonly eyeHeightAboveSeatMeters: number;
  readonly seatPanHeightMeters: number;
  readonly floodlightTowerCount: number;
  readonly floodlightStyle: 'roof_ring' | 'tall_mast' | 'slender_mast' | 'angled_mast';
  readonly roofStyle: 'ptfe_canopy' | 'cantilever_steel' | 'folded_teflon' | 'tensile_solar' | 'tibetan_sloping' | 'hopkins_scalloped' | 'tiered_cantilever_kotla' | 'swept_wing_uppal' | 'cantilever_halo_ekana' | 'sahyadri_ridge_canopy' | 'pink_city_colonnade_canopy' | 'holkar_compact_wing';
  readonly environmentStyle: 'urban_coastal' | 'historic_park' | 'garden_city_trees' | 'himalayan_dhauladhar' | 'campus_plaza' | 'urban_heritage_kotla' | 'deccan_open_plaza' | 'gomti_green_apron' | 'deccan_hill_bowl' | 'jaipur_heritage_plaza' | 'malwa_urban_bowl';
  readonly exteriorColor: string;
  readonly concreteColor: string;
  readonly roofColor: string;
  readonly accentColor: string;
  readonly grassPrimaryColor: string;
  readonly grassStripeColor: string;
  readonly skyDayTop: string;
  readonly skyDayHorizon: string;
  readonly fogDayColor: string;
  readonly stands: readonly StadiumStandSpec[];
  readonly verifiedFacts: readonly string[];
  readonly estimatedAssumptions: readonly string[];
  readonly unavailableData: readonly string[];
  readonly overallProvenance: 'ESTIMATED_REFERENCE';
}
