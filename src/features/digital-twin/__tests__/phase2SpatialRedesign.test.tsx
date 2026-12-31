import { describe, it, expect, beforeEach, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import GlobalMap from '@/screens/GlobalMap';
import NavigationRoute from '@/screens/NavigationRoute';
import VenueExplorer from '@/screens/VenueExplorer';
import { useAppStore } from '@/shared/store/useAppStore';
import { venueKeys } from '@/features/venues/venueKeys';
import type { StadiumDto } from '@/shared/types/venue';
import { findEstimatedSectorByMeshName } from '../models/nmsEstimatedReference';
import { DigitalTwinSeatInfoPanel } from '../components/DigitalTwinSeatInfoPanel';
import { DigitalTwinToolbar } from '../components/DigitalTwinToolbar';

const NMS_STADIUM: StadiumDto = {
  id: '018f0000-0000-7000-8000-000000000001',
  code: 'NMS-AHM',
  slug: 'narendra-modi-stadium-ahmedabad',
  name: 'Narendra Modi Stadium',
  description: 'Cricket stadium in Motera, Ahmedabad.',
  city: 'Ahmedabad',
  state: 'Gujarat',
  country: 'India',
  address: 'Stadium Rd, Motera, Ahmedabad',
  timezone: 'Asia/Kolkata',
  status: 'ACTIVE',
  totalCapacity: 132000,
  latitude: 23.0917,
  longitude: 72.5975,
  model3dManifestUrl: null,
  model3dDracoVersion: null,
  createdAt: '2026-12-01T00:00:00Z',
};

describe('StadiumX Phase 2 — 3D Digital Twin & Spatial Experience Redesign', () => {
  beforeEach(() => {
    useAppStore.getState().setUser(null);
    useAppStore.getState().clearBackendUser();
    useAppStore.getState().clearVenueExplorerContext();
    useAppStore.getState().clearNavigationContext();
  });

  it('renders VenueExplorer with direct 3D Digital Twin entry and standalone ESTIMATED fallback card', () => {
    const qc = new QueryClient();
    qc.setQueryData(venueKeys.stadiums(), [NMS_STADIUM]);
    qc.setQueryData(venueKeys.published3DModel(NMS_STADIUM.id, null), null);

    const html = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <VenueExplorer />
      </QueryClientProvider>,
    );

    expect(html).toContain('Explore 3D');
    expect(html).toContain('All Venues (43)');
    expect(html).toContain('Model Info');
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('Estimated 3D model / seat preview — NOT official bookable inventory');
    expect(html).toContain('Stadium View &amp; Structure');
  });

  it('renders DigitalTwinToolbar camera presets and inspection toggles cleanly', () => {
    const html = renderToStaticMarkup(
      <DigitalTwinToolbar
        onZoomIn={vi.fn()}
        onZoomOut={vi.fn()}
        onFitToView={vi.fn()}
        onResetCamera={vi.fn()}
        showReferenceAxes={true}
        onToggleReferenceAxes={vi.fn()}
        activePreset="interior"
        onSelectPreset={vi.fn()}
        showModel={true}
        onToggleModelVisibility={vi.fn()}
        wireframe={false}
        onToggleWireframe={vi.fn()}
        lightingMode="evening"
        onToggleLightingMode={vi.fn()}
        isFullscreen={false}
        onToggleFullscreen={vi.fn()}
      />,
    );

    expect(html).toContain('role="toolbar"');
    expect(html).toContain('Fit Model');
    expect(html).toContain('Evening');
    expect(html).toContain('Bowl');
    expect(html).toContain('aria-pressed="true"');
  });

  it('transitions DigitalTwinSeatInfoPanel cleanly from sector focus to seat preview while blocking official checkout', () => {
    const sector = findEstimatedSectorByMeshName('BLOCK_UPPER_E')!;

    const sectorOnlyHtml = renderToStaticMarkup(
      <DigitalTwinSeatInfoPanel
        stadiumName="Narendra Modi Stadium"
        stadiumCode="NMS-AHM"
        selectedSectorInfo={sector}
        selectedSeat={null}
        cameraFocusMode="sector"
        canInspectRepresentativeSeat={true}
        onInspectRepresentativeSeat={vi.fn()}
        onEnterSeatPerspective={vi.fn()}
        onReturnToSeatMap={vi.fn()}
        onReturnToOverview={vi.fn()}
        onClearSelection={vi.fn()}
      />,
    );

    expect(sectorOnlyHtml).toContain('Inspect Representative Seat View');
    expect(sectorOnlyHtml).toContain('Sector Camera Focus');
    expect(sectorOnlyHtml).toContain('Official Checkout Unavailable');
    expect(sectorOnlyHtml).toContain('ESTIMATED / REFERENCE ONLY');
  });

  it('renders GlobalMap with verified stadium spotlight, 3D Digital Twin CTA, and offline NMS ESTIMATED fallback', () => {
    const qc = new QueryClient();
    qc.setQueryData(venueKeys.stadiums(), []);

    const offlineHtml = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <GlobalMap />
      </QueryClientProvider>,
    );

    expect(offlineHtml).toContain('Global Venue Map &amp; Stadium Directory');
    expect(offlineHtml).toContain('Launch Reference 3D Model (ESTIMATED)');

    qc.setQueryData(venueKeys.stadiums(), [NMS_STADIUM]);
    qc.setQueryData(venueKeys.published3DModel(NMS_STADIUM.id, null), null);
    const syncedHtml = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <GlobalMap />
      </QueryClientProvider>,
    );
    expect(syncedHtml).toContain('3D Digital Twin');
    expect(syncedHtml).toContain('132,000');
  });

  it('renders NavigationRoute with redesigned Phase 2 header and travel mode guards intact', () => {
    const qc = new QueryClient();
    const html = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <NavigationRoute />
      </QueryClientProvider>,
    );

    expect(html).toContain('Navigate');
    expect(html).toContain('INDOOR WAYFINDING');
    expect(html).toContain('Standard Walk');
    expect(html).toContain('Step-Free / Wheelchair');
    expect(html).toContain('Requires STAFF, INCIDENT_RESPONDER, or COMMAND_ADMIN backend role');
  });
});
