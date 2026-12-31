import type { StadiumArchitecturalSpec, StadiumStandSpec } from '../registry/stadiumRegistryTypes';

/**
 * Shared Individual Seat Selection Engine (Milestone 4).
 *
 * Generates unique, deterministic, stadium-specific seat records driven purely
 * by each venue's own stand geometry, radii, sweep angles, row counts, and tiers.
 *
 * STRICT INVENTORY SAFEGUARD:
 * Every procedurally generated seat carries:
 * - `provenance: 'ESTIMATED_GEOMETRY'`
 * - `inventoryStatus: 'ESTIMATED_NON_BOOKABLE'`
 * Generated seats MUST NEVER be treated or sold as official ticket inventory.
 */

export interface SharedSeatRecord {
  readonly seatId: string;
  readonly stadiumId: string;
  readonly stadiumCode: string;
  readonly standId: string;
  readonly standName: string;
  readonly sectionId: string;
  readonly tier: 1 | 2 | 3;
  readonly rowNumber: number;
  readonly seatNumber: number;
  readonly instanceIndex: number;
  readonly worldPosition: readonly [number, number, number];
  readonly forwardDirection: readonly [number, number, number];
  readonly rotY: number;
  readonly colorHex: string;
  readonly hasRoofOverhang: boolean;
  readonly obstructionNote: string | null;
  readonly provenance: 'ESTIMATED_GEOMETRY';
  readonly inventoryStatus: 'ESTIMATED_NON_BOOKABLE';
}

export function buildSeatCatalogForStadium(
  spec: StadiumArchitecturalSpec,
): SharedSeatRecord[] {
  const catalog: SharedSeatRecord[] = [];

  for (const stand of spec.stands) {
    generateSeatsForStand(spec, stand, catalog);
  }

  return catalog;
}

const WANKHEDE_BAND_PALETTE = [
  '#1D4ED8', // royal blue
  '#2563EB', // cobalt blue
  '#0284C7', // Mumbai sky blue
  '#0EA5E9', // bright sky blue
  '#F59E0B', // warm amber accent
  '#F97316', // warm orange accent
] as const;

function resolveSeatColorHex(
  spec: StadiumArchitecturalSpec,
  stand: StadiumStandSpec,
  rowIndex: number,
  seatIndex: number,
  seatsPerRow: number,
): string {
  if (spec.venueId !== 'wankhede') {
    return stand.seatColorHex;
  }

  // Deterministic horizontal & block band palette matching real Wankhede bowl vibrancy
  const blockIndex = Math.floor((seatIndex / Math.max(1, seatsPerRow)) * 4);
  if (stand.isPavilion) {
    // Club/corporate pavilions lean royal/sky blue with subtle amber hospitality row stripe
    return rowIndex % 5 === 0 ? '#F59E0B' : rowIndex % 2 === 0 ? '#0284C7' : '#1D4ED8';
  }
  if (rowIndex % 7 === 3) {
    return blockIndex % 2 === 0 ? '#F97316' : '#F59E0B';
  }
  if (blockIndex % 2 === 0) {
    return rowIndex % 3 === 0 ? '#0EA5E9' : '#1D4ED8';
  }
  const hash = (rowIndex * 31 + seatIndex * 17) % WANKHEDE_BAND_PALETTE.length;
  return hash === 4 || hash === 5 ? '#0284C7' : WANKHEDE_BAND_PALETTE[hash];
}

function generateSeatsForStand(
  spec: StadiumArchitecturalSpec,
  stand: StadiumStandSpec,
  out: SharedSeatRecord[],
): void {
  const sweep = stand.endAngleRad - stand.startAngleRad;
  const rows = Math.max(1, stand.rows);
  const seatsPerRow = Math.max(1, stand.seatsPerRow);

  for (let r = 0; r < rows; r++) {
    const rowFrac = rows === 1 ? 0.5 : r / (rows - 1);
    const rx = stand.innerRadiusX + (stand.outerRadiusX - stand.innerRadiusX) * rowFrac;
    const rz = rx * spec.aspectZ;
    const y = stand.baseElevationY + (stand.topElevationY - stand.baseElevationY) * rowFrac;

    for (let s = 0; s < seatsPerRow; s++) {
      const colFrac = seatsPerRow === 1 ? 0.5 : (s + 0.5) / seatsPerRow;
      const theta = stand.startAngleRad + sweep * colFrac;

      const x = Math.cos(theta) * rx;
      const z = Math.sin(theta) * rz;

      // Inward horizontal unit vector facing pitch center (0, y, 0)
      const invLen = 1 / Math.max(1e-6, Math.hypot(x, z));
      const fx = -x * invLen;
      const fz = -z * invLen;
      const rotY = Math.atan2(fx, fz);

      const sectionIdx = Math.floor(colFrac * 3) + 1;
      const sectionId = `${stand.id.toUpperCase()}-S${sectionIdx}`;
      const rowNumber = r + 1;
      const seatNumber = s + 1;
      const seatId = `${spec.code}:${stand.id.toUpperCase()}:T${stand.tier}:R${String(rowNumber).padStart(2, '0')}:C${String(seatNumber).padStart(3, '0')}`;

      out.push({
        seatId,
        stadiumId: spec.registryId,
        stadiumCode: spec.code,
        standId: stand.id,
        standName: stand.name,
        sectionId,
        tier: stand.tier,
        rowNumber,
        seatNumber,
        instanceIndex: out.length,
        worldPosition: [x, y, z],
        forwardDirection: [fx, 0, fz],
        rotY,
        colorHex: resolveSeatColorHex(spec, stand, r, s, seatsPerRow),
        hasRoofOverhang: stand.hasRoofOverhang,
        obstructionNote: stand.obstructionNote ?? null,
        provenance: 'ESTIMATED_GEOMETRY',
        inventoryStatus: 'ESTIMATED_NON_BOOKABLE',
      });
    }
  }
}

export function pickSharedSeatByInstanceId(
  catalog: readonly SharedSeatRecord[],
  instanceId: number | undefined,
): SharedSeatRecord | null {
  if (instanceId === undefined || instanceId < 0 || instanceId >= catalog.length) {
    return null;
  }
  return catalog[instanceId] ?? null;
}

export function groupSeatCountByStand(
  catalog: readonly SharedSeatRecord[],
): Record<string, number> {
  const counts: Record<string, number> = {};
  for (let i = 0; i < catalog.length; i++) {
    const id = catalog[i].standId;
    counts[id] = (counts[id] ?? 0) + 1;
  }
  return counts;
}
