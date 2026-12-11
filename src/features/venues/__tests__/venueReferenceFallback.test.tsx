import { describe, it, expect } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import VenueExplorer from '@/screens/VenueExplorer';
import { VenueStadiumSelector } from '../components/VenueStadiumSelector';
import DigitalTwinViewer from '@/features/digital-twin/components/DigitalTwinViewer';
import {
  NMS_ESTIMATED_REFERENCE_MANIFEST,
  createNmsEstimatedReferenceStadiumDescriptor,
} from '@/features/digital-twin/models/nmsEstimatedReference';
import { validateDigitalTwinAsset } from '@/features/digital-twin/utils/digitalTwinModelValidation';
import { formatNavigationError } from '@/features/navigation/navigationUtils';
import { venueKeys } from '../venueKeys';

describe('Venue Explorer Independent NMS-AHM Reference Fallback', () => {
  it('classifies browser fetch TypeError honestly without hiding Failed to fetch', () => {
    const formatted = formatNavigationError(new TypeError('Failed to fetch'));
    expect(formatted.code).toBe('BACKEND_UNREACHABLE');
    expect(formatted.title).toBe('Backend API Unreachable');
    expect(formatted.message).toContain('Failed to fetch');
    expect(formatted.message).toContain('http://localhost:8080/api/v1');
  });

  it('keeps reference stadium descriptor free of fabricated verified coordinates or catalog claims', () => {
    const refStadium = createNmsEstimatedReferenceStadiumDescriptor();
    expect(refStadium.code).toBe('NMS-AHM');
    expect(refStadium.name).toBe('Narendra Modi Stadium');
    expect(refStadium.latitude).toBeNull();
    expect(refStadium.longitude).toBeNull();
    expect(refStadium.model3dManifestUrl).toBeNull();
    expect(refStadium.totalCapacity).toBe(0);

    const validation = validateDigitalTwinAsset({
      readiness3D: null,
      explicitAsset: {
        assetUrl: NMS_ESTIMATED_REFERENCE_MANIFEST.assetUrl,
        format: NMS_ESTIMATED_REFERENCE_MANIFEST.format,
        provenanceStatus: NMS_ESTIMATED_REFERENCE_MANIFEST.provenanceStatus,
        checksumSha256: NMS_ESTIMATED_REFERENCE_MANIFEST.checksumSha256,
      },
      allowOperatorPreview: false,
    });
    expect(validation.canRenderPublicVerified).toBe(false);
    expect(validation.provenanceStatus).not.toBe('VERIFIED');
    expect(validation.provenanceStatus).not.toBe('PUBLISHED');
  });

  it('shows backend catalog error honestly while keeping independent NMS-AHM Reference 3D Model accessible', async () => {
    const fetchErr = new TypeError('Failed to fetch');
    const selectorHtml = renderToStaticMarkup(
      <VenueStadiumSelector
        stadiums={[]}
        selectedStadiumId={null}
        onSelectStadium={() => undefined}
        isLoading={false}
        error={fetchErr}
      />,
    );
    expect(selectorHtml).toContain('Backend API Unreachable');
    expect(selectorHtml).toContain('Failed to fetch');
    expect(selectorHtml).toContain('BACKEND_UNREACHABLE');

    const qc = new QueryClient({
      defaultOptions: {
        queries: { retry: false, staleTime: Infinity },
      },
    });
    await qc.fetchQuery({
      queryKey: venueKeys.stadiums(),
      queryFn: () => Promise.reject(fetchErr),
    }).catch(() => undefined);
    qc.setQueryDefaults(venueKeys.stadiums(), { enabled: false, retry: false });

    const html = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <VenueExplorer />
      </QueryClientProvider>,
    );

    expect(html).toContain('Backend API Unreachable');
    expect(html).toContain('Failed to fetch');
    expect(html).toContain('Narendra Modi Stadium');
    expect(html).toContain('NMS-AHM');
    expect(html).toContain('APPROXIMATE VISUAL REFERENCE MODEL — ESTIMATED');
    expect(html).toContain('Launch Reference 3D Model (ESTIMATED)');
    expect(html).toContain('Select a Stadium to Begin');
  });

  it('supports direct reference preview launch in DigitalTwinViewer with persistent disclaimer, layers, sectors, and exit', () => {
    const refStadium = createNmsEstimatedReferenceStadiumDescriptor();

    const html = renderToStaticMarkup(
      createElement(DigitalTwinViewer, {
        stadium: refStadium,
        levels: [],
        selectedLevelId: null,
        readiness3D: null,
        coordinateReferenceState: null,
        initialReferencePreviewActive: true,
        onExitReferencePreview: () => undefined,
        webglSupportedOverride: true,
      }),
    );

    expect(html).toContain('APPROXIMATE VISUAL REFERENCE MODEL (ESTIMATED)');
    expect(html).toContain('Exit Reference Preview');
    expect(html).toContain('Lower Tier');
    expect(html).toContain('Upper Tier');
    expect(html).toContain('Ground &amp; Pitch');
    expect(html).toContain('Roof Canopy');
    expect(html).toContain('Facade &amp; Podium');
    expect(html).toContain('Approximate Bowl Sector Highlighting (ESTIMATED)');
    expect(html).toContain('N (L)');
  });
});
