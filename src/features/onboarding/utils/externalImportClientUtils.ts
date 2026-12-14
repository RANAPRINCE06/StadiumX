import type {
  CsvTargetEntityType,
  ExternalImportCrs,
  ExternalImportFormat,
} from '../types/onboarding';

export const MAX_EXTERNAL_IMPORT_BYTES = 5 * 1024 * 1024;

export interface ExternalCrsOption {
  value: ExternalImportCrs;
  label: string;
  description: string;
}

export const SUPPORTED_IMPORT_CRS_OPTIONS: ReadonlyArray<ExternalCrsOption> = [
  {
    value: 'EPSG:4326',
    label: 'EPSG:4326 (WGS84 Geographic)',
    description: 'Longitude / Latitude decimal degrees. Preserved verbatim and optionally projected to SRID 0 when verified CRS exists.',
  },
  {
    value: 'EPSG:32643',
    label: 'EPSG:32643 (UTM Zone 43N)',
    description: 'Easting / Northing in meters (Gujarat / Western India UTM). Normalized to WGS84 via CoordinateTransformationService.',
  },
  {
    value: 'LOCAL_METERS',
    label: 'LOCAL_METERS (Stadium SRID 0)',
    description: 'Stadium pitch-centered local coordinates (+X East, +Y North, +Z Up in meters).',
  },
  {
    value: 'LOCAL_THREE_Y_UP',
    label: 'LOCAL_THREE_Y_UP (3D Viewer Axes)',
    description: 'Three.js Y-up local meters (+X East, +Y Up, +Z South). Normalized via threeJsToLocal.',
  },
];

export const CSV_CANONICAL_FIELDS: Readonly<
  Record<CsvTargetEntityType, ReadonlyArray<{ key: string; required: boolean; label: string }>>
> = {
  LEVELS: [
    { key: 'levelIndex', required: true, label: 'Level Index' },
    { key: 'name', required: true, label: 'Level Name' },
    { key: 'elevationMeters', required: false, label: 'Elevation (m)' },
    { key: 'levelType', required: false, label: 'Level Type' },
  ],
  GATES: [
    { key: 'gateCode', required: true, label: 'Gate Code' },
    { key: 'name', required: true, label: 'Gate Name' },
    { key: 'levelIndex', required: false, label: 'Level Index' },
    { key: 'longitude', required: false, label: 'X / Longitude' },
    { key: 'latitude', required: false, label: 'Y / Latitude' },
    { key: 'turnstileCount', required: false, label: 'Turnstile Count' },
    { key: 'accessible', required: false, label: 'Accessible (bool)' },
  ],
  FACILITIES: [
    { key: 'facilityType', required: true, label: 'Facility Type' },
    { key: 'name', required: true, label: 'Facility Name' },
    { key: 'levelIndex', required: true, label: 'Level Index' },
    { key: 'longitude', required: false, label: 'X / Longitude' },
    { key: 'latitude', required: false, label: 'Y / Latitude' },
  ],
  SECTIONS: [
    { key: 'sectionCode', required: true, label: 'Section Code' },
    { key: 'name', required: true, label: 'Section Name' },
    { key: 'levelIndex', required: true, label: 'Level Index' },
    { key: 'capacity', required: false, label: 'Capacity' },
    { key: 'geographicPolygon', required: false, label: 'Geo Polygon (WKT/JSON)' },
    { key: 'localPolygon', required: false, label: 'Local Polygon (WKT/JSON)' },
  ],
  OFFICIAL_SEATS: [
    { key: 'sectionCode', required: true, label: 'Section Code' },
    { key: 'rowCode', required: true, label: 'Row Code' },
    { key: 'seatNumber', required: true, label: 'Seat Number' },
    { key: 'officialSeatCode', required: true, label: 'Official Seat Code' },
    { key: 'providerCode', required: false, label: 'Provider Code' },
  ],
};

export function validateSelectedImportFile(file: { name: string; size: number }): {
  valid: boolean;
  detectedFormat: ExternalImportFormat | null;
  error: string | null;
} {
  const name = file.name.trim();
  if (!name || name.includes('..') || name.includes('/') || name.includes('\\')) {
    return {
      valid: false,
      detectedFormat: null,
      error: 'Invalid filename: path traversal or directory characters are prohibited.',
    };
  }
  if (file.size <= 0) {
    return {
      valid: false,
      detectedFormat: null,
      error: 'Selected file is empty.',
    };
  }
  if (file.size > MAX_EXTERNAL_IMPORT_BYTES) {
    return {
      valid: false,
      detectedFormat: null,
      error: 'File exceeds the 5 MB onboarding import upload limit.',
    };
  }
  const lower = name.toLowerCase();
  if (lower.endsWith('.geojson') || lower.endsWith('.json')) {
    return { valid: true, detectedFormat: 'GEOJSON', error: null };
  }
  if (lower.endsWith('.csv')) {
    return { valid: true, detectedFormat: 'CSV', error: null };
  }
  return {
    valid: false,
    detectedFormat: null,
    error: 'Unsupported file extension. Select a .geojson, .json, or .csv file.',
  };
}

export function extractCsvHeaderLine(
  csvText: string,
  delimiter: ',' | ';' | '\t' | '|',
): string[] {
  const clean = csvText.replace(/^\uFEFF/, '');
  const firstLineEnd = clean.search(/\r?\n/);
  const headerLine = firstLineEnd >= 0 ? clean.slice(0, firstLineEnd) : clean;
  if (!headerLine.trim()) {
    return [];
  }
  const cols: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < headerLine.length; i++) {
    const ch = headerLine[i];
    if (inQuotes) {
      if (ch === '"' && headerLine[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cur += ch;
      }
    } else if (ch === '"' && cur.length === 0) {
      inQuotes = true;
    } else if (ch === delimiter) {
      cols.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  cols.push(cur.trim());
  return cols.filter((c) => c.length > 0);
}
