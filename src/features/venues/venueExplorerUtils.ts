import {
  canInspectUnverifiedOrSimulate,
  formatNavigationError,
  type BackendAuthSnapshot,
} from '@/features/navigation/navigationUtils';
import {
  matchBackendStadiumForMapVenue,
  resolveContextStadium,
} from '@/features/navigation/navigationContext';
import { isVerifiedProvenance } from '@/features/venues/venueApi';
import type {
  NavigationNodeDto,
} from '@/shared/types/navigation';
import type {
  ProvenanceStatus,
  SeatingSectionDto,
  SpatialPointDto,
  StadiumDto,
  StadiumFacilityDto,
  StadiumLevelDto,
  VenueCoordinateReferenceState,
  VenueDataAvailabilityStatus,
  VenueExplorerContext,
  VenueFilteredCollection,
  VenueGateDto,
} from '@/shared/types/venue';

export const formatVenueError = formatNavigationError;

export interface ProvenanceBadgeMeta {
  status: string;
  label: string;
  shortLabel: string;
  isPublicVerified: boolean;
  tone: 'verified' | 'estimated' | 'placeholder' | 'unverified' | 'draft' | 'rejected';
  description: string;
}

const PROVENANCE_META_MAP: Readonly<Record<string, Omit<ProvenanceBadgeMeta, 'status'>>> = {
  VERIFIED: {
    label: 'VERIFIED (Surveyed)',
    shortLabel: 'VERIFIED',
    isPublicVerified: true,
    tone: 'verified',
    description: 'Physically surveyed and approved for public display.',
  },
  PUBLISHED: {
    label: 'PUBLISHED (Live)',
    shortLabel: 'PUBLISHED',
    isPublicVerified: true,
    tone: 'verified',
    description: 'Published to the verified public stadium catalog.',
  },
  ESTIMATED: {
    label: 'ESTIMATED (Non-Public)',
    shortLabel: 'ESTIMATED',
    isPublicVerified: false,
    tone: 'estimated',
    description: 'Estimated geometry awaiting physical site survey verification.',
  },
  PLACEHOLDER: {
    label: 'PLACEHOLDER (Simulation)',
    shortLabel: 'PLACEHOLDER',
    isPublicVerified: false,
    tone: 'placeholder',
    description: 'Synthetic pilot geometry quarantined from public views.',
  },
  UNVERIFIED: {
    label: 'UNVERIFIED',
    shortLabel: 'UNVERIFIED',
    isPublicVerified: false,
    tone: 'unverified',
    description: 'Imported or seeded record awaiting surveyor validation.',
  },
  DRAFT: {
    label: 'DRAFT (Internal)',
    shortLabel: 'DRAFT',
    isPublicVerified: false,
    tone: 'draft',
    description: 'Draft authoring record not cleared for public use.',
  },
  REJECTED: {
    label: 'REJECTED',
    shortLabel: 'REJECTED',
    isPublicVerified: false,
    tone: 'rejected',
    description: 'Rejected during spatial verification.',
  },
};

export function getProvenanceBadgeMeta(
  provenanceStatus: ProvenanceStatus | string | null | undefined,
): ProvenanceBadgeMeta {
  const normalized = provenanceStatus?.trim().toUpperCase() || 'UNVERIFIED';
  const mapped = PROVENANCE_META_MAP[normalized];
  if (mapped) {
    return { status: normalized, ...mapped };
  }
  const verified = isVerifiedProvenance(normalized);
  return {
    status: normalized,
    label: normalized,
    shortLabel: normalized,
    isPublicVerified: verified,
    tone: verified ? 'verified' : 'unverified',
    description: verified
      ? 'Approved for public venue exploration.'
      : 'Non-public provenance status; withheld from public views.',
  };
}

export function resolveVenueExplorerContextStadium(
  context: VenueExplorerContext | null,
  stadiums: readonly StadiumDto[],
): { stadium: StadiumDto | null; warning: string | null } {
  if (!context) {
    return { stadium: null, warning: null };
  }
  return resolveContextStadium(
    {
      stadiumId: context.stadiumId,
      stadiumCode: context.stadiumCode,
      requestedAt: context.requestedAt,
    },
    stadiums,
  );
}

export function filterVenueItemsByLevel<T extends { levelId?: string | null }>(
  items: readonly T[],
  selectedLevelId: string | null,
): T[] {
  if (!selectedLevelId) {
    return [...items];
  }
  return items.filter((item) => item.levelId === selectedLevelId);
}

export function getAvailabilityStatusText(
  availability: VenueDataAvailabilityStatus | null | undefined,
  entityLabel: string,
): { title: string; message: string } {
  if (availability === 'unavailable') {
    return {
      title: `${entityLabel} Unavailable`,
      message: `${entityLabel} metadata could not be loaded from Spring Boot right now.`,
    };
  }
  if (availability === 'unverified_only') {
    return {
      title: `Verified ${entityLabel} Not Yet Published`,
      message: `Verified indoor ${entityLabel.toLowerCase()} data has not yet been published for this stadium. Only surveyed VERIFIED or PUBLISHED records appear publicly.`,
    };
  }
  return {
    title: `Verified ${entityLabel} Not Yet Published`,
    message: `No verified public ${entityLabel.toLowerCase()} records have been published for this stadium yet. This reflects unpublished digital survey coverage rather than the absence of physical stadium facilities.`,
  };
}

export interface VerifiedSpatialMarker {
  id: string;
  kind: 'gate' | 'facility';
  codeOrType: string;
  label: string;
  levelId: string | null;
  localX: number;
  localY: number;
  svgX: number;
  svgY: number;
  geographicLongitude: number | null;
  geographicLatitude: number | null;
  provenanceStatus: ProvenanceStatus;
  detailText: string;
}

export interface VerifiedSpatialPlotResult {
  hasRenderableGeometry: boolean;
  markers: VerifiedSpatialMarker[];
  viewBox: string;
  bounds: {
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
    widthMeters: number;
    heightMeters: number;
  } | null;
  missingCoordinatesCount: number;
  filteredOutUnverifiedCount: number;
  levelName: string;
}

function hasFiniteMetricCoords(
  localX: number | null | undefined,
  localY: number | null | undefined,
): localX is number {
  return (
    typeof localX === 'number' &&
    Number.isFinite(localX) &&
    typeof localY === 'number' &&
    Number.isFinite(localY)
  );
}

export function resolveVerifiedSpatialPlotData(params: {
  gates: readonly VenueGateDto[];
  facilities: readonly StadiumFacilityDto[];
  levels: readonly StadiumLevelDto[];
  selectedLevelId: string | null;
}): VerifiedSpatialPlotResult {
  const { gates, facilities, levels, selectedLevelId } = params;

  const selectedLevel =
    selectedLevelId ? levels.find((lvl) => lvl.id === selectedLevelId) : null;
  const levelName = selectedLevel
    ? `Level ${selectedLevel.levelIndex}: ${selectedLevel.name}`
    : 'All Published Levels';

  const levelGates = filterVenueItemsByLevel(gates, selectedLevelId);
  const levelFacilities = filterVenueItemsByLevel(facilities, selectedLevelId);

  const markers: VerifiedSpatialMarker[] = [];
  let missingCoordinatesCount = 0;
  let filteredOutUnverifiedCount = 0;

  for (const gate of levelGates) {
    if (!isVerifiedProvenance(gate.provenanceStatus)) {
      filteredOutUnverifiedCount += 1;
      continue;
    }
    if (!hasFiniteMetricCoords(gate.localX, gate.localY)) {
      missingCoordinatesCount += 1;
      continue;
    }
    markers.push({
      id: `gate-${gate.id}`,
      kind: 'gate',
      codeOrType: gate.gateCode,
      label: gate.name,
      levelId: gate.levelId,
      localX: gate.localX,
      localY: gate.localY as number,
      svgX: gate.localX,
      svgY: -(gate.localY as number),
      geographicLongitude: gate.geographicLongitude,
      geographicLatitude: gate.geographicLatitude,
      provenanceStatus: gate.provenanceStatus,
      detailText: `${gate.gateType} • ${gate.turnstileCount} turnstiles${gate.isAccessible ? ' • Step-free' : ''}`,
    });
  }

  for (const facility of levelFacilities) {
    if (!isVerifiedProvenance(facility.provenanceStatus)) {
      filteredOutUnverifiedCount += 1;
      continue;
    }
    if (!hasFiniteMetricCoords(facility.localX, facility.localY)) {
      missingCoordinatesCount += 1;
      continue;
    }
    markers.push({
      id: `facility-${facility.id}`,
      kind: 'facility',
      codeOrType: facility.facilityType,
      label: facility.name,
      levelId: facility.levelId,
      localX: facility.localX,
      localY: facility.localY as number,
      svgX: facility.localX,
      svgY: -(facility.localY as number),
      geographicLongitude: facility.geographicLongitude,
      geographicLatitude: facility.geographicLatitude,
      provenanceStatus: facility.provenanceStatus,
      detailText: `${facility.facilityType} • ${facility.operatingStatus}`,
    });
  }

  if (markers.length === 0) {
    return {
      hasRenderableGeometry: false,
      markers: [],
      viewBox: '-50 -50 100 100',
      bounds: null,
      missingCoordinatesCount,
      filteredOutUnverifiedCount,
      levelName,
    };
  }

  let minSvgX = Infinity;
  let maxSvgX = -Infinity;
  let minSvgY = Infinity;
  let maxSvgY = -Infinity;
  let minMetricX = Infinity;
  let maxMetricX = -Infinity;
  let minMetricY = Infinity;
  let maxMetricY = -Infinity;

  for (const marker of markers) {
    if (marker.svgX < minSvgX) minSvgX = marker.svgX;
    if (marker.svgX > maxSvgX) maxSvgX = marker.svgX;
    if (marker.svgY < minSvgY) minSvgY = marker.svgY;
    if (marker.svgY > maxSvgY) maxSvgY = marker.svgY;

    if (marker.localX < minMetricX) minMetricX = marker.localX;
    if (marker.localX > maxMetricX) maxMetricX = marker.localX;
    if (marker.localY < minMetricY) minMetricY = marker.localY;
    if (marker.localY > maxMetricY) maxMetricY = marker.localY;
  }

  const rawWidth = Math.max(maxSvgX - minSvgX, 20);
  const rawHeight = Math.max(maxSvgY - minSvgY, 20);
  const padX = Math.max(rawWidth * 0.18, 12);
  const padY = Math.max(rawHeight * 0.18, 12);

  const vbX = minSvgX - padX;
  const vbY = minSvgY - padY;
  const vbWidth = maxSvgX - minSvgX + padX * 2;
  const vbHeight = maxSvgY - minSvgY + padY * 2;

  return {
    hasRenderableGeometry: true,
    markers,
    viewBox: `${vbX.toFixed(2)} ${vbY.toFixed(2)} ${vbWidth.toFixed(2)} ${vbHeight.toFixed(2)}`,
    bounds: {
      minX: minMetricX,
      maxX: maxMetricX,
      minY: minMetricY,
      maxY: maxMetricY,
      widthMeters: Math.max(maxMetricX - minMetricX, 0),
      heightMeters: Math.max(maxMetricY - minMetricY, 0),
    },
    missingCoordinatesCount,
    filteredOutUnverifiedCount,
    levelName,
  };
}

export interface TransformProvenanceAssessment {
  isVerifiedSource: boolean;
  classificationLabel: string;
  tone: 'verified' | 'warning';
  detailMessage: string;
  hasFinitePoint: boolean;
}

export function classifyTransformOutputProvenance(params: {
  point: SpatialPointDto | null | undefined;
  coordinateReferenceState: VenueCoordinateReferenceState | null | undefined;
}): TransformProvenanceAssessment {
  const { point, coordinateReferenceState } = params;
  const hasFinitePoint = Boolean(
    point &&
      typeof point.x === 'number' &&
      Number.isFinite(point.x) &&
      typeof point.y === 'number' &&
      Number.isFinite(point.y),
  );

  const verifiedCrs =
    Boolean(coordinateReferenceState?.isVerified) &&
    Boolean(coordinateReferenceState?.coordinateReference) &&
    isVerifiedProvenance(coordinateReferenceState?.coordinateReference?.provenanceStatus);

  if (verifiedCrs && coordinateReferenceState?.coordinateReference) {
    const crs = coordinateReferenceState.coordinateReference;
    return {
      isVerifiedSource: true,
      classificationLabel: 'VERIFIED CRS TRANSFORM',
      tone: 'verified',
      detailMessage: `Computed using ${crs.provenanceStatus} coordinate reference v${crs.coordinateVersion} (EPSG:${crs.geographicSrid}${crs.projectedSrid ? ` -> EPSG:${crs.projectedSrid}` : ''}, ${crs.unitOfMeasure}).`,
      hasFinitePoint,
    };
  }

  return {
    isVerifiedSource: false,
    classificationLabel: 'UNVERIFIED FALLBACK (CENTROID-BASED — NOT SURVEYED)',
    tone: 'warning',
    detailMessage:
      'No verified coordinate reference is published for this venue. Transformed local offsets use backend stadium-centroid fallback math and must NOT be treated as surveyed or verified geometry.',
    hasFinitePoint,
  };
}

export interface ExplorerNavigationEligibility {
  status: 'loading' | 'verified_ready' | 'operator_simulation_only' | 'unavailable';
  canOpenPublicNavigation: boolean;
  canOpenOperatorSimulation: boolean;
  primaryActionLabel: string;
  helperMessage: string;
}

export function resolveExplorerNavigationEligibility(params: {
  stadium: StadiumDto | null | undefined;
  verifiedNodes: readonly NavigationNodeDto[];
  isNodesLoading: boolean;
  auth: BackendAuthSnapshot;
}): ExplorerNavigationEligibility {
  const { stadium, verifiedNodes, isNodesLoading, auth } = params;

  if (!stadium) {
    return {
      status: 'unavailable',
      canOpenPublicNavigation: false,
      canOpenOperatorSimulation: false,
      primaryActionLabel: 'Indoor Navigation Unavailable',
      helperMessage: 'Select a registered stadium to check indoor navigation readiness.',
    };
  }

  if (isNodesLoading) {
    return {
      status: 'loading',
      canOpenPublicNavigation: false,
      canOpenOperatorSimulation: false,
      primaryActionLabel: 'Checking Navigation Graph...',
      helperMessage: 'Checking published verified waypoints for this venue.',
    };
  }

  const publicNodeCount = verifiedNodes.filter((n) =>
    isVerifiedProvenance(n.provenanceStatus),
  ).length;

  if (publicNodeCount > 0) {
    return {
      status: 'verified_ready',
      canOpenPublicNavigation: true,
      canOpenOperatorSimulation: false,
      primaryActionLabel: 'Open Indoor Navigation',
      helperMessage: `${publicNodeCount} verified public navigation ${publicNodeCount === 1 ? 'waypoint is' : 'waypoints are'} ready for route planning.`,
    };
  }

  if (canInspectUnverifiedOrSimulate(auth)) {
    return {
      status: 'operator_simulation_only',
      canOpenPublicNavigation: false,
      canOpenOperatorSimulation: true,
      primaryActionLabel: 'Open Operator Simulation',
      helperMessage:
        'Public navigation is disabled because no verified graph is published. Authorized operators can inspect draft/placeholder routing in Navigation simulation mode.',
    };
  }

  return {
    status: 'unavailable',
    canOpenPublicNavigation: false,
    canOpenOperatorSimulation: false,
    primaryActionLabel: 'Indoor Navigation Unavailable',
    helperMessage:
      'Verified indoor navigation graph has not yet been published for this stadium.',
  };
}

export function summarizeStructureAvailability(params: {
  gatesSummary: VenueFilteredCollection<VenueGateDto> | null;
  sectionsSummary: VenueFilteredCollection<SeatingSectionDto> | null;
  facilitiesSummary: VenueFilteredCollection<StadiumFacilityDto> | null;
  coordinateReferenceState: VenueCoordinateReferenceState | null;
}): {
  overallTone: 'success' | 'warning' | 'info';
  headline: string;
  detail: string;
} {
  const { gatesSummary, sectionsSummary, facilitiesSummary, coordinateReferenceState } =
    params;

  const verifiedTotal =
    (gatesSummary?.verifiedCount ?? 0) +
    (sectionsSummary?.verifiedCount ?? 0) +
    (facilitiesSummary?.verifiedCount ?? 0);

  if (verifiedTotal > 0) {
    return {
      overallTone: 'success',
      headline: 'Verified Public Venue Records Available',
      detail: `${verifiedTotal} VERIFIED/PUBLISHED structural records loaded (${gatesSummary?.verifiedCount ?? 0} gates, ${sectionsSummary?.verifiedCount ?? 0} sections, ${facilitiesSummary?.verifiedCount ?? 0} facilities).`,
    };
  }

  if (coordinateReferenceState?.isVerified) {
    return {
      overallTone: 'info',
      headline: 'Coordinate Reference Verified — Indoor Structure Pending',
      detail:
        'Surveyed coordinate reference metadata is VERIFIED, but verified public indoor gates, seating sections, and facilities have not yet been published for this stadium.',
    };
  }

  return {
    overallTone: 'warning',
    headline: 'Verified Indoor Venue Data Not Yet Published',
    detail:
      'No VERIFIED or PUBLISHED indoor venue structure has been released for this stadium yet. Existing physical gates and facilities are withheld until survey verification.',
  };
}

export interface GlobalReferenceVenueSeed {
  id: string;
  name: string;
  code: string;
  city: string;
  country: string;
  location: string;
  latitude: number | null;
  longitude: number | null;
  listedCapacity: number | null;
  surfaceTag: string;
}

/**
 * Static venue reference directory for showcase awareness. Entries here are explicitly
 * marked unregistered (`isBackendRegistered = false`) unless matched to a real Spring Boot
 * `StadiumDto`, and carry zero live operational/crowd/parking telemetry.
 */
export const GLOBAL_REFERENCE_VENUES: readonly GlobalReferenceVenueSeed[] = [
  {
    id: 'modi',
    name: 'Narendra Modi Stadium',
    code: 'NMS-AHM',
    city: 'Ahmedabad',
    country: 'India',
    location: 'Ahmedabad, India',
    latitude: 23.0917,
    longitude: 72.5975,
    listedCapacity: 132000,
    surfaceTag: 'Cricket Colosseum',
  },
  {
    id: 'wembley',
    name: 'Wembley Stadium',
    code: 'WMB-LON',
    city: 'London',
    country: 'United Kingdom',
    location: 'London, UK',
    latitude: 51.556,
    longitude: -0.2795,
    listedCapacity: 90000,
    surfaceTag: 'Reference Arena',
  },
  {
    id: 'mcg',
    name: 'Melbourne Cricket Ground',
    code: 'MCG-MEL',
    city: 'Melbourne',
    country: 'Australia',
    location: 'Melbourne, Australia',
    latitude: -37.82,
    longitude: 144.9834,
    listedCapacity: 100024,
    surfaceTag: 'Cricket Ground',
  },
  {
    id: 'metlife',
    name: 'MetLife Stadium',
    code: 'MLF-NYC',
    city: 'East Rutherford',
    country: 'United States',
    location: 'New York, USA',
    latitude: 40.8135,
    longitude: -74.0745,
    listedCapacity: 82500,
    surfaceTag: 'Reference Arena',
  },
  {
    id: 'national',
    name: 'National Stadium',
    code: 'NAT-TYO',
    city: 'Tokyo',
    country: 'Japan',
    location: 'Tokyo, Japan',
    latitude: 35.6778,
    longitude: 139.7145,
    listedCapacity: 68000,
    surfaceTag: 'Reference Arena',
  },
];

export interface UnifiedDiscoveryVenueItem {
  id: string;
  name: string;
  code: string;
  city: string;
  state: string | null;
  country: string;
  locationLabel: string;
  timezone: string | null;
  capacity: number | null;
  latitude: number | null;
  longitude: number | null;
  hasGeoCoordinates: boolean;
  isBackendRegistered: boolean;
  backendStadium: StadiumDto | null;
  statusLabel: string;
  surfaceTag: string;
}

export type DiscoveryFilterScope = 'all' | 'backend' | 'geo';

export function buildUnifiedDiscoveryCatalog(
  backendStadiums: readonly StadiumDto[],
): UnifiedDiscoveryVenueItem[] {
  const matchedBackendIds = new Set<string>();
  const items: UnifiedDiscoveryVenueItem[] = [];

  for (const backend of backendStadiums) {
    const hasGeo =
      typeof backend.latitude === 'number' &&
      Number.isFinite(backend.latitude) &&
      typeof backend.longitude === 'number' &&
      Number.isFinite(backend.longitude);
    matchedBackendIds.add(backend.id);
    const locationParts = [backend.city, backend.state, backend.country].filter(
      (part): part is string => Boolean(part && part.trim().length > 0),
    );
    items.push({
      id: backend.id,
      name: backend.name,
      code: backend.code,
      city: backend.city,
      state: backend.state,
      country: backend.country,
      locationLabel: locationParts.join(', ') || 'Location details unavailable',
      timezone: backend.timezone,
      capacity: backend.totalCapacity > 0 ? backend.totalCapacity : null,
      latitude: hasGeo ? backend.latitude : null,
      longitude: hasGeo ? backend.longitude : null,
      hasGeoCoordinates: hasGeo,
      isBackendRegistered: true,
      backendStadium: backend,
      statusLabel: backend.status || 'REGISTERED',
      surfaceTag: 'Backend Verified Catalog',
    });
  }

  for (const seed of GLOBAL_REFERENCE_VENUES) {
    const matchedBackend = matchBackendStadiumForMapVenue(
      { id: seed.id, name: seed.name, location: seed.location, code: seed.code },
      backendStadiums,
    );
    if (matchedBackend && matchedBackendIds.has(matchedBackend.id)) {
      continue;
    }
    const hasGeo =
      typeof seed.latitude === 'number' &&
      Number.isFinite(seed.latitude) &&
      typeof seed.longitude === 'number' &&
      Number.isFinite(seed.longitude);

    items.push({
      id: seed.id,
      name: seed.name,
      code: seed.code,
      city: seed.city,
      state: null,
      country: seed.country,
      locationLabel: seed.location,
      timezone: null,
      capacity: seed.listedCapacity,
      latitude: hasGeo ? seed.latitude : null,
      longitude: hasGeo ? seed.longitude : null,
      hasGeoCoordinates: hasGeo,
      isBackendRegistered: false,
      backendStadium: null,
      statusLabel: 'REFERENCE_ONLY',
      surfaceTag: seed.surfaceTag,
    });
  }

  return items;
}

export function filterDiscoveryCatalog(
  catalog: readonly UnifiedDiscoveryVenueItem[],
  params: { search: string; scope: DiscoveryFilterScope },
): UnifiedDiscoveryVenueItem[] {
  const q = params.search.trim().toLowerCase();
  return catalog.filter((item) => {
    if (params.scope === 'backend' && !item.isBackendRegistered) {
      return false;
    }
    if (params.scope === 'geo' && !item.hasGeoCoordinates) {
      return false;
    }
    if (!q) {
      return true;
    }
    return (
      item.name.toLowerCase().includes(q) ||
      item.code.toLowerCase().includes(q) ||
      item.city.toLowerCase().includes(q) ||
      item.country.toLowerCase().includes(q) ||
      item.locationLabel.toLowerCase().includes(q)
    );
  });
}

export function projectWgs84ToEquirectangular(
  longitude: number,
  latitude: number,
): { xPercent: number; yPercent: number } | null {
  if (
    !Number.isFinite(longitude) ||
    !Number.isFinite(latitude) ||
    longitude < -180 ||
    longitude > 180 ||
    latitude < -90 ||
    latitude > 90
  ) {
    return null;
  }
  return {
    xPercent: Number((((longitude + 180) / 360) * 100).toFixed(2)),
    yPercent: Number((((90 - latitude) / 180) * 100).toFixed(2)),
  };
}
