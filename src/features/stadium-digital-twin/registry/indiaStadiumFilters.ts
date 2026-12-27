import type {
  IndiaStadiumRegistryEntry,
  ModelReadinessStatus,
  StadiumClassification,
} from './stadiumRegistryTypes';

export interface IndiaStadiumFilterState {
  query: string;
  stateOrUT: string;
  classification: StadiumClassification | 'ALL';
  modelStatus: ModelReadinessStatus | 'ALL';
}

export const DEFAULT_INDIA_STADIUM_FILTER: IndiaStadiumFilterState = {
  query: '',
  stateOrUT: 'ALL',
  classification: 'ALL',
  modelStatus: 'ALL',
};

export function filterIndiaStadiums(
  entries: readonly IndiaStadiumRegistryEntry[],
  filter: IndiaStadiumFilterState,
): IndiaStadiumRegistryEntry[] {
  const q = filter.query.trim().toLowerCase();

  return entries.filter((entry) => {
    if (filter.stateOrUT !== 'ALL' && entry.stateOrUT !== filter.stateOrUT) {
      return false;
    }
    if (filter.classification !== 'ALL' && entry.classification !== filter.classification) {
      return false;
    }
    if (filter.modelStatus !== 'ALL' && entry.modelStatus !== filter.modelStatus) {
      return false;
    }
    if (q.length > 0) {
      const hay = [
        entry.officialName,
        entry.city,
        entry.stateOrUT,
        entry.code,
        entry.operatorOrAssociation,
        ...entry.alternateNames,
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

/**
 * Projects geographic WGS84 coordinates (lat, lng) within India's bounding box
 * onto an SVG map viewport (default 420×480). Pure deterministic equirectangular
 * projection scaled around India's latitude center (~22°N).
 */
export function projectIndiaLatLng(
  lat: number,
  lng: number,
  width = 420,
  height = 480,
): { x: number; y: number } {
  const minLng = 67.5;
  const maxLng = 96.5;
  const minLat = 6.5;
  const maxLat = 36.5;

  const padX = 28;
  const padY = 28;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;

  const x = padX + ((lng - minLng) / (maxLng - minLng)) * innerW;
  const y = padY + ((maxLat - lat) / (maxLat - minLat)) * innerH;

  return { x, y };
}
