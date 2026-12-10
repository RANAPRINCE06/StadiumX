import { describe, it, expect, beforeEach } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import GlobalMap from '@/screens/GlobalMap';
import VenueExplorer from '@/screens/VenueExplorer';
import { useAppStore } from '@/shared/store/useAppStore';
import type {
  StadiumDto,
  StadiumFacilityDto,
  StadiumLevelDto,
  VenueCoordinateReferenceState,
  VenueFilteredCollection,
  VenueGateDto,
  SeatingSectionDto,
} from '@/shared/types/venue';
import { VenueOverviewCard } from '../components/VenueOverviewCard';
import { VenueStadiumSelector } from '../components/VenueStadiumSelector';
import { VenueStructurePanel } from '../components/VenueStructurePanel';
import { buildVenue3DReadiness } from '../venueApi';
import {
  buildUnifiedDiscoveryCatalog,
  filterDiscoveryCatalog,
  projectWgs84ToEquirectangular,
} from '../venueExplorerUtils';
import { venueKeys } from '../venueKeys';

const NMS_STADIUM: StadiumDto = {
  id: '018f0000-0000-7000-8000-000000000001',
  code: 'NMS-AHM',
  slug: 'narendra-modi-stadium-ahmedabad',
  name: 'Narendra Modi Stadium',
  description: 'Motera cricket stadium in Ahmedabad.',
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

const SECOND_STADIUM: StadiumDto = {
  ...NMS_STADIUM,
  id: '018f0000-0000-7000-8000-000000000002',
  code: 'EDEN-KOL',
  slug: 'eden-gardens-kolkata',
  name: 'Eden Gardens',
  city: 'Kolkata',
  state: 'West Bengal',
  totalCapacity: 68000,
  latitude: 22.5646,
  longitude: 88.3433,
};

const LEVELS: StadiumLevelDto[] = [
  {
    id: 'lvl-0',
    stadiumId: NMS_STADIUM.id,
    levelIndex: 0,
    name: 'Field Level',
    elevationMeters: 0,
    levelType: 'FIELD_LEVEL',
    localOriginMetadata: null,
    status: 'ACTIVE',
  },
];

const CRS_UNVERIFIED: VenueCoordinateReferenceState = {
  scope: 'verified',
  coordinateReference: null,
  availability: 'unavailable',
  isVerified: false,
  rawProvenanceStatus: null,
};

function makeEmptyCollection<T>(): VenueFilteredCollection<T> {
  return {
    scope: 'verified',
    items: [],
    allItemsCount: 0,
    verifiedCount: 0,
    unverifiedCount: 0,
    containsUnverified: false,
    availability: 'empty',
    provenanceCounts: {
      total: 0,
      verified: 0,
      published: 0,
      estimated: 0,
      unverified: 0,
      placeholder: 0,
      draft: 0,
      other: 0,
    },
  };
}

beforeEach(() => {
  useAppStore.getState().setUser(null);
  useAppStore.getState().clearBackendUser();
  useAppStore.getState().clearVenueExplorerContext();
  useAppStore.getState().clearNavigationContext();
});

describe('Milestone 2.7 Step 2 — Stadium Discovery, Global Venue Map & Venue Explorer', () => {
  it('builds a unified discovery catalog prioritizing backend stadiums and filtering by search & scope', () => {
    const catalog = buildUnifiedDiscoveryCatalog([NMS_STADIUM, SECOND_STADIUM]);

    const nmsEntries = catalog.filter((c) => c.code === 'NMS-AHM');
    expect(nmsEntries).toHaveLength(1);
    expect(nmsEntries[0].isBackendRegistered).toBe(true);

    const wembleyRef = catalog.find((c) => c.id === 'wembley');
    expect(wembleyRef?.isBackendRegistered).toBe(false);
    expect(wembleyRef?.statusLabel).toBe('REFERENCE_ONLY');

    const backendOnly = filterDiscoveryCatalog(catalog, {
      search: '',
      scope: 'backend',
    });
    expect(backendOnly.map((v) => v.code)).toEqual(['NMS-AHM', 'EDEN-KOL']);

    const searchEden = filterDiscoveryCatalog(catalog, {
      search: 'kolkata',
      scope: 'all',
    });
    expect(searchEden).toHaveLength(1);
    expect(searchEden[0].code).toBe('EDEN-KOL');
  });

  it('projects valid WGS84 coordinates onto equirectangular percentages and rejects invalid inputs', () => {
    const origin = projectWgs84ToEquirectangular(0, 0);
    expect(origin).toEqual({ xPercent: 50, yPercent: 50 });

    const invalidLat = projectWgs84ToEquirectangular(72.5, 95);
    expect(invalidLat).toBeNull();
    expect(projectWgs84ToEquirectangular(Number.NaN, 23)).toBeNull();
  });

  it('renders GlobalMap discovery directory with backend NMS-AHM data, coordinate plot, and zero fake live telemetry', () => {
    const qc = new QueryClient();
    qc.setQueryData(venueKeys.stadiums(), [NMS_STADIUM]);
    qc.setQueryData(venueKeys.published3DModel(NMS_STADIUM.id, null), null);

    const html = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <GlobalMap />
      </QueryClientProvider>,
    );

    expect(html).toContain('Global Venue Map &amp; Stadium Directory');
    expect(html).toContain('Global WGS84 Coordinate Reference Plot');
    expect(html).toContain('Narendra Modi Stadium');
    expect(html).toContain('NMS-AHM');
    expect(html).toContain('132,000');
    expect(html).toContain('3D Digital Twin Not Yet Published');
    expect(html).toContain('Wembley Stadium');
    expect(html).not.toContain('VIP Section Alpha restricted access enabled');
    expect(html).not.toContain('lh3.googleusercontent.com');
  });

  it('renders VenueOverviewCard verified structure counts and 3D Digital Twin action button', () => {
    const gates: VenueFilteredCollection<VenueGateDto> = {
      ...makeEmptyCollection(),
      items: [
        {
          id: 'g-1',
          stadiumId: NMS_STADIUM.id,
          levelId: 'lvl-0',
          gateCode: 'G-1',
          name: 'North Gate',
          gateType: 'PEDESTRIAN_OUTER',
          geographicLongitude: 72.59,
          geographicLatitude: 23.09,
          localX: 10,
          localY: 20,
          turnstileCount: 12,
          isAccessible: true,
          status: 'OPERATIONAL',
          provenanceStatus: 'VERIFIED',
          createdAt: '2026-12-01T00:00:00Z',
        },
      ],
      verifiedCount: 1,
      allItemsCount: 1,
      availability: 'verified_available',
    };

    const readiness = buildVenue3DReadiness({
      stadium: NMS_STADIUM,
      levels: LEVELS,
      coordinateReference: null,
    });

    const html = renderToStaticMarkup(
      <VenueOverviewCard
        stadium={NMS_STADIUM}
        levels={LEVELS}
        gatesSummary={gates}
        sectionsSummary={makeEmptyCollection<SeatingSectionDto>()}
        facilitiesSummary={makeEmptyCollection<StadiumFacilityDto>()}
        coordinateReferenceState={CRS_UNVERIFIED}
        readiness3D={readiness}
        published3DModel={null}
        isLoading={false}
        onOpen3DViewer={() => {}}
        onOpenStructureTab={() => {}}
      />,
    );

    expect(html).toContain('Verified Gates');
    expect(html).toContain('1 Published');
    expect(html).toContain('Check 3D Readiness');
    expect(html).toContain((132000).toLocaleString());
  });

  it('preserves initialViewMode in venueExplorerContext and renders VenueStadiumSelector & VenueExplorer cleanly', () => {
    useAppStore.getState().setVenueExplorerContext({
      stadiumId: NMS_STADIUM.id,
      stadiumCode: NMS_STADIUM.code,
      initialViewMode: '3d',
      sourceScreen: 'map',
    });
    expect(useAppStore.getState().venueExplorerContext?.initialViewMode).toBe('3d');

    const selectorHtml = renderToStaticMarkup(
      <VenueStadiumSelector
        stadiums={[NMS_STADIUM, SECOND_STADIUM]}
        selectedStadiumId={NMS_STADIUM.id}
        onSelectStadium={() => {}}
        isLoading={false}
        error={null}
      />,
    );
    expect(selectorHtml).toContain('venue-stadium-search');
    expect(selectorHtml).toContain('Eden Gardens');

    const qc = new QueryClient();
    qc.setQueryData(venueKeys.stadiums(), [NMS_STADIUM]);
    qc.setQueryData(venueKeys.levels(NMS_STADIUM.id), LEVELS);
    qc.setQueryData(venueKeys.published3DModel(NMS_STADIUM.id, null), null);

    const structure3D = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <VenueStructurePanel
          stadium={NMS_STADIUM}
          levels={LEVELS}
          selectedLevelId="lvl-0"
          onSelectLevel={() => {}}
          gatesSummary={makeEmptyCollection()}
          sectionsSummary={makeEmptyCollection()}
          facilitiesSummary={makeEmptyCollection()}
          coordinateReferenceState={CRS_UNVERIFIED}
          selectedFacilityType=""
          onSelectFacilityType={() => {}}
          published3DModel={null}
          viewMode="3d"
          webglSupportedOverride
          isLoading={false}
          error={null}
        />
      </QueryClientProvider>,
    );
    expect(structure3D).toContain('aria-pressed="true"');

    const explorerHtml = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <VenueExplorer />
      </QueryClientProvider>,
    );
    expect(explorerHtml).toContain('Interactive Venue Explorer');
    expect(explorerHtml).toContain('Narendra Modi Stadium');
  });
});
