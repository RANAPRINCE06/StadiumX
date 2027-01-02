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

const EDEN_BAND_PALETTE = [
  '#1E3A8A', // Eden deep blue
  '#2563EB', // Kolkata royal blue
  '#0D9488', // Eden heritage teal
  '#E2E8F0', // crisp white aisle/stripe accent
  '#D97706', // club gold accent
] as const;

const CHINNASWAMY_BAND_PALETTE = [
  '#991B1B', // deep crimson/maroon
  '#DC2626', // RCB/KSCA scarlet
  '#F59E0B', // warm amber/gold
  '#D97706', // deep gold accent
  '#334155', // charcoal slate
  '#1F2937', // dark stadium charcoal
] as const;

const HPCA_BAND_PALETTE = [
  '#F59E0B', // warm Himalayan gold
  '#D97706', // deep amber
  '#0D9488', // mountain teal
  '#B91C1C', // Tibetan crimson
  '#C2410C', // terracotta
  '#475569', // slate stone
] as const;

const CHEPAUK_BAND_PALETTE = [
  '#FACC15', // CSK whistle-podu yellow
  '#F59E0B', // warm amber gold
  '#EAB308', // bright canary gold
  '#0284C7', // Marina ocean blue
  '#0D9488', // coastal teal
  '#0369A1', // deep Bay of Bengal blue
] as const;

const DELHI_BAND_PALETTE = [
  '#1D4ED8', // Delhi Capitals royal blue
  '#1E3A8A', // Kotla navy
  '#DC2626', // Delhi crimson
  '#B91C1C', // deep red
  '#E2E8F0', // crisp light grey aisle/accent
  '#475569', // warm slate accent
] as const;

const HYDERABAD_BAND_PALETTE = [
  '#F97316', // Sunrisers fiery orange
  '#EA580C', // deep burnt orange
  '#F59E0B', // warm amber
  '#1E293B', // deep charcoal
  '#334155', // slate charcoal
  '#F8FAFC', // crisp white aisle marker
] as const;

const EKANA_BAND_PALETTE = [
  '#7DD3FC', // soft ice/sky blue
  '#38BDF8', // clear sky blue
  '#E07A5F', // muted coral / terracotta-rose
  '#C97A7E', // soft terracotta-rose
  '#64748B', // architectural slate-grey
  '#F8FAFC', // crisp white aisle break
] as const;

const MCA_PUNE_BAND_PALETTE = [
  '#1E293B', // deep charcoal
  '#334155', // architectural slate
  '#1E3A5F', // deep dusk blue
  '#0F172A', // midnight charcoal
  '#D97706', // subtle warm amber accent
  '#E2E8F0', // crisp light-grey aisle marker
] as const;

const JAIPUR_BAND_PALETTE = [
  '#EC4899', // Rajasthan Royals royal pink
  '#BE185D', // rich Jaipur magenta
  '#1E293B', // deep slate
  '#1E3A8A', // royal indigo navy
  '#FDE68A', // warm sandstone cream
  '#E8C5B8', // soft Pink City sandstone
] as const;

const HOLKAR_INDORE_BAND_PALETTE = [
  '#1D4ED8', // crisp royal blue
  '#1E293B', // charcoal bowl tier
  '#334155', // architectural slate
  '#EAB308', // warm golden yellow band
  '#FACC15', // sunlit yellow accent
  '#2563EB', // cobalt blue
] as const;

function resolveSeatColorHex(
  spec: StadiumArchitecturalSpec,
  stand: StadiumStandSpec,
  rowIndex: number,
  seatIndex: number,
  seatsPerRow: number,
): string {
  if (spec.venueId === 'holkar-indore') {
    const blockCount = 6;
    const blockSize = Math.max(1, Math.floor(seatsPerRow / blockCount));
    if (seatIndex % blockSize === 0 && seatIndex > 0) {
      return '#F8FAFC'; // crisp white aisle marker
    }
    const blockIndex = Math.floor((seatIndex / Math.max(1, seatsPerRow)) * blockCount);
    if (stand.isPavilion) {
      return rowIndex % 4 === 0 ? '#EAB308' : rowIndex % 2 === 0 ? '#1E293B' : '#1D4ED8';
    }
    if (stand.id.includes('corner')) {
      return rowIndex % 3 === 0 ? '#1E293B' : rowIndex % 2 === 0 ? '#334155' : '#EAB308';
    }
    if (stand.tier === 2) {
      // Balance blue, slate/charcoal, and warm yellow/gold seating bands across G+2 upper galleries
      if (rowIndex % 5 === 0) return '#1E293B';
      if (rowIndex % 5 === 2) return '#EAB308';
      return (blockIndex + Math.floor(rowIndex / 3)) % 2 === 0 ? '#1D4ED8' : '#334155';
    }
    const hash = (rowIndex * 19 + seatIndex * 7) % HOLKAR_INDORE_BAND_PALETTE.length;
    return HOLKAR_INDORE_BAND_PALETTE[hash];
  }

  if (spec.venueId === 'sawai-mansingh-jaipur') {
    const blockCount = 6;
    const blockSize = Math.max(1, Math.floor(seatsPerRow / blockCount));
    if (seatIndex % blockSize === 0 && seatIndex > 0) {
      return '#F8FAFC'; // crisp white aisle break
    }
    const blockIndex = Math.floor((seatIndex / Math.max(1, seatsPerRow)) * blockCount);
    if (stand.isPavilion) {
      return rowIndex % 4 === 0 ? '#FDE68A' : rowIndex % 2 === 0 ? '#EC4899' : '#1E293B';
    }
    if (stand.id.includes('corner')) {
      return rowIndex % 3 === 0 ? '#BE185D' : '#1E3A8A';
    }
    if (rowIndex % 6 === 3) {
      return blockIndex % 2 === 0 ? '#E8C5B8' : '#BE185D';
    }
    const hash = (rowIndex * 29 + seatIndex * 11) % JAIPUR_BAND_PALETTE.length;
    return JAIPUR_BAND_PALETTE[hash];
  }

  if (spec.venueId === 'mca-pune') {
    const blockCount = 6;
    const blockSize = Math.max(1, Math.floor(seatsPerRow / blockCount));
    if (seatIndex % blockSize === 0 && seatIndex > 0) {
      return '#E2E8F0'; // crisp light-grey aisle marker
    }
    const blockIndex = Math.floor((seatIndex / Math.max(1, seatsPerRow)) * blockCount);
    if (stand.isPavilion) {
      return rowIndex % 5 === 0 ? '#F59E0B' : rowIndex % 2 === 0 ? '#1E293B' : '#1E3A5F';
    }
    if (stand.id.includes('corner')) {
      return rowIndex % 4 === 0 ? '#334155' : '#0F172A';
    }
    if (rowIndex % 8 === 4) {
      return blockIndex % 2 === 0 ? '#D97706' : '#334155';
    }
    const hash = (rowIndex * 23 + seatIndex * 13) % MCA_PUNE_BAND_PALETTE.length;
    return hash === 5 || hash === 4 ? '#1E3A5F' : MCA_PUNE_BAND_PALETTE[hash];
  }

  if (spec.venueId === 'ekana-lucknow') {
    const blockCount = 6;
    const blockSize = Math.max(1, Math.floor(seatsPerRow / blockCount));
    if (seatIndex % blockSize === 0 && seatIndex > 0) {
      return '#F8FAFC'; // crisp white aisle break
    }
    const blockIndex = Math.floor((seatIndex / Math.max(1, seatsPerRow)) * blockCount);
    if (stand.isPavilion) {
      return rowIndex % 4 === 0 ? '#E07A5F' : rowIndex % 2 === 0 ? '#64748B' : '#7DD3FC';
    }
    if (stand.id.includes('corner')) {
      return rowIndex % 3 === 0 ? '#C97A7E' : '#64748B';
    }
    if (rowIndex % 7 === 3) {
      return blockIndex % 2 === 0 ? '#E07A5F' : '#7DD3FC';
    }
    const hash = (rowIndex * 29 + seatIndex * 17) % EKANA_BAND_PALETTE.length;
    return hash === 5 ? '#38BDF8' : EKANA_BAND_PALETTE[hash];
  }

  if (spec.venueId === 'rajiv-gandhi-hyderabad') {
    const blockCount = 6;
    const blockSize = Math.max(1, Math.floor(seatsPerRow / blockCount));
    if (seatIndex % blockSize === 0 && seatIndex > 0) {
      return '#F8FAFC'; // crisp white aisle marker
    }
    const blockIndex = Math.floor((seatIndex / Math.max(1, seatsPerRow)) * blockCount);
    if (stand.isPavilion) {
      return rowIndex % 4 === 0 ? '#F59E0B' : rowIndex % 2 === 0 ? '#F97316' : '#1E293B';
    }
    if (stand.id.includes('corner')) {
      return rowIndex % 3 === 0 ? '#EA580C' : '#334155';
    }
    if (rowIndex % 6 === 3) {
      return blockIndex % 2 === 0 ? '#F59E0B' : '#EA580C';
    }
    const hash = (rowIndex * 23 + seatIndex * 11) % HYDERABAD_BAND_PALETTE.length;
    return hash === 5 ? '#F97316' : HYDERABAD_BAND_PALETTE[hash];
  }

  if (spec.venueId === 'arun-jaitley-delhi') {
    const blockCount = 6;
    const blockSize = Math.max(1, Math.floor(seatsPerRow / blockCount));
    if (seatIndex % blockSize === 0 && seatIndex > 0) {
      return rowIndex % 2 === 0 ? '#E2E8F0' : '#475569'; // crisp grey/white aisle markers
    }
    const blockIndex = Math.floor((seatIndex / Math.max(1, seatsPerRow)) * blockCount);
    if (stand.isPavilion) {
      return rowIndex % 4 === 0 ? '#DC2626' : rowIndex % 2 === 0 ? '#1E3A8A' : '#1D4ED8';
    }
    if (stand.tier === 3) {
      if (rowIndex % 5 === 2) return blockIndex % 2 === 0 ? '#DC2626' : '#E2E8F0';
      return blockIndex % 2 === 0 ? '#1D4ED8' : '#1E3A8A';
    }
    if (rowIndex % 6 === 3) {
      return blockIndex % 2 === 0 ? '#B91C1C' : '#DC2626';
    }
    const hash = (rowIndex * 29 + seatIndex * 13) % DELHI_BAND_PALETTE.length;
    return DELHI_BAND_PALETTE[hash];
  }

  if (spec.venueId === 'ma-chidambaram-chennai') {
    const blockCount = 6;
    const blockSize = Math.max(1, Math.floor(seatsPerRow / blockCount));
    if (seatIndex % blockSize === 0 && seatIndex > 0) {
      return rowIndex % 2 === 0 ? '#F8FAFC' : '#334155'; // crisp white/slate aisle markers
    }
    const blockIndex = Math.floor((seatIndex / Math.max(1, seatsPerRow)) * blockCount);
    if (stand.isPavilion) {
      return rowIndex % 4 === 0 ? '#0284C7' : rowIndex % 2 === 0 ? '#FACC15' : '#F59E0B';
    }
    if (rowIndex % 6 === 3) {
      return blockIndex % 2 === 0 ? '#F8FAFC' : '#0D9488';
    }
    if (blockIndex % 2 === 0) {
      return rowIndex % 3 === 0 ? '#F59E0B' : '#FACC15';
    }
    const hash = (rowIndex * 23 + seatIndex * 11) % CHEPAUK_BAND_PALETTE.length;
    return CHEPAUK_BAND_PALETTE[hash];
  }

  if (spec.venueId === 'hpca-dharamshala') {
    const blockCount = 5;
    const blockSize = Math.max(1, Math.floor(seatsPerRow / blockCount));
    if (seatIndex % blockSize === 0 && seatIndex > 0) {
      return '#E2E8F0'; // crisp aisle marker between seating blocks
    }
    const blockIndex = Math.floor((seatIndex / Math.max(1, seatsPerRow)) * blockCount);
    if (stand.isPavilion) {
      return rowIndex % 4 === 0 ? '#F59E0B' : rowIndex % 2 === 0 ? '#B91C1C' : '#D97706';
    }
    if (stand.id === 'north-terrace') {
      if (rowIndex % 5 === 2) return '#F59E0B';
      return blockIndex % 2 === 0 ? '#0D9488' : '#C2410C';
    }
    if (rowIndex % 6 === 3) {
      return blockIndex % 2 === 0 ? '#F59E0B' : '#B91C1C';
    }
    const hash = (rowIndex * 19 + seatIndex * 7) % HPCA_BAND_PALETTE.length;
    return HPCA_BAND_PALETTE[hash];
  }

  if (spec.venueId === 'chinnaswamy') {
    const blockCount = 5;
    const blockSize = Math.max(1, Math.floor(seatsPerRow / blockCount));
    if (seatIndex % blockSize === 0 && seatIndex > 0) {
      return '#E2E8F0'; // crisp aisle marker between blocks
    }
    const blockIndex = Math.floor((seatIndex / Math.max(1, seatsPerRow)) * blockCount);
    if (stand.isPavilion) {
      return rowIndex % 4 === 0 ? '#F59E0B' : rowIndex % 2 === 0 ? '#991B1B' : '#D97706';
    }
    if (stand.tier === 3) {
      // Upper bowl blends charcoal/slate with warm amber & crimson stripes
      if (rowIndex % 6 === 2) return blockIndex % 2 === 0 ? '#F59E0B' : '#DC2626';
      return rowIndex % 2 === 0 ? '#334155' : '#1F2937';
    }
    if (rowIndex % 5 === 2) {
      return blockIndex % 2 === 0 ? '#D97706' : '#F59E0B';
    }
    const hash = (rowIndex * 23 + seatIndex * 11) % CHINNASWAMY_BAND_PALETTE.length;
    return CHINNASWAMY_BAND_PALETTE[hash];
  }

  if (spec.venueId === 'eden-gardens') {
    const blockCount = 6;
    const posInBlock = (seatIndex % Math.max(1, Math.floor(seatsPerRow / blockCount)));
    // Subtle crisp white aisle marker along block edges
    if (posInBlock === 0 && seatIndex > 0) {
      return '#E2E8F0';
    }
    const blockIndex = Math.floor((seatIndex / Math.max(1, seatsPerRow)) * blockCount);
    if (stand.isPavilion) {
      return rowIndex % 4 === 0 ? '#D97706' : rowIndex % 2 === 0 ? '#1E3A8A' : '#F59E0B';
    }
    if (rowIndex % 8 === 4) {
      return blockIndex % 2 === 0 ? '#E2E8F0' : '#D97706';
    }
    if (blockIndex % 2 === 0) {
      return rowIndex % 3 === 0 ? '#0D9488' : '#1E3A8A';
    }
    const hash = (rowIndex * 29 + seatIndex * 13) % EDEN_BAND_PALETTE.length;
    return hash === 3 ? '#2563EB' : EDEN_BAND_PALETTE[hash];
  }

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
