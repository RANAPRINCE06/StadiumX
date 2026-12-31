import { describe, it, expect, beforeEach } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import GlobalMap from '@/screens/GlobalMap';
import VenueExplorer from '@/screens/VenueExplorer';
import { useAppStore } from '@/shared/store/useAppStore';
import type { NavigationNodeDto } from '@/shared/types/navigation';
import type {
  SeatingSectionDto,
  SpatialCoordinateReferenceDto,
  StadiumDto,
  StadiumFacilityDto,
  StadiumLevelDto,
  VenueCoordinateReferenceState,
  VenueFilteredCollection,
  VenueGateDto,
} from '@/shared/types/venue';
import { VenueOverviewCard } from '../components/VenueOverviewCard';
import { VenueProvenanceBadge } from '../components/VenueProvenanceBadge';
import { VenueSpatialCanvas } from '../components/VenueSpatialCanvas';
import { VenueStadiumSelector } from '../components/VenueStadiumSelector';
import { VenueStructurePanel } from '../components/VenueStructurePanel';
import {
  classifyTransformOutputProvenance,
  filterVenueItemsByLevel,
  getProvenanceBadgeMeta,
  resolveExplorerNavigationEligibility,
  resolveVenueExplorerContextStadium,
  resolveVerifiedSpatialPlotData,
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
  model3dManifestUrl: 'https://assets.stadiumx.io/models/nms-ahm/manifest.json',
  model3dDracoVersion: '1.5.6',
  createdAt: '2026-12-01T00:00:00Z',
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
  {
    id: 'lvl-1',
    stadiumId: NMS_STADIUM.id,
    levelIndex: 1,
    name: 'Lower Concourse',
    elevationMeters: 4.5,
    levelType: 'CONCOURSE',
    localOriginMetadata: null,
    status: 'ACTIVE',
  },
];

const VERIFIED_CRS: SpatialCoordinateReferenceDto = {
  id: 'crs-1',
  stadiumId: NMS_STADIUM.id,
  geographicSrid: 4326,
  projectedSrid: 32643,
  localOriginLongitude: 72.5975,
  localOriginLatitude: 23.0917,
  localOriginElevation: 53.0,
  trueNorthBearingDegrees: 0.0,
  unitOfMeasure: 'METERS',
  transformationParameters: '{"datum":"WGS84"}',
  coordinateVersion: '1.0.0',
  provenanceStatus: 'VERIFIED',
  createdAt: '2026-12-01T00:00:00Z',
};

const VERIFIED_CRS_STATE: VenueCoordinateReferenceState = {
  scope: 'verified',
  coordinateReference: VERIFIED_CRS,
  availability: 'verified_available',
  isVerified: true,
  rawProvenanceStatus: 'VERIFIED',
};

const UNAVAILABLE_CRS_STATE: VenueCoordinateReferenceState = {
  scope: 'verified',
  coordinateReference: null,
  availability: 'unavailable',
  isVerified: false,
  rawProvenanceStatus: null,
};

const EMPTY_GATES: VenueFilteredCollection<VenueGateDto> = {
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

const EMPTY_SECTIONS: VenueFilteredCollection<SeatingSectionDto> = {
  ...EMPTY_GATES,
  items: [],
};

const EMPTY_FACILITIES: VenueFilteredCollection<StadiumFacilityDto> = {
  ...EMPTY_GATES,
  items: [],
};

const VERIFIED_GATE: VenueGateDto = {
  id: 'gate-v-1',
  stadiumId: NMS_STADIUM.id,
  levelId: 'lvl-1',
  gateCode: 'GATE-1',
  name: 'Verified North Gate',
  gateType: 'PEDESTRIAN_OUTER',
  geographicLongitude: 72.5975,
  geographicLatitude: 23.093,
  localX: 15,
  localY: 140,
  turnstileCount: 14,
  isAccessible: true,
  status: 'OPERATIONAL',
  provenanceStatus: 'VERIFIED',
  createdAt: '2026-12-01T00:00:00Z',
};

const ESTIMATED_GATE: VenueGateDto = {
  ...VERIFIED_GATE,
  id: 'gate-e-3',
  gateCode: 'GATE-EST-3',
  name: 'Estimated Gate',
  provenanceStatus: 'ESTIMATED',
};

const VERIFIED_FACILITY: StadiumFacilityDto = {
  id: 'fac-v-1',
  stadiumId: NMS_STADIUM.id,
  levelId: 'lvl-1',
  facilityType: 'FIRST_AID',
  name: 'Verified Medical Post',
  geographicLongitude: 72.598,
  geographicLatitude: 23.092,
  localX: 45,
  localY: 32,
  accessibilityAttributes: null,
  operatingStatus: 'OPERATIONAL',
  provenanceStatus: 'PUBLISHED',
  createdAt: '2026-12-01T00:00:00Z',
};

const VERIFIED_NODE: NavigationNodeDto = {
  id: 'node-v-1',
  stadiumId: NMS_STADIUM.id,
  levelId: 'lvl-1',
  nodeCode: 'NODE-V1',
  nodeType: 'GATE',
  localX: 15,
  localY: 140,
  elevationMeters: 4.5,
  accessibilityAttributes: null,
  status: 'ACTIVE',
  provenanceStatus: 'VERIFIED',
  createdAt: '2026-12-01T00:00:00Z',
};

describe('Milestone 2.5 Step 2 — Interactive Venue Explorer UI', () => {
  beforeEach(() => {
    useAppStore.getState().setUser(null);
    useAppStore.getState().clearBackendUser();
    useAppStore.getState().setActiveRole('user');
    useAppStore.getState().setCurrentScreen('home');
  });

  it('distinguishes VERIFIED, PUBLISHED, ESTIMATED, PLACEHOLDER, UNVERIFIED, and DRAFT provenance labels accurately', () => {
    for (const status of [
      'VERIFIED',
      'PUBLISHED',
      'ESTIMATED',
      'PLACEHOLDER',
      'UNVERIFIED',
      'DRAFT',
    ] as const) {
      const meta = getProvenanceBadgeMeta(status);
      const html = renderToStaticMarkup(<VenueProvenanceBadge status={status} />);
      expect(meta.status).toBe(status);
      expect(html).toContain(`data-provenance="${status}"`);
      expect(html).toContain(meta.label);
    }

    expect(getProvenanceBadgeMeta('ESTIMATED').isPublicVerified).toBe(false);
    expect(getProvenanceBadgeMeta('PLACEHOLDER').isPublicVerified).toBe(false);
    expect(getProvenanceBadgeMeta('UNVERIFIED').isPublicVerified).toBe(false);
    expect(getProvenanceBadgeMeta('DRAFT').isPublicVerified).toBe(false);
    expect(getProvenanceBadgeMeta('VERIFIED').isPublicVerified).toBe(true);
    expect(getProvenanceBadgeMeta('PUBLISHED').isPublicVerified).toBe(true);
  });

  it('renders VenueStadiumSelector across loading, error, empty, and populated states with keyboard-accessible controls', () => {
    const loadingHtml = renderToStaticMarkup(
      <VenueStadiumSelector
        stadiums={[]}
        selectedStadiumId={null}
        onSelectStadium={() => undefined}
        isLoading={true}
        error={null}
      />,
    );
    expect(loadingHtml).toContain('aria-busy="true"');

    const errorHtml = renderToStaticMarkup(
      <VenueStadiumSelector
        stadiums={[]}
        selectedStadiumId={null}
        onSelectStadium={() => undefined}
        isLoading={false}
        error={new Error('Spring Boot API offline')}
      />,
    );
    expect(errorHtml).toContain('role="alert"');
    expect(errorHtml).toContain('Spring Boot API offline');

    const emptyHtml = renderToStaticMarkup(
      <VenueStadiumSelector
        stadiums={[]}
        selectedStadiumId={null}
        onSelectStadium={() => undefined}
        isLoading={false}
        error={null}
      />,
    );
    expect(emptyHtml).toContain('No Stadiums Registered');

    const populatedHtml = renderToStaticMarkup(
      <VenueStadiumSelector
        stadiums={[NMS_STADIUM]}
        selectedStadiumId={NMS_STADIUM.id}
        onSelectStadium={() => undefined}
        isLoading={false}
        error={null}
      />,
    );
    expect(populatedHtml).toContain('aria-label="Select stadium venue for Venue Explorer"');
    expect(populatedHtml).toContain('Narendra Modi Stadium');
    expect(populatedHtml).toContain('NMS-AHM');
    expect(populatedHtml).toContain((132000).toLocaleString());
  });

  it('renders VenueOverviewCard cleanly for NMS-AHM and handles unavailable CRS/capacity honestly without fabricating fields', () => {
    const verifiedOverviewHtml = renderToStaticMarkup(
      <VenueOverviewCard
        stadium={NMS_STADIUM}
        levels={LEVELS}
        gatesSummary={EMPTY_GATES}
        sectionsSummary={EMPTY_SECTIONS}
        facilitiesSummary={EMPTY_FACILITIES}
        coordinateReferenceState={VERIFIED_CRS_STATE}
        readiness3D={{
          stadiumId: NMS_STADIUM.id,
          stadiumCode: NMS_STADIUM.code,
          model3dManifestUrl: NMS_STADIUM.model3dManifestUrl,
          model3dDracoVersion: NMS_STADIUM.model3dDracoVersion,
          hasDeclared3DManifest: true,
          geographicCenter: { longitude: 72.5975, latitude: 23.0917, srid: 4326 },
          coordinateReference: VERIFIED_CRS,
          coordinateReferenceVerified: true,
          levels: [],
          readinessStatus: 'ready_for_viewer',
        }}
        isLoading={false}
      />,
    );

    expect(verifiedOverviewHtml).toContain('Narendra Modi Stadium');
    expect(verifiedOverviewHtml).toContain('NMS-AHM');
    expect(verifiedOverviewHtml).toContain((132000).toLocaleString());
    expect(verifiedOverviewHtml).toContain('EPSG:32643 (METERS)');
    expect(verifiedOverviewHtml).toContain('Draco v1.5.6');
    expect(verifiedOverviewHtml).toContain('Coordinate Reference Verified — Indoor Structure Pending');

    const unavailableCrsHtml = renderToStaticMarkup(
      <VenueOverviewCard
        stadium={{
          ...NMS_STADIUM,
          totalCapacity: 0,
          latitude: null,
          longitude: null,
        }}
        levels={[]}
        gatesSummary={EMPTY_GATES}
        sectionsSummary={EMPTY_SECTIONS}
        facilitiesSummary={EMPTY_FACILITIES}
        coordinateReferenceState={UNAVAILABLE_CRS_STATE}
        readiness3D={null}
        isLoading={false}
      />,
    );
    expect(unavailableCrsHtml).toContain('Not provided');
    expect(unavailableCrsHtml).toContain('Unavailable / Unverified');
    expect(unavailableCrsHtml).toContain('Verified Indoor Venue Data Not Yet Published');
  });

  it('supports level filtering cleanly and renders VenueStructurePanel tabs and empty states', () => {
    expect(filterVenueItemsByLevel([VERIFIED_GATE], 'lvl-1')).toHaveLength(1);
    expect(filterVenueItemsByLevel([VERIFIED_GATE], 'lvl-0')).toHaveLength(0);
    expect(filterVenueItemsByLevel([VERIFIED_GATE], null)).toHaveLength(1);

    const panelHtml = renderToStaticMarkup(
      <VenueStructurePanel
        stadium={NMS_STADIUM}
        levels={LEVELS}
        selectedLevelId="lvl-1"
        onSelectLevel={() => undefined}
        gatesSummary={EMPTY_GATES}
        sectionsSummary={EMPTY_SECTIONS}
        facilitiesSummary={EMPTY_FACILITIES}
        coordinateReferenceState={VERIFIED_CRS_STATE}
        selectedFacilityType=""
        onSelectFacilityType={() => undefined}
        isLoading={false}
        error={null}
      />,
    );

    expect(panelHtml).toContain('role="tablist"');
    expect(panelHtml).toContain('aria-label="Filter venue structure by level"');
    expect(panelHtml).toContain('Lower Concourse');
    expect(panelHtml).toContain('LEVEL 1');
  });

  it('plots ONLY verified spatial markers, preserves level separation, and shows honest empty state when geometry is unpublished', () => {
    const emptyPlot = resolveVerifiedSpatialPlotData({
      gates: [ESTIMATED_GATE],
      facilities: [],
      levels: LEVELS,
      selectedLevelId: 'lvl-1',
    });
    expect(emptyPlot.hasRenderableGeometry).toBe(false);
    expect(emptyPlot.markers).toHaveLength(0);
    expect(emptyPlot.filteredOutUnverifiedCount).toBe(1);

    const qc = new QueryClient();
    const emptyCanvasHtml = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <VenueSpatialCanvas
          stadium={NMS_STADIUM}
          levels={LEVELS}
          selectedLevelId="lvl-1"
          gates={[]}
          facilities={[]}
          coordinateReferenceState={UNAVAILABLE_CRS_STATE}
        />
      </QueryClientProvider>,
    );
    expect(emptyCanvasHtml).toContain('Surveyed Venue Geometry Not Yet Published');
    expect(emptyCanvasHtml).toContain('Fallback CRS Warning Active');
    expect(emptyCanvasHtml).not.toContain('role="img"');
    expect(emptyCanvasHtml).not.toContain('<svg viewBox');

    const verifiedPlot = resolveVerifiedSpatialPlotData({
      gates: [VERIFIED_GATE, ESTIMATED_GATE],
      facilities: [VERIFIED_FACILITY],
      levels: LEVELS,
      selectedLevelId: 'lvl-1',
    });
    expect(verifiedPlot.hasRenderableGeometry).toBe(true);
    expect(verifiedPlot.markers.map((m) => m.codeOrType)).toEqual([
      'GATE-1',
      'FIRST_AID',
    ]);
    expect(verifiedPlot.filteredOutUnverifiedCount).toBe(1);

    const verifiedCanvasHtml = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <VenueSpatialCanvas
          stadium={NMS_STADIUM}
          levels={LEVELS}
          selectedLevelId="lvl-1"
          gates={[VERIFIED_GATE, ESTIMATED_GATE]}
          facilities={[VERIFIED_FACILITY]}
          coordinateReferenceState={VERIFIED_CRS_STATE}
        />
      </QueryClientProvider>,
    );
    expect(verifiedCanvasHtml).toContain('role="img"');
    expect(verifiedCanvasHtml).toContain('role="button"');
    expect(verifiedCanvasHtml).toContain('group-focus-visible:opacity-100');
    expect(verifiedCanvasHtml).toContain('GATE-1');
    expect(verifiedCanvasHtml).not.toContain('GATE-EST-3');
  });

  it('never labels fallback coordinate transforms as verified or surveyed', () => {
    const fallbackAssessment = classifyTransformOutputProvenance({
      point: { x: 12.5, y: -30.2, z: 0 },
      coordinateReferenceState: UNAVAILABLE_CRS_STATE,
    });
    expect(fallbackAssessment.isVerifiedSource).toBe(false);
    expect(fallbackAssessment.tone).toBe('warning');
    expect(fallbackAssessment.classificationLabel).toContain('UNVERIFIED FALLBACK');
    expect(fallbackAssessment.classificationLabel).not.toContain('VERIFIED CRS');

    const verifiedAssessment = classifyTransformOutputProvenance({
      point: { x: 0, y: 0, z: 0 },
      coordinateReferenceState: VERIFIED_CRS_STATE,
    });
    expect(verifiedAssessment.isVerifiedSource).toBe(true);
    expect(verifiedAssessment.tone).toBe('verified');
    expect(verifiedAssessment.classificationLabel).toBe('VERIFIED CRS TRANSFORM');
  });

  it('enforces backend-role-only navigation gating from Venue Explorer without inventing node IDs', () => {
    const publicBlocked = resolveExplorerNavigationEligibility({
      stadium: NMS_STADIUM,
      verifiedNodes: [],
      isNodesLoading: false,
      auth: { backendRole: 'FAN', backendSyncStatus: 'authenticated' },
    });
    expect(publicBlocked.canOpenPublicNavigation).toBe(false);
    expect(publicBlocked.canOpenOperatorSimulation).toBe(false);

    // Spoofed client activeRole must never grant operator simulation
    useAppStore.getState().setActiveRole('admin');
    const spoofBlocked = resolveExplorerNavigationEligibility({
      stadium: NMS_STADIUM,
      verifiedNodes: [],
      isNodesLoading: false,
      auth: { backendRole: 'FAN', backendSyncStatus: 'authenticated' },
    });
    expect(spoofBlocked.canOpenOperatorSimulation).toBe(false);

    // Authorized STAFF backendRole enables operator simulation
    const staffSim = resolveExplorerNavigationEligibility({
      stadium: NMS_STADIUM,
      verifiedNodes: [],
      isNodesLoading: false,
      auth: { backendRole: 'STAFF', backendSyncStatus: 'authenticated' },
    });
    expect(staffSim.canOpenPublicNavigation).toBe(false);
    expect(staffSim.canOpenOperatorSimulation).toBe(true);

    // Verified graph unlocks public navigation
    const publicReady = resolveExplorerNavigationEligibility({
      stadium: NMS_STADIUM,
      verifiedNodes: [VERIFIED_NODE],
      isNodesLoading: false,
      auth: { backendRole: 'FAN', backendSyncStatus: 'authenticated' },
    });
    expect(publicReady.canOpenPublicNavigation).toBe(true);
  });

  it('integrates GlobalMap context handoff and SSR rendering across GlobalMap and VenueExplorer using shared cache', () => {
    const matched = resolveVenueExplorerContextStadium(
      {
        stadiumId: NMS_STADIUM.id,
        stadiumCode: NMS_STADIUM.code,
        sourceScreen: 'map',
        requestedAt: 1,
      },
      [NMS_STADIUM],
    );
    expect(matched.stadium?.id).toBe(NMS_STADIUM.id);
    expect(matched.warning).toBeNull();

    const forged = resolveVenueExplorerContextStadium(
      { stadiumId: 'forged-id', sourceScreen: 'map', requestedAt: 1 },
      [NMS_STADIUM],
    );
    expect(forged.stadium).toBeNull();
    expect(forged.warning).toContain('not found');

    // Store context lifecycle remains isolated from navigationContext
    useAppStore.getState().setVenueExplorerContext({
      stadiumId: NMS_STADIUM.id,
      stadiumCode: NMS_STADIUM.code,
      sourceScreen: 'map',
    });
    expect(useAppStore.getState().venueExplorerContext?.stadiumId).toBe(
      NMS_STADIUM.id,
    );
    expect(useAppStore.getState().navigationContext).toBeNull();

    const qc = new QueryClient();
    qc.setQueryData(venueKeys.stadiums(), [NMS_STADIUM]);

    const mapHtml = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <GlobalMap />
      </QueryClientProvider>,
    );
    expect(mapHtml).toContain('Narendra Modi Stadium');

    const explorerHtml = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <VenueExplorer />
      </QueryClientProvider>,
    );
    expect(explorerHtml).toContain('Explore 3D');
    expect(explorerHtml).toContain('Estimated 3D model / seat preview — NOT official bookable inventory');
    expect(explorerHtml).toContain('Narendra Modi Stadium');
  });
});
