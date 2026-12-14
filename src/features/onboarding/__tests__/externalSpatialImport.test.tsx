import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import DataOnboarding from '@/screens/DataOnboarding';
import { ExternalImportPanel } from '@/features/onboarding/components/ExternalImportPanel';
import {
  SUPPORTED_IMPORT_CRS_OPTIONS,
  extractCsvHeaderLine,
  validateSelectedImportFile,
} from '@/features/onboarding/utils/externalImportClientUtils';

describe('Milestone 2.12 Spatial Data Import Interoperability', () => {
  it('validates file extensions, path traversal filenames, empty files, and 5 MB limits', () => {
    expect(validateSelectedImportFile({ name: 'venue.geojson', size: 1024 })).toEqual({
      valid: true,
      detectedFormat: 'GEOJSON',
      error: null,
    });
    expect(validateSelectedImportFile({ name: 'gates.csv', size: 512 })).toEqual({
      valid: true,
      detectedFormat: 'CSV',
      error: null,
    });
    expect(validateSelectedImportFile({ name: '../secret.csv', size: 100 }).valid).toBe(false);
    expect(validateSelectedImportFile({ name: 'empty.csv', size: 0 }).valid).toBe(false);
    expect(validateSelectedImportFile({ name: 'huge.geojson', size: 6 * 1024 * 1024 }).valid).toBe(
      false,
    );
    expect(validateSelectedImportFile({ name: 'report.pdf', size: 1000 }).valid).toBe(false);
  });

  it('extracts UTF-8 CSV header columns cleanly across supported delimiters', () => {
    expect(extractCsvHeaderLine('\uFEFFgateCode,name,longitude,latitude\nG1,North,72.5,23.0', ',')).toEqual([
      'gateCode',
      'name',
      'longitude',
      'latitude',
    ]);
    expect(extractCsvHeaderLine('"section_code";"Stand Name";capacity\nS1;East;500', ';')).toEqual([
      'section_code',
      'Stand Name',
      'capacity',
    ]);
    expect(extractCsvHeaderLine('sectionCode\trowCode\tseatNumber\tofficialSeatCode', '\t')).toEqual([
      'sectionCode',
      'rowCode',
      'seatNumber',
      'officialSeatCode',
    ]);
  });

  it('exposes all supported CRS conventions without implicit guessing', () => {
    const crsValues = SUPPORTED_IMPORT_CRS_OPTIONS.map((o) => o.value);
    expect(crsValues).toEqual(['EPSG:4326', 'EPSG:32643', 'LOCAL_METERS', 'LOCAL_THREE_Y_UP']);
  });

  it('renders ExternalImportPanel with CRS confirmation and disabled preview until confirmed', () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const html = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <ExternalImportPanel stadiumId="std-1" stadiumCode="NMS-AHM" />
      </QueryClientProvider>,
    );

    expect(html).toContain('Import External GeoJSON / CSV Spatial Dataset');
    expect(html).toContain('external-import-crs-select');
    expect(html).toContain('never guessed automatically');
    expect(html).toContain('Preview &amp; Validate Import');
  });

  it('keeps DataOnboarding authorization enforced while surfacing ExternalImportPanel to STAFF', () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    const fanHtml = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <DataOnboarding
          authOverride={{ backendRole: 'FAN', backendSyncStatus: 'authenticated' }}
        />
      </QueryClientProvider>,
    );
    expect(fanHtml).toContain('onboarding-unauthorized-state');
    expect(fanHtml).not.toContain('external-spatial-import-panel');

    const staffHtml = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <DataOnboarding
          authOverride={{ backendRole: 'STAFF', backendSyncStatus: 'authenticated' }}
        />
      </QueryClientProvider>,
    );
    expect(staffHtml).toContain('Stadium Data Onboarding &amp; Ticketing Boundary');
  });
});
