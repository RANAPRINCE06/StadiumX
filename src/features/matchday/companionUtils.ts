import { sortAlertsByPriority } from '@/features/matchday/matchdayUtils';
import { NMS_ESTIMATED_REFERENCE_MANIFEST } from '@/features/digital-twin/models/nmsEstimatedReference';
import type {
  DigitalTwinSpatialOverlayItem,
  Venue3DModelManifestDto,
} from '@/features/digital-twin/types/digitalTwin';
import {
  parseTicketQrMetadata,
  resolveTicketNavigationEligibility,
  type TicketNavigationEligibility,
} from '@/features/navigation/navigationContext';
import type { BackendAuthSnapshot } from '@/features/navigation/navigationUtils';
import { isVerifiedProvenance } from '@/features/venues/venueApi';
import type { Alert, Ticket } from '@/shared/types';
import type { NavigationNodeDto } from '@/shared/types/navigation';
import type {
  StadiumDto,
  StadiumFacilityDto,
  StadiumLevelDto,
  VenueExplorerContext,
  VenueGateDto,
} from '@/shared/types/venue';

export type CompanionGateMatchStatus =
  | 'verified_matched'
  | 'unassigned'
  | 'unverified_or_missing';

export type CompanionDigitalTwinMode =
  | 'published_3d_ready'
  | 'estimated_reference_only'
  | 'spatial_only'
  | 'unavailable';

export interface CompanionGateResolution {
  status: CompanionGateMatchStatus;
  gateCode: string | null;
  matchedGate: VenueGateDto | null;
  matchedLevel: StadiumLevelDto | null;
  reason: string;
}

export interface CompanionSeatResolution {
  seatNumber: string | null;
  tier: string | null;
  hasVerifiedSeatCoordinates: false;
  reason: string;
}

export interface CompanionDigitalTwinStatus {
  mode: CompanionDigitalTwinMode;
  canOpen3D: boolean;
  actionLabel: string;
  disclosure: string;
}

export interface CompanionFacilityAnchor {
  longitude: number;
  latitude: number;
  radiusMeters: number;
  sourceLabel: string;
}

export interface MatchdayCompanionResolution {
  ticket: Ticket | null;
  stadium: StadiumDto | null;
  isEstimatedNmsReference: boolean;
  gate: CompanionGateResolution;
  seat: CompanionSeatResolution;
  navigation: TicketNavigationEligibility;
  digitalTwin: CompanionDigitalTwinStatus;
  facilityAnchor: CompanionFacilityAnchor | null;
  verifiedFacilities: StadiumFacilityDto[];
  relevantAlerts: Alert[];
}

export function normalizeMatchdayCode(value: string | null | undefined): string {
  return (value ?? '').trim().toUpperCase().replace(/[\s_]+/g, '-');
}

function isNmsTicketCandidate(ticket: Ticket | null | undefined): boolean {
  if (!ticket) return false;
  const qrMeta = parseTicketQrMetadata(ticket.qrData);
  const code = (ticket.stadiumCode ?? qrMeta.stadiumCode ?? '').trim().toUpperCase();
  const venue = (ticket.venueName ?? '').trim().toLowerCase();
  return (
    code === NMS_ESTIMATED_REFERENCE_MANIFEST.stadiumCode ||
    venue.includes('narendra modi stadium') ||
    ticket.eventId === 'evt_ipl_derby'
  );
}

/**
 * Matches a ticket or companion gate code strictly against verified 3D overlay gate pins.
 */
export function findVerifiedGateOverlayMarker(
  markers: readonly DigitalTwinSpatialOverlayItem[],
  gateCode: string | null | undefined,
): DigitalTwinSpatialOverlayItem | null {
  const normalizedTarget = normalizeMatchdayCode(gateCode);
  if (!normalizedTarget) return null;

  return (
    markers.find((marker) => {
      if (marker.category !== 'gates') return false;
      if (!isVerifiedProvenance(marker.provenanceStatus)) return false;
      const code = normalizeMatchdayCode(marker.codeOrType);
      return code === normalizedTarget || `NAV-${code}` === normalizedTarget || code === `NAV-${normalizedTarget}`;
    }) ?? null
  );
}

export function resolveCompanionTicketState(params: {
  ticket: Ticket | null | undefined;
  stadiums: readonly StadiumDto[];
  levels: readonly StadiumLevelDto[];
  verifiedGates: readonly VenueGateDto[];
  verifiedFacilities: readonly StadiumFacilityDto[];
  verifiedNodes: readonly NavigationNodeDto[];
  published3DModel: Venue3DModelManifestDto | null;
  alerts: readonly Alert[];
  auth: BackendAuthSnapshot;
}): MatchdayCompanionResolution {
  const {
    ticket = null,
    stadiums,
    levels,
    verifiedGates,
    verifiedFacilities,
    verifiedNodes,
    published3DModel,
    alerts,
    auth,
  } = params;

  const navigation = resolveTicketNavigationEligibility({
    ticket,
    backendStadiums: stadiums,
    verifiedGates,
    verifiedNodes,
    auth,
  });

  const stadium = navigation.stadium;
  const isEstimatedNmsReference =
    stadium?.code?.toUpperCase() === NMS_ESTIMATED_REFERENCE_MANIFEST.stadiumCode ||
    isNmsTicketCandidate(ticket);

  const qrMeta = parseTicketQrMetadata(ticket?.qrData);
  const gateCode = ticket?.gateCode?.trim() || qrMeta.gate || null;
  const normalizedGateCode = normalizeMatchdayCode(gateCode);

  const scopedVerifiedGates = stadium
    ? verifiedGates.filter(
        (g) => g.stadiumId === stadium.id && isVerifiedProvenance(g.provenanceStatus),
      )
    : [];

  const matchedGate =
    normalizedGateCode.length > 0
      ? scopedVerifiedGates.find(
          (g) => normalizeMatchdayCode(g.gateCode) === normalizedGateCode,
        ) ?? null
      : null;

  const matchedLevel =
    matchedGate?.levelId
      ? levels.find((lvl) => lvl.id === matchedGate.levelId) ?? null
      : null;

  let gate: CompanionGateResolution;
  if (!ticket || !gateCode) {
    gate = {
      status: 'unassigned',
      gateCode: null,
      matchedGate: null,
      matchedLevel: null,
      reason: ticket
        ? 'No entry gate is assigned on this ticket pass.'
        : 'Select a ticket to resolve entry gate details.',
    };
  } else if (matchedGate) {
    gate = {
      status: 'verified_matched',
      gateCode,
      matchedGate,
      matchedLevel,
      reason: `Matched verified gate ${matchedGate.name} (${matchedGate.gateCode}).`,
    };
  } else {
    gate = {
      status: 'unverified_or_missing',
      gateCode,
      matchedGate: null,
      matchedLevel: null,
      reason: stadium
        ? `Gate ${gateCode} has no matching VERIFIED / PUBLISHED gate record on ${stadium.code} yet.`
        : `Gate ${gateCode} cannot be verified while stadium catalog is unavailable.`,
    };
  }

  const seatLabel = ticket?.seatNumber?.trim() || null;
  const sectionLabel = ticket?.sectionLabel?.trim() || null;
  const seat: CompanionSeatResolution = {
    seatNumber: seatLabel,
    tier: ticket?.tier ?? null,
    hasVerifiedSeatCoordinates: false,
    reason: seatLabel
      ? `Pass lists seat ${seatLabel}${sectionLabel ? ` • ${sectionLabel}` : ''} (${ticket?.tier ?? 'UNSPECIFIED'}). Official surveyed 3D seat coordinates are not published yet, so exact seat telemetry is omitted rather than fabricated.`
      : sectionLabel
        ? `Pass lists stand/section ${sectionLabel} without an official seat number or surveyed 3D seat coordinates.`
        : 'No seat or section assignment is present on this ticket.',
  };

  let digitalTwin: CompanionDigitalTwinStatus;
  if (stadium && published3DModel && isVerifiedProvenance(published3DModel.provenanceStatus)) {
    digitalTwin = {
      mode: 'published_3d_ready',
      canOpen3D: true,
      actionLabel: 'Open Verified 3D Digital Twin',
      disclosure: `Published model v${published3DModel.modelVersion} (${published3DModel.provenanceStatus}) ready for exploration.`,
    };
  } else if (isEstimatedNmsReference) {
    digitalTwin = {
      mode: 'estimated_reference_only',
      canOpen3D: true,
      actionLabel: 'Open 3D Bowl (ESTIMATED)',
      disclosure:
        'APPROXIMATE VISUAL REFERENCE MODEL (ESTIMATED) — visual overview only; does not represent surveyed seat or gate telemetry.',
    };
  } else if (stadium) {
    digitalTwin = {
      mode: 'spatial_only',
      canOpen3D: false,
      actionLabel: 'Open Venue Explorer (2D)',
      disclosure: `${stadium.name} (${stadium.code}) has no published 3D Digital Twin manifest yet.`,
    };
  } else {
    digitalTwin = {
      mode: 'unavailable',
      canOpen3D: false,
      actionLabel: '3D Venue Unavailable',
      disclosure:
        'Ticket venue is not linked to a registered stadium catalog entry or visual reference model.',
    };
  }

  let facilityAnchor: CompanionFacilityAnchor | null = null;
  if (
    matchedGate &&
    typeof matchedGate.geographicLongitude === 'number' &&
    Number.isFinite(matchedGate.geographicLongitude) &&
    typeof matchedGate.geographicLatitude === 'number' &&
    Number.isFinite(matchedGate.geographicLatitude)
  ) {
    facilityAnchor = {
      longitude: matchedGate.geographicLongitude,
      latitude: matchedGate.geographicLatitude,
      radiusMeters: 300,
      sourceLabel: `Near ${matchedGate.name}`,
    };
  } else if (
    stadium &&
    typeof stadium.longitude === 'number' &&
    Number.isFinite(stadium.longitude) &&
    typeof stadium.latitude === 'number' &&
    Number.isFinite(stadium.latitude)
  ) {
    facilityAnchor = {
      longitude: stadium.longitude,
      latitude: stadium.latitude,
      radiusMeters: 450,
      sourceLabel: `Near ${stadium.code} venue center`,
    };
  }

  const scopedFacilities = stadium
    ? verifiedFacilities.filter(
        (f) => f.stadiumId === stadium.id && isVerifiedProvenance(f.provenanceStatus),
      )
    : [];

  return {
    ticket,
    stadium,
    isEstimatedNmsReference,
    gate,
    seat,
    navigation,
    digitalTwin,
    facilityAnchor,
    verifiedFacilities: scopedFacilities,
    relevantAlerts: sortAlertsByPriority(alerts),
  };
}

export function buildCompanionVenueExplorerContext(params: {
  resolution: MatchdayCompanionResolution;
  initialViewMode: '2d' | '3d';
  initialStructureTab?: VenueExplorerContext['initialStructureTab'];
}): Omit<VenueExplorerContext, 'requestedAt'> | null {
  const { resolution, initialViewMode, initialStructureTab } = params;
  const stadiumId = resolution.stadium?.id ?? null;
  const stadiumCode =
    resolution.stadium?.code ??
    (resolution.isEstimatedNmsReference ? NMS_ESTIMATED_REFERENCE_MANIFEST.stadiumCode : null);

  if (!stadiumId && stadiumCode !== NMS_ESTIMATED_REFERENCE_MANIFEST.stadiumCode) {
    return null;
  }

  return {
    stadiumId,
    stadiumCode,
    initialViewMode,
    initialStructureTab,
    initialLevelId: resolution.gate.matchedGate?.levelId ?? null,
    highlightGateCode: resolution.gate.gateCode,
    companionTicketId: resolution.ticket?.id ?? null,
    companionSeatLabel: resolution.seat.seatNumber
      ? `${resolution.seat.seatNumber}${resolution.seat.tier ? ` (${resolution.seat.tier})` : ''}`
      : null,
    sourceScreen: 'companion',
  };
}
