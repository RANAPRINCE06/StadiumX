import { isVerifiedProvenance } from '@/features/navigation/navigationApi';
import { canInspectUnverifiedOrSimulate, type BackendAuthSnapshot } from '@/features/navigation/navigationUtils';
import type { Ticket } from '@/shared/types';
import type {
  NavigationIntentContext,
  NavigationNodeDto,
  StadiumDto,
  StadiumLevelDto,
  VenueGateDto,
} from '@/shared/types/navigation';

export interface ValidatedNavigationState {
  stadiumId: string | null;
  levelId: string | null;
  originNodeId: string | null;
  destinationNodeId: string | null;
  includeUnverified: boolean;
  warnings: string[];
}

export interface GlobalMapVenueDescriptor {
  id: string;
  name: string;
  location: string;
  code?: string;
}

const KNOWN_EVENT_VENUE_NAMES: Readonly<Record<string, string>> = {
  evt_champions_final: 'Wembley Stadium',
  evt_ipl_derby: 'Narendra Modi Stadium',
  evt_world_athletics: 'Melbourne Cricket Ground',
};

/**
 * Matches a GlobalMap display venue strictly against real Spring Boot stadiums.
 * Never fabricates a stadium ID for unmapped external/mock map markers.
 */
export function matchBackendStadiumForMapVenue(
  venue: GlobalMapVenueDescriptor | null | undefined,
  backendStadiums: readonly StadiumDto[],
): StadiumDto | null {
  if (!venue || backendStadiums.length === 0) {
    return null;
  }

  const venueId = venue.id.trim().toLowerCase();
  const venueCode = venue.code?.trim().toLowerCase();
  const venueName = venue.name.trim().toLowerCase();

  return (
    backendStadiums.find((s) => s.id.toLowerCase() === venueId) ??
    (venueCode
      ? backendStadiums.find((s) => s.code.toLowerCase() === venueCode)
      : undefined) ??
    backendStadiums.find((s) => (s.slug ?? '').toLowerCase() === venueId) ??
    backendStadiums.find((s) => s.name.trim().toLowerCase() === venueName) ??
    null
  );
}

/**
 * Resolves the initial stadium selection from a NavigationIntentContext against
 * the Spring Boot stadium catalog, ignoring invalid or unknown stadium IDs.
 */
export function resolveContextStadium(
  context: NavigationIntentContext | null,
  stadiums: readonly StadiumDto[],
): { stadium: StadiumDto | null; warning: string | null } {
  if (!context || stadiums.length === 0) {
    return { stadium: null, warning: null };
  }

  if (context.stadiumId) {
    const byId = stadiums.find((s) => s.id === context.stadiumId);
    if (byId) {
      return { stadium: byId, warning: null };
    }
  }

  if (context.stadiumCode) {
    const targetCode = context.stadiumCode.trim().toLowerCase();
    const byCode = stadiums.find((s) => s.code.trim().toLowerCase() === targetCode);
    if (byCode) {
      return { stadium: byCode, warning: null };
    }
  }

  if (context.stadiumId || context.stadiumCode) {
    return {
      stadium: null,
      warning: 'Requested stadium from previous screen was not found in the active spatial catalog.',
    };
  }

  return { stadium: null, warning: null };
}

/**
 * Validates incoming navigation context level/origin/destination selections
 * against loaded backend graph data. Clears stale or invalid values safely.
 */
export function validateContextNodesAndLevel(params: {
  context: NavigationIntentContext;
  levels: readonly StadiumLevelDto[];
  nodes: readonly NavigationNodeDto[];
  auth: BackendAuthSnapshot;
}): ValidatedNavigationState {
  const { context, levels, nodes, auth } = params;
  const warnings: string[] = [];

  const allowUnverified =
    Boolean(context.includeUnverified) && canInspectUnverifiedOrSimulate(auth);

  if (context.includeUnverified && !allowUnverified) {
    warnings.push(
      'Unverified simulation mode requires STAFF or COMMAND_ADMIN backend permissions.',
    );
  }

  const eligibleNodes = allowUnverified
    ? nodes
    : nodes.filter((node) => isVerifiedProvenance(node.provenanceStatus));

  let levelId: string | null = null;
  if (context.levelId) {
    if (levels.some((lvl) => lvl.id === context.levelId)) {
      levelId = context.levelId;
    } else {
      warnings.push('Requested venue level does not exist in the selected stadium.');
    }
  }

  let originNodeId: string | null = null;
  if (context.originNodeId) {
    const match = eligibleNodes.find((n) => n.id === context.originNodeId);
    if (match) {
      originNodeId = match.id;
    } else {
      warnings.push(
        'Requested origin waypoint is unavailable or not verified in the current graph.',
      );
    }
  }

  let destinationNodeId: string | null = null;
  if (context.destinationNodeId) {
    const match = eligibleNodes.find((n) => n.id === context.destinationNodeId);
    if (!match) {
      warnings.push(
        'Requested destination waypoint is unavailable or not verified in the current graph.',
      );
    } else if (match.id === originNodeId) {
      warnings.push(
        'Incoming origin and destination were identical; please select a distinct destination.',
      );
    } else {
      destinationNodeId = match.id;
    }
  }

  return {
    stadiumId: context.stadiumId ?? null,
    levelId,
    originNodeId,
    destinationNodeId,
    includeUnverified: allowUnverified,
    warnings,
  };
}

export interface TicketQrMetadata {
  gate?: string;
  stadiumId?: string;
  stadiumCode?: string;
}

export function parseTicketQrMetadata(qrData: string | null | undefined): TicketQrMetadata {
  if (!qrData) {
    return {};
  }
  try {
    const parsed = JSON.parse(qrData) as Record<string, unknown>;
    return {
      gate: typeof parsed.gate === 'string' ? parsed.gate.trim() : undefined,
      stadiumId: typeof parsed.stadiumId === 'string' ? parsed.stadiumId.trim() : undefined,
      stadiumCode: typeof parsed.stadiumCode === 'string' ? parsed.stadiumCode.trim() : undefined,
    };
  } catch {
    return {};
  }
}

function normalizeGateIdentifier(raw: string): string {
  return raw.trim().toUpperCase().replace(/[\s_]+/g, '-');
}

export type TicketNavigationEligibility =
  | {
      kind: 'gate';
      stadium: StadiumDto;
      gateCode: string;
      destinationNode: NavigationNodeDto;
      actionLabel: 'Navigate to My Gate';
      reason: string;
    }
  | {
      kind: 'stadium';
      stadium: StadiumDto;
      gateCode: string | null;
      actionLabel: 'Open Stadium Navigation';
      reason: string;
    }
  | {
      kind: 'operator_simulation';
      stadium: StadiumDto;
      gateCode: string | null;
      actionLabel: 'Open Simulation Preview';
      reason: string;
    }
  | {
      kind: 'unavailable';
      stadium: StadiumDto | null;
      gateCode: string | null;
      actionLabel: null;
      reason: string;
    };

/**
 * Determines reliable indoor navigation eligibility for a Ticket without
 * fabricating stadium IDs, inferring destinations from seat numbers, or
 * trusting unverified/placeholder geometry for public routing.
 */
export function resolveTicketNavigationEligibility(params: {
  ticket: Ticket | null | undefined;
  backendStadiums: readonly StadiumDto[];
  verifiedGates: readonly VenueGateDto[];
  verifiedNodes: readonly NavigationNodeDto[];
  auth: BackendAuthSnapshot;
}): TicketNavigationEligibility {
  const { ticket, backendStadiums, verifiedGates, verifiedNodes, auth } = params;
  if (!ticket) {
    return {
      kind: 'unavailable',
      stadium: null,
      gateCode: null,
      actionLabel: null,
      reason: 'Select a ticket to inspect indoor wayfinding eligibility.',
    };
  }

  const qrMeta = parseTicketQrMetadata(ticket.qrData);
  const gateCode = ticket.gateCode?.trim() || qrMeta.gate || null;
  const candidateStadiumId = ticket.stadiumId?.trim() || qrMeta.stadiumId || null;
  const candidateStadiumCode = ticket.stadiumCode?.trim() || qrMeta.stadiumCode || null;
  const candidateVenueName =
    ticket.venueName?.trim() || KNOWN_EVENT_VENUE_NAMES[ticket.eventId] || null;

  const matchedStadium =
    (candidateStadiumId
      ? backendStadiums.find((s) => s.id === candidateStadiumId)
      : undefined) ??
    (candidateStadiumCode
      ? backendStadiums.find(
          (s) => s.code.toLowerCase() === candidateStadiumCode.toLowerCase(),
        )
      : undefined) ??
    (candidateVenueName
      ? backendStadiums.find(
          (s) => s.name.trim().toLowerCase() === candidateVenueName.toLowerCase(),
        )
      : undefined) ??
    null;

  if (ticket.status === 'cancelled' || ticket.status === 'revoked') {
    return {
      kind: 'unavailable',
      stadium: matchedStadium,
      gateCode,
      actionLabel: null,
      reason: `This ticket pass is ${ticket.status}; gate route guidance is disabled.`,
    };
  }

  if (!matchedStadium) {
    return {
      kind: 'unavailable',
      stadium: null,
      gateCode,
      actionLabel: null,
      reason: candidateVenueName
        ? `Indoor wayfinding is unavailable for ${candidateVenueName} (not registered in the Spring Boot spatial catalog).`
        : 'Ticket does not carry a reliable stadium identifier for indoor wayfinding.',
    };
  }

  const publicVerifiedNodes = verifiedNodes.filter(
    (node) =>
      node.stadiumId === matchedStadium.id &&
      isVerifiedProvenance(node.provenanceStatus),
  );

  // Case A: Verified gate AND verified gate waypoint node both exist
  if (gateCode && publicVerifiedNodes.length > 0) {
    const normalizedGate = normalizeGateIdentifier(gateCode);
    const verifiedGateRecord = verifiedGates.find(
      (g) =>
        g.stadiumId === matchedStadium.id &&
        isVerifiedProvenance(g.provenanceStatus) &&
        normalizeGateIdentifier(g.gateCode) === normalizedGate,
    );

    const matchingGateNode = publicVerifiedNodes.find((n) => {
      if (n.nodeType !== 'GATE' && n.nodeType !== 'ENTRY_POINT') {
        return false;
      }
      const normalizedNode = normalizeGateIdentifier(n.nodeCode);
      return (
        normalizedNode === normalizedGate ||
        normalizedNode === `NAV-${normalizedGate}`
      );
    });

    if (verifiedGateRecord && matchingGateNode) {
      return {
        kind: 'gate',
        stadium: matchedStadium,
        gateCode,
        destinationNode: matchingGateNode,
        actionLabel: 'Navigate to My Gate',
        reason: `Verified route waypoint matched for ${verifiedGateRecord.name}.`,
      };
    }
  }

  // Case B: Verified public stadium graph exists, but ticket gate has no verified node mapping
  if (publicVerifiedNodes.length > 0) {
    return {
      kind: 'stadium',
      stadium: matchedStadium,
      gateCode,
      actionLabel: 'Open Stadium Navigation',
      reason: gateCode
        ? `Gate ${gateCode} has no verified indoor node mapping; open stadium navigation to choose an available destination.`
        : 'Ticket has no gate assignment; open stadium navigation to choose your destination manually.',
    };
  }

  // Operator fallback only when STAFF/COMMAND_ADMIN and verified public graph is absent
  if (canInspectUnverifiedOrSimulate(auth)) {
    return {
      kind: 'operator_simulation',
      stadium: matchedStadium,
      gateCode,
      actionLabel: 'Open Simulation Preview',
      reason: `${matchedStadium.name} (${matchedStadium.code}) has no published public indoor graph yet. Authorized operators can inspect draft/placeholder geometry in simulation mode.`,
    };
  }

  return {
    kind: 'unavailable',
    stadium: matchedStadium,
    gateCode,
    actionLabel: null,
    reason: gateCode
      ? `${matchedStadium.name} (${matchedStadium.code}) does not have a published live indoor graph or verified mapping for ${gateCode} yet.`
      : `${matchedStadium.name} (${matchedStadium.code}) does not have a published live indoor graph yet.`,
  };
}
