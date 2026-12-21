import { localToThreeJsPoint } from '@/features/digital-twin/utils/digitalTwinCoordinates';
import { isVerifiedProvenance } from '@/features/navigation/navigationApi';
import type {
  SpatialGateMappingDto,
  SpatialSeatMappingDto,
  SpatialSectionMappingDto,
  StadiumSpatialMappingBundleDto,
} from '@/shared/types/venue';
import {
  NMS_ARCHITECTURAL_SPEC,
  NMS_STAND_SECTORS,
  type NmsStandSectorSpec,
} from '../nmsArchitectData';
import type { NmsSeatSelectionRecord } from './seatSelectionUtils';

export type NmsGateCategory = 'all' | 'spectator' | 'vip' | 'staff' | 'emergency';

export interface NmsResolvedGateMarker {
  readonly id: string;
  readonly gateCode: string;
  readonly name: string;
  readonly gateType: string;
  readonly category: Exclude<NmsGateCategory, 'all'>;
  readonly worldPosition: readonly [number, number, number];
  readonly cameraPosition: readonly [number, number, number];
  readonly cameraTarget: readonly [number, number, number];
  readonly turnstileCount: number;
  readonly accessible: boolean;
  readonly entryRestrictions: string | null;
  readonly associatedSectionCodes: readonly string[];
  readonly provenanceStatus: string;
  readonly isVerified: boolean;
  readonly sourceAttribution: string | null;
}

export interface NmsResolvedSectionOverlay {
  readonly id: string;
  readonly sectionCode: string;
  readonly name: string;
  readonly tier: string;
  readonly standName: string;
  readonly blockCode: string | null;
  readonly capacity: number | null;
  readonly mappedSeatCount: number;
  readonly sectorId: string | null;
  readonly associatedGateCodes: readonly string[];
  readonly worldCenter: readonly [number, number, number];
  readonly cameraPosition: readonly [number, number, number];
  readonly cameraTarget: readonly [number, number, number];
  readonly provenanceStatus: string;
  readonly isVerified: boolean;
  readonly sourceAttribution: string | null;
}

export interface NmsSeatMappingContext {
  readonly hierarchyPath: string;
  readonly seatId: string;
  readonly officialSeatCode: string | null;
  readonly isVerifiedOfficialSeat: boolean;
  readonly provenanceStatus: string;
  readonly matchedSection: NmsResolvedSectionOverlay | null;
  readonly recommendedGates: readonly NmsResolvedGateMarker[];
  readonly availabilityStatus: string | null;
}

function classifyGateCategory(gateType: string | null | undefined): Exclude<NmsGateCategory, 'all'> {
  const upper = (gateType ?? '').trim().toUpperCase();
  if (upper.includes('VIP')) return 'vip';
  if (upper.includes('EMERGENCY') || upper.includes('EXIT')) return 'emergency';
  if (upper.includes('STAFF') || upper.includes('SERVICE') || upper.includes('INTERNAL')) {
    return 'staff';
  }
  return 'spectator';
}

function computePolarPodiumPosition(angleDeg: number, radiusScale = 1.0): readonly [number, number, number] {
  const rad = (angleDeg * Math.PI) / 180;
  const rx = 178 * radiusScale;
  const rz = rx * NMS_ARCHITECTURAL_SPEC.geometry.bowlAspectZ;
  const x = Math.round(Math.cos(rad) * rx * 10) / 10;
  const z = Math.round(Math.sin(rad) * rz * 10) / 10;
  const y = NMS_ARCHITECTURAL_SPEC.geometry.podiumDeckY + 2.4;
  return [x, y, z];
}

function buildGateCameraFromWorldPos(
  pos: readonly [number, number, number],
): { position: readonly [number, number, number]; target: readonly [number, number, number] } {
  const [x, y, z] = pos;
  const len = Math.hypot(x, z) || 1;
  const nx = x / len;
  const nz = z / len;
  return {
    position: [
      Math.round((x + nx * 46) * 10) / 10,
      Math.round((y + 18) * 10) / 10,
      Math.round((z + nz * 46) * 10) / 10,
    ],
    target: [x, y + 1.5, z],
  };
}

const ESTIMATED_NMS_GATE_SPECS: readonly {
  gateCode: string;
  name: string;
  gateType: string;
  angleDeg: number;
  turnstileCount: number;
  accessible: boolean;
  entryRestrictions: string | null;
  associatedSectionCodes: readonly string[];
}[] = [
  {
    gateCode: 'GATE-1',
    name: 'North Plaza Spectator Entry (Sabarmati / Reliance End)',
    gateType: 'MAIN_GATE',
    angleDeg: -90,
    turnstileCount: 18,
    accessible: true,
    entryRestrictions: 'General & Lower/Upper Bowl Ticketholders',
    associatedSectionCodes: ['N', 'NE', 'NW', 'SEC-REL-L'],
  },
  {
    gateCode: 'GATE-2',
    name: 'East Concourse Spectator Gate',
    gateType: 'SPECTATOR_ENTRANCE',
    angleDeg: 0,
    turnstileCount: 14,
    accessible: true,
    entryRestrictions: 'East & South-East Gallery Stands',
    associatedSectionCodes: ['E', 'NE', 'SE'],
  },
  {
    gateCode: 'GATE-3',
    name: 'South Adani Pavilion VIP & Hospitality Gate',
    gateType: 'VIP_ENTRANCE',
    angleDeg: 90,
    turnstileCount: 8,
    accessible: true,
    entryRestrictions: 'Hospitality Pass / VIP Box / Credentialed Vehicle Drop-Off',
    associatedSectionCodes: ['S', 'SE', 'SW', 'VIP_BOX'],
  },
  {
    gateCode: 'GATE-4',
    name: 'West Clubhouse & Accessible Ramp Entry',
    gateType: 'SPECTATOR_ENTRANCE',
    angleDeg: 180,
    turnstileCount: 14,
    accessible: true,
    entryRestrictions: 'Wheelchair Priority Ramp & West Stand Access',
    associatedSectionCodes: ['W', 'SW', 'NW', 'SEC-WES-L'],
  },
  {
    gateCode: 'GATE-STAFF-N',
    name: 'Broadcast & Operations Logistics Access',
    gateType: 'STAFF_ENTRANCE',
    angleDeg: -115,
    turnstileCount: 4,
    accessible: false,
    entryRestrictions: 'STAFF / MATCH_OFFICIAL / BROADCAST_CREW ONLY',
    associatedSectionCodes: ['N', 'NW'],
  },
  {
    gateCode: 'GATE-EMRG-SE',
    name: 'South-East Bowl Emergency Egress Portal',
    gateType: 'EMERGENCY_EXIT',
    angleDeg: 45,
    turnstileCount: 6,
    accessible: true,
    entryRestrictions: 'Emergency & Guided Bowl Egress Only',
    associatedSectionCodes: ['SE', 'E', 'S'],
  },
];

function sectorIdForSectionCode(sectionCode: string): string | null {
  const upper = sectionCode.trim().toUpperCase();
  const exact = NMS_STAND_SECTORS.find((s) => s.id === upper);
  if (exact) return exact.id;
  if (upper.includes('REL') || upper.startsWith('NORTH')) return 'N';
  if (upper.includes('ADA') || upper.startsWith('SOUTH')) return 'S';
  if (upper.includes('EAS')) return 'E';
  if (upper.includes('WES')) return 'W';
  return null;
}

function findFallbackSectorCamera(
  sectionCode: string,
): {
  sectorId: string | null;
  worldCenter: readonly [number, number, number];
  cameraPosition: readonly [number, number, number];
  cameraTarget: readonly [number, number, number];
} {
  const sectorId = sectorIdForSectionCode(sectionCode) ?? 'E';
  const sector: NmsStandSectorSpec =
    NMS_STAND_SECTORS.find((s) => s.id === sectorId) ?? NMS_STAND_SECTORS[0];
  const rad = (sector.angleDeg * Math.PI) / 180;
  const rx = 122;
  const rz = rx * NMS_ARCHITECTURAL_SPEC.geometry.bowlAspectZ;
  return {
    sectorId: sector.id,
    worldCenter: [
      Math.round(Math.cos(rad) * rx * 10) / 10,
      sector.tierFocus === 'UPPER' ? 32 : 12,
      Math.round(Math.sin(rad) * rz * 10) / 10,
    ],
    cameraPosition: sector.cameraPosition,
    cameraTarget: sector.cameraTarget,
  };
}

export function resolveNmsGateMarkers(
  bundle: StadiumSpatialMappingBundleDto | null | undefined,
): NmsResolvedGateMarker[] {
  const verifiedBackendGates: SpatialGateMappingDto[] = (bundle?.gates ?? []).filter((g) =>
    isVerifiedProvenance(g.provenanceStatus),
  );

  if (verifiedBackendGates.length > 0) {
    return verifiedBackendGates.map((g, idx) => {
      let worldPosition: readonly [number, number, number];
      if (typeof g.localX === 'number' && typeof g.localY === 'number') {
        const pt = localToThreeJsPoint({
          x: g.localX,
          y: g.localY,
          z: g.localZ ?? NMS_ARCHITECTURAL_SPEC.geometry.podiumDeckY + 2.4,
        });
        worldPosition = [pt.x, pt.y, pt.z];
      } else {
        const fallbackSpec =
          ESTIMATED_NMS_GATE_SPECS.find(
            (spec) => spec.gateCode.toUpperCase() === g.gateCode.trim().toUpperCase(),
          ) ?? ESTIMATED_NMS_GATE_SPECS[idx % ESTIMATED_NMS_GATE_SPECS.length];
        worldPosition = computePolarPodiumPosition(fallbackSpec.angleDeg);
      }

      const cam = buildGateCameraFromWorldPos(worldPosition);
      return {
        id: g.id,
        gateCode: g.gateCode,
        name: g.name,
        gateType: g.gateType,
        category: classifyGateCategory(g.gateType),
        worldPosition,
        cameraPosition: cam.position,
        cameraTarget: cam.target,
        turnstileCount: g.turnstileCount,
        accessible: g.accessible,
        entryRestrictions: g.entryRestrictions,
        associatedSectionCodes: g.associatedSectionCodes,
        provenanceStatus: g.provenanceStatus,
        isVerified: true,
        sourceAttribution: g.sourceAttribution,
      };
    });
  }

  return ESTIMATED_NMS_GATE_SPECS.map((spec) => {
    const worldPosition = computePolarPodiumPosition(spec.angleDeg);
    const cam = buildGateCameraFromWorldPos(worldPosition);
    return {
      id: `est-gate-${spec.gateCode.toLowerCase()}`,
      gateCode: spec.gateCode,
      name: spec.name,
      gateType: spec.gateType,
      category: classifyGateCategory(spec.gateType),
      worldPosition,
      cameraPosition: cam.position,
      cameraTarget: cam.target,
      turnstileCount: spec.turnstileCount,
      accessible: spec.accessible,
      entryRestrictions: spec.entryRestrictions,
      associatedSectionCodes: spec.associatedSectionCodes,
      provenanceStatus: 'ESTIMATED',
      isVerified: false,
      sourceAttribution: 'Estimated NMS Architectural Twin v2 Reference Perimeter',
    };
  });
}

export function resolveNmsSectionMappings(
  bundle: StadiumSpatialMappingBundleDto | null | undefined,
  gates: readonly NmsResolvedGateMarker[],
): NmsResolvedSectionOverlay[] {
  const verifiedBackendSections: SpatialSectionMappingDto[] = (bundle?.sections ?? []).filter((s) =>
    isVerifiedProvenance(s.provenanceStatus),
  );

  if (verifiedBackendSections.length > 0) {
    return verifiedBackendSections.map((s) => {
      const fallback = findFallbackSectorCamera(s.sectionCode);
      const worldCenter: readonly [number, number, number] =
        typeof s.localCenterX === 'number' && typeof s.localCenterY === 'number'
          ? (() => {
              const p = localToThreeJsPoint({
                x: s.localCenterX,
                y: s.localCenterY,
                z: s.localCenterZ ?? fallback.worldCenter[1],
              });
              return [p.x, p.y, p.z] as const;
            })()
          : fallback.worldCenter;

      const linkedGates =
        s.associatedGateCodes.length > 0
          ? s.associatedGateCodes
          : gates
              .filter((g) =>
                g.associatedSectionCodes.some(
                  (c) => c.toUpperCase() === s.sectionCode.toUpperCase(),
                ),
              )
              .map((g) => g.gateCode);

      return {
        id: s.id,
        sectionCode: s.sectionCode,
        name: s.name,
        tier: s.tier,
        standName: s.standName ?? s.name,
        blockCode: s.blockCode,
        capacity: s.capacity,
        mappedSeatCount: s.mappedSeatCount,
        sectorId: fallback.sectorId,
        associatedGateCodes: linkedGates,
        worldCenter,
        cameraPosition: fallback.cameraPosition,
        cameraTarget: fallback.cameraTarget,
        provenanceStatus: s.provenanceStatus,
        isVerified: true,
        sourceAttribution: s.sourceAttribution,
      };
    });
  }

  return NMS_STAND_SECTORS.map((sector) => {
    const fallback = findFallbackSectorCamera(sector.id);
    const linkedGates = gates
      .filter((g) =>
        g.associatedSectionCodes.some((c) => c.toUpperCase() === sector.id.toUpperCase()),
      )
      .map((g) => g.gateCode);
    return {
      id: `est-sec-${sector.id.toLowerCase()}`,
      sectionCode: sector.id,
      name: sector.label,
      tier: sector.tierFocus === 'UPPER' ? 'UPPER_TIER' : 'LOWER_TIER',
      standName: sector.shortLabel,
      blockCode: `BLK-${sector.id}`,
      capacity: null,
      mappedSeatCount: 0,
      sectorId: sector.id,
      associatedGateCodes: linkedGates.length > 0 ? linkedGates : [sector.gateRef.replace(/\s+/g, '-')],
      worldCenter: fallback.worldCenter,
      cameraPosition: sector.cameraPosition,
      cameraTarget: sector.cameraTarget,
      provenanceStatus: 'ESTIMATED',
      isVerified: false,
      sourceAttribution: 'Estimated Procedural Stand Sector Geometry',
    };
  });
}

export function resolveSeatMappingContext(params: {
  seat: NmsSeatSelectionRecord;
  sections: readonly NmsResolvedSectionOverlay[];
  gates: readonly NmsResolvedGateMarker[];
  verifiedSeats?: readonly SpatialSeatMappingDto[];
}): NmsSeatMappingContext {
  const { seat, sections, gates, verifiedSeats = [] } = params;

  const seatSectorPrefix = seat.sectionCode.trim().toUpperCase().replace(/[LU]\d+$/, '');

  const matchedSection =
    sections.find(
      (sec) =>
        sec.sectionCode.toUpperCase() === seat.sectionCode.toUpperCase() ||
        sec.sectorId?.toUpperCase() === seat.sectionCode.toUpperCase() ||
        (seatSectorPrefix.length > 0 && sec.sectorId?.toUpperCase() === seatSectorPrefix) ||
        (seatSectorPrefix.length > 0 && sec.sectionCode.toUpperCase() === seatSectorPrefix),
    ) ?? null;

  const matchingOfficial =
    verifiedSeats.find(
      (o) =>
        isVerifiedProvenance(o.provenanceStatus) &&
        o.sectionCode.toUpperCase() === seat.sectionCode.toUpperCase() &&
        o.rowCode.toUpperCase() === `R${seat.rowNumber}` &&
        o.seatNumber === String(seat.seatNumber),
    ) ?? null;

  const candidateCodes = new Set<string>([
    seat.sectionCode.toUpperCase(),
    ...(seatSectorPrefix ? [seatSectorPrefix] : []),
    ...(matchedSection ? [matchedSection.sectionCode.toUpperCase()] : []),
    ...(matchedSection?.sectorId ? [matchedSection.sectorId.toUpperCase()] : []),
  ]);

  let recommendedGates = gates.filter((g) =>
    g.associatedSectionCodes.some((c) => candidateCodes.has(c.toUpperCase())),
  );
  if (recommendedGates.length === 0 && gates.length > 0) {
    // Geometric proximity fallback using stadium coordinates
    const sorted = [...gates].sort((a, b) => {
      const da = Math.hypot(
        a.worldPosition[0] - seat.worldPosition[0],
        a.worldPosition[2] - seat.worldPosition[2],
      );
      const db = Math.hypot(
        b.worldPosition[0] - seat.worldPosition[0],
        b.worldPosition[2] - seat.worldPosition[2],
      );
      return da - db;
    });
    recommendedGates = sorted.slice(0, 1);
  }

  const tierLabel = seat.tier === 'LOWER' ? 'Lower Tier' : 'Upper Tier';
  const hierarchyPath = `NMS-AHM > ${tierLabel} > ${seat.standLabel} > ${seat.sectionCode} > Row ${seat.rowNumber} > Seat ${seat.seatNumber}`;

  return {
    hierarchyPath,
    seatId: seat.seatId,
    officialSeatCode: matchingOfficial?.officialSeatCode ?? null,
    isVerifiedOfficialSeat: matchingOfficial !== null,
    provenanceStatus: matchingOfficial?.provenanceStatus ?? 'ESTIMATED',
    matchedSection,
    recommendedGates,
    availabilityStatus: matchingOfficial?.availabilityStatus ?? null,
  };
}
