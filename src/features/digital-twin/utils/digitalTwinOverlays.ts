import { isVerifiedProvenance } from '@/features/venues/venueApi';
import type {
  SeatingSectionDto,
  StadiumFacilityDto,
  StadiumLevelDto,
  VenueCoordinateReferenceState,
  VenueGateDto,
} from '@/shared/types/venue';
import type {
  DigitalTwinAssetValidationResult,
  DigitalTwinLevelCoverageItem,
  DigitalTwinSpatialOverlayItem,
  Venue3DModelManifestDto,
} from '../types/digitalTwin';
import { localToThreeJsPoint } from './digitalTwinCoordinates';

export interface DigitalTwinLevelCoverageSummary {
  items: DigitalTwinLevelCoverageItem[];
  modelDeclaresExplicitLevels: boolean;
  coveredCount: number;
  metadataOnlyCount: number;
  unpublishedCount: number;
  selectedLevelItem: DigitalTwinLevelCoverageItem | null;
}

export interface VerifiedSpatialOverlaysResult {
  markers: DigitalTwinSpatialOverlayItem[];
  verifiedNonSpatialSections: SeatingSectionDto[];
  gatesCount: number;
  facilitiesCount: number;
  sectionsCount: number;
  excludedUnverifiedCount: number;
  excludedInvalidCoordinateCount: number;
  excludedWrongStadiumCount: number;
  crsVerified: boolean;
}

function isFiniteMetricPair(
  x: number | null | undefined,
  y: number | null | undefined,
): x is number {
  return (
    typeof x === 'number' &&
    Number.isFinite(x) &&
    typeof y === 'number' &&
    Number.isFinite(y)
  );
}

function isValidGeoPair(
  lon: number | null | undefined,
  lat: number | null | undefined,
): boolean {
  return (
    typeof lon === 'number' &&
    Number.isFinite(lon) &&
    lon >= -180 &&
    lon <= 180 &&
    typeof lat === 'number' &&
    Number.isFinite(lat) &&
    lat >= -90 &&
    lat <= 90
  );
}

/**
 * Classifies each stadium level cleanly against published/verified 3D model coverage.
 * Never claims visual geometry for levels not explicitly covered by an eligible model.
 */
export function computeLevelCoverage(params: {
  levels: readonly StadiumLevelDto[];
  backendManifest?: Venue3DModelManifestDto | null;
  validation: DigitalTwinAssetValidationResult;
  selectedLevelId: string | null;
}): DigitalTwinLevelCoverageSummary {
  const { levels, backendManifest = null, validation, selectedLevelId } = params;
  const sortedLevels = [...levels].sort((a, b) => a.levelIndex - b.levelIndex);
  const supportedIds = new Set(
    backendManifest?.supportedLevelIds ?? validation.supportedLevelIds ?? [],
  );
  const modelAvailable = validation.canRenderCanvas && validation.isPublicVerified;
  const modelDeclaresExplicitLevels = modelAvailable && supportedIds.size > 0;

  let coveredCount = 0;
  let metadataOnlyCount = 0;
  let unpublishedCount = 0;

  const items: DigitalTwinLevelCoverageItem[] = sortedLevels.map((lvl) => {
    const threePt = localToThreeJsPoint({
      x: 0,
      y: 0,
      z: Number.isFinite(lvl.elevationMeters) ? lvl.elevationMeters : 0,
    });

    let coverage: DigitalTwinLevelCoverageItem['coverage'];
    if (!modelAvailable) {
      coverage = 'geometry_unpublished';
      unpublishedCount += 1;
    } else if (supportedIds.has(lvl.id)) {
      coverage = 'covered_by_model';
      coveredCount += 1;
    } else {
      coverage = 'metadata_only';
      metadataOnlyCount += 1;
    }

    return {
      levelId: lvl.id,
      levelIndex: lvl.levelIndex,
      name: lvl.name,
      elevationMeters: lvl.elevationMeters,
      threeJsY: threePt.y,
      levelType: lvl.levelType,
      status: lvl.status,
      coverage,
    };
  });

  const selectedLevelItem = selectedLevelId
    ? items.find((item) => item.levelId === selectedLevelId) ?? null
    : null;

  return {
    items,
    modelDeclaresExplicitLevels,
    coveredCount,
    metadataOnlyCount,
    unpublishedCount,
    selectedLevelItem,
  };
}

/**
 * Projects verified (`VERIFIED` or `PUBLISHED`) backend gates and facilities from
 * Stadium-Local SRID 0 metrics into Three.js Y-up coordinates, rejecting unverified
 * provenance, cross-stadium leakage, and missing/non-finite coordinates.
 * Never falls back to centroid estimation or unverified latitude/longitude approximations.
 */
export function buildVerifiedSpatialOverlays(params: {
  stadiumId: string;
  levels: readonly StadiumLevelDto[];
  gates: readonly VenueGateDto[];
  facilities: readonly StadiumFacilityDto[];
  sections?: readonly SeatingSectionDto[];
  selectedLevelId: string | null;
  coordinateReferenceState?: VenueCoordinateReferenceState | null;
}): VerifiedSpatialOverlaysResult {
  const {
    stadiumId,
    levels,
    gates,
    facilities,
    sections = [],
    selectedLevelId,
    coordinateReferenceState = null,
  } = params;

  const levelById = new Map(levels.map((lvl) => [lvl.id, lvl]));
  const markers: DigitalTwinSpatialOverlayItem[] = [];
  const verifiedNonSpatialSections: SeatingSectionDto[] = [];

  let gatesCount = 0;
  let facilitiesCount = 0;
  let excludedUnverifiedCount = 0;
  let excludedInvalidCoordinateCount = 0;
  let excludedWrongStadiumCount = 0;

  for (const gate of gates) {
    if (gate.stadiumId !== stadiumId) {
      excludedWrongStadiumCount += 1;
      continue;
    }
    if (!isVerifiedProvenance(gate.provenanceStatus)) {
      excludedUnverifiedCount += 1;
      continue;
    }
    if (selectedLevelId && gate.levelId !== selectedLevelId) {
      continue;
    }
    if (!isFiniteMetricPair(gate.localX, gate.localY)) {
      excludedInvalidCoordinateCount += 1;
      continue;
    }

    const matchedLevel = gate.levelId ? levelById.get(gate.levelId) ?? null : null;
    if (gate.levelId && matchedLevel && !Number.isFinite(matchedLevel.elevationMeters)) {
      excludedInvalidCoordinateCount += 1;
      continue;
    }
    const metricZ = matchedLevel ? matchedLevel.elevationMeters : 0;
    const localCoordinates = {
      x: gate.localX,
      y: gate.localY as number,
      z: metricZ,
      frame: 'SRID_0_LOCAL' as const,
    };
    const threeJsCoordinates = localToThreeJsPoint(localCoordinates);

    const geoValid = isValidGeoPair(gate.geographicLongitude, gate.geographicLatitude);

    gatesCount += 1;
    markers.push({
      id: `gate:${gate.id}`,
      entityId: gate.id,
      stadiumId: gate.stadiumId,
      category: 'gates',
      name: gate.name,
      codeOrType: gate.gateCode,
      levelId: gate.levelId,
      levelName: matchedLevel ? `L${matchedLevel.levelIndex}: ${matchedLevel.name}` : null,
      elevationMeters: matchedLevel ? matchedLevel.elevationMeters : null,
      provenanceStatus: gate.provenanceStatus,
      localCoordinates,
      threeJsCoordinates,
      geographicCoordinates: geoValid
        ? {
            longitude: gate.geographicLongitude as number,
            latitude: gate.geographicLatitude as number,
          }
        : null,
      description: null,
      attributes: [
        { label: 'Gate Code', value: gate.gateCode },
        { label: 'Gate Type', value: gate.gateType },
        { label: 'Turnstiles', value: String(gate.turnstileCount) },
        { label: 'Step-Free Accessible', value: gate.isAccessible ? 'Yes' : 'No' },
        { label: 'Operational Status', value: gate.status },
      ],
    });
  }

  for (const facility of facilities) {
    if (facility.stadiumId !== stadiumId) {
      excludedWrongStadiumCount += 1;
      continue;
    }
    if (!isVerifiedProvenance(facility.provenanceStatus)) {
      excludedUnverifiedCount += 1;
      continue;
    }
    if (selectedLevelId && facility.levelId !== selectedLevelId) {
      continue;
    }
    if (!isFiniteMetricPair(facility.localX, facility.localY)) {
      excludedInvalidCoordinateCount += 1;
      continue;
    }

    const matchedLevel = levelById.get(facility.levelId) ?? null;
    if (matchedLevel && !Number.isFinite(matchedLevel.elevationMeters)) {
      excludedInvalidCoordinateCount += 1;
      continue;
    }
    const metricZ = matchedLevel ? matchedLevel.elevationMeters : 0;
    const localCoordinates = {
      x: facility.localX,
      y: facility.localY as number,
      z: metricZ,
      frame: 'SRID_0_LOCAL' as const,
    };
    const threeJsCoordinates = localToThreeJsPoint(localCoordinates);
    const geoValid = isValidGeoPair(
      facility.geographicLongitude,
      facility.geographicLatitude,
    );

    facilitiesCount += 1;
    markers.push({
      id: `facility:${facility.id}`,
      entityId: facility.id,
      stadiumId: facility.stadiumId,
      category: 'facilities',
      name: facility.name,
      codeOrType: String(facility.facilityType),
      levelId: facility.levelId,
      levelName: matchedLevel ? `L${matchedLevel.levelIndex}: ${matchedLevel.name}` : null,
      elevationMeters: matchedLevel ? matchedLevel.elevationMeters : null,
      provenanceStatus: facility.provenanceStatus,
      localCoordinates,
      threeJsCoordinates,
      geographicCoordinates: geoValid
        ? {
            longitude: facility.geographicLongitude as number,
            latitude: facility.geographicLatitude as number,
          }
        : null,
      description: facility.accessibilityAttributes,
      attributes: [
        { label: 'Category', value: String(facility.facilityType) },
        { label: 'Operating Status', value: facility.operatingStatus },
        ...(facility.accessibilityAttributes
          ? [{ label: 'Accessibility Notes', value: facility.accessibilityAttributes }]
          : []),
      ],
    });
  }

  // SeatingSectionDto returned by Spring Boot carries structural/capacity metadata without 3D point coordinates.
  // Verified sections are retained strictly for metadata listing and never fabricated onto the 3D scene.
  for (const section of sections) {
    if (section.stadiumId !== stadiumId) {
      excludedWrongStadiumCount += 1;
      continue;
    }
    if (!isVerifiedProvenance(section.provenanceStatus)) {
      excludedUnverifiedCount += 1;
      continue;
    }
    if (selectedLevelId && section.levelId !== selectedLevelId) {
      continue;
    }
    verifiedNonSpatialSections.push(section);
  }

  return {
    markers,
    verifiedNonSpatialSections,
    gatesCount,
    facilitiesCount,
    sectionsCount: verifiedNonSpatialSections.length,
    excludedUnverifiedCount,
    excludedInvalidCoordinateCount,
    excludedWrongStadiumCount,
    crsVerified: Boolean(
      coordinateReferenceState?.isVerified && coordinateReferenceState.coordinateReference,
    ),
  };
}
