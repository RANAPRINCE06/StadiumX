import { INDIA_STADIUM_REGISTRY } from '../registry/indiaStadiumRegistry';
import { PRIORITY_VENUE_SPECS } from '../stadiums/priorityVenues';
import { buildSeatCatalogForStadium } from '../seating/sharedSeatEngine';
import { computeViewFromSeatRig } from '../seat-view/viewFromSeatEngine';

export interface StadiumEcosystemValidationResult {
  readonly passed: boolean;
  readonly totalVenues: number;
  readonly ready3DCount: number;
  readonly researchedOnlyCount: number;
  readonly issues: readonly string[];
}

export function validateIndiaStadiumEcosystem(): StadiumEcosystemValidationResult {
  const issues: string[] = [];
  const ids = new Set<string>();
  const codes = new Set<string>();

  for (const entry of INDIA_STADIUM_REGISTRY) {
    if (ids.has(entry.id)) issues.push(`Duplicate stadium id: ${entry.id}`);
    ids.add(entry.id);

    if (codes.has(entry.code)) issues.push(`Duplicate stadium code: ${entry.code}`);
    codes.add(entry.code);

    const { lat, lng } = entry.coordinates.value;
    if (lat < 6 || lat > 37.5 || lng < 67 || lng > 97.5) {
      issues.push(`Coordinates out of India bounds for ${entry.officialName}: (${lat}, ${lng})`);
    }

    if (entry.modelStatus === '3D_READY') {
      if (!entry.modelPrioritySlug) {
        issues.push(`3D_READY venue missing modelPrioritySlug: ${entry.officialName}`);
      } else if (
        entry.modelPrioritySlug !== 'nms-ahm' &&
        !PRIORITY_VENUE_SPECS[entry.modelPrioritySlug]
      ) {
        issues.push(`3D_READY venue missing architectural spec: ${entry.modelPrioritySlug}`);
      }
    }
  }

  // Validate all 4 new priority venue seat catalogs and View From Seat camera rigs
  for (const [slug, spec] of Object.entries(PRIORITY_VENUE_SPECS)) {
    const seats = buildSeatCatalogForStadium(spec);
    if (seats.length < 100) {
      issues.push(`Seat catalog unexpectedly small for ${slug}: ${seats.length}`);
    }
    const seatIds = new Set<string>();
    for (const seat of seats) {
      if (seatIds.has(seat.seatId)) {
        issues.push(`Duplicate seatId in ${slug}: ${seat.seatId}`);
      }
      seatIds.add(seat.seatId);
      if (seat.inventoryStatus !== 'ESTIMATED_NON_BOOKABLE') {
        issues.push(`Seat marked bookable unexpectedly in ${slug}: ${seat.seatId}`);
      }
    }

    const firstRig = computeViewFromSeatRig(spec, seats[0]);
    if (
      !Number.isFinite(firstRig.eyePosition[1]) ||
      firstRig.eyePosition[1] <= seats[0].worldPosition[1]
    ) {
      issues.push(`Invalid View From Seat eye height for ${slug}`);
    }
  }

  const ready3DCount = INDIA_STADIUM_REGISTRY.filter((s) => s.modelStatus === '3D_READY').length;
  const researchedOnlyCount = INDIA_STADIUM_REGISTRY.filter(
    (s) => s.modelStatus === 'RESEARCHED_ONLY',
  ).length;

  return {
    passed: issues.length === 0,
    totalVenues: INDIA_STADIUM_REGISTRY.length,
    ready3DCount,
    researchedOnlyCount,
    issues,
  };
}
