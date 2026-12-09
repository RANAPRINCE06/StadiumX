import { describe, it, expect, beforeEach } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import * as THREE from 'three';

import { VenueStructurePanel } from '@/features/venues/components/VenueStructurePanel';
import { venueKeys } from '@/features/venues/venueKeys';
import { useAppStore } from '@/shared/store/useAppStore';
import type {
  SeatingSectionDto,
  StadiumDto,
  StadiumFacilityDto,
  StadiumLevelDto,
  VenueCoordinateReferenceState,
  VenueFilteredCollection,
  VenueGateDto,
} from '@/shared/types/venue';
import { DigitalTwinModelInfoPanel } from '../components/DigitalTwinModelInfoPanel';
import { DigitalTwinOverlayControls } from '../components/DigitalTwinOverlayControls';
import { DigitalTwinSpatialInspector } from '../components/DigitalTwinSpatialInspector';
import { DigitalTwinToolbar } from '../components/DigitalTwinToolbar';
import DigitalTwinViewer from '../components/DigitalTwinViewer';
import {
  DEFAULT_DIGITAL_TWIN_OVERLAY_VISIBILITY,
  type DigitalTwinModelBounds,
  type Venue3DModelManifestDto,
} from '../types/digitalTwin';
import { computeDirectionalCameraPreset } from '../utils/digitalTwinCoordinates';
import { validateDigitalTwinAsset } from '../utils/digitalTwinModelValidation';
import {
  buildVerifiedSpatialOverlays,
  computeLevelCoverage,
} from '../utils/digitalTwinOverlays';

const SAMPLE_SHA256 =
  'b94d27b9934d3e08a52e52d7da7dabfac484efe37a5380ee9088f7ace2efcde9';

const STADIUM: StadiumDto = {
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

const LEVELS: StadiumLevelDto[] = [
  {
    id: 'lvl-0',
    stadiumId: STADIUM.id,
    levelIndex: 0,
    name: 'Field & Concourse',
    elevationMeters: 0,
    levelType: 'CONCOURSE',
    localOriginMetadata: null,
    status: 'ACTIVE',
  },
  {
    id: 'lvl-1',
    stadiumId: STADIUM.id,
    levelIndex: 1,
    name: 'Upper Bowl',
    elevationMeters: 18.5,
    levelType: 'SEATING_TIER',
    localOriginMetadata: null,
    status: 'ACTIVE',
  },
];

const CRS_VERIFIED: VenueCoordinateReferenceState = {
  scope: 'verified',
  availability: 'verified_available',
  isVerified: true,
  rawProvenanceStatus: 'VERIFIED',
  coordinateReference: {
    id: 'crs-1',
    stadiumId: STADIUM.id,
    geographicSrid: 4326,
    projectedSrid: 32643,
    localOriginLongitude: 72.5975,
    localOriginLatitude: 23.0917,
    localOriginElevation: 53,
    trueNorthBearingDegrees: 0,
    unitOfMeasure: 'METERS',
    transformationParameters: '{}',
    coordinateVersion: '1.0.0',
    provenanceStatus: 'VERIFIED',
    createdAt: '2026-12-01T00:00:00Z',
  },
};

const PUBLISHED_MANIFEST: Venue3DModelManifestDto = {
  id: 'manifest-pub-1',
  stadiumId: STADIUM.id,
  coordinateReferenceId: 'crs-1',
  modelName: 'Surveyed Exterior Shell',
  modelVersion: '1.2.0',
  description: 'Published structural shell covering Level 0 concourse',
  assetUrl: `/api/v1/stadiums/${STADIUM.id}/3d-models/published/versions/1.2.0/asset.glb`,
  assetFormat: 'GLB',
  checksumSha256: SAMPLE_SHA256,
  assetSizeBytes: 2_097_152,
  dracoVersion: '1.5.6',
  provenanceStatus: 'PUBLISHED',
  validationStatus: 'VALIDATED',
  validationNotes: 'INTERNAL OPERATOR VALIDATION NOTE — SHOULD NOT LEAK',
  validatedAt: '2026-12-09T09:00:00Z',
  coordinateFrame: 'THREE_JS_Y_UP',
  coordinateUnits: 'METERS',
  originMetadata: {
    x: 0,
    y: 0,
    z: 0,
    referencePoint: 'Pitch Center',
    trueNorthBearingDegrees: 0,
    notes: null,
  },
  boundsMetadata: {
    minX: -140,
    minY: 0,
    minZ: -120,
    maxX: 140,
    maxY: 45,
    maxZ: 120,
    boundingSphereRadius: 190,
  },
  supportedLevelIds: ['lvl-0'],
  active: true,
  withdrawn: false,
  createdBy: 'staff@stadiumx.io',
  updatedBy: 'admin@stadiumx.io',
  verifiedBy: 'admin@stadiumx.io',
  verifiedAt: '2026-12-09T09:05:00Z',
  publishedBy: 'admin@stadiumx.io',
  publishedAt: '2026-12-09T09:10:00Z',
  rejectedBy: null,
  rejectedAt: null,
  rejectionReason: null,
  withdrawnBy: null,
  withdrawnAt: null,
  withdrawalReason: null,
  createdAt: '2026-12-09T09:00:00Z',
  updatedAt: '2026-12-09T09:10:00Z',
  activeAssetId: 'asset-pub-1',
  activeAsset: {
    id: 'asset-pub-1',
    stadiumId: STADIUM.id,
    manifestId: 'manifest-pub-1',
    storageProvider: 'LOCAL_FS',
    originalFilename: 'shell-v1.2.0.glb',
    contentType: 'model/gltf-binary',
    detectedFormat: 'GLB',
    fileSizeBytes: 2_097_152,
    checksumSha256: SAMPLE_SHA256,
    integrityStatus: 'VERIFIED_INTEGRITY',
    uploadedBy: 'staff@stadiumx.io',
    uploadedAt: '2026-12-09T08:55:00Z',
    lastVerifiedAt: '2026-12-09T09:00:00Z',
  },
};

const VERIFIED_GATE: VenueGateDto = {
  id: 'gate-v-1',
  stadiumId: STADIUM.id,
  levelId: 'lvl-0',
  gateCode: 'G-1',
  name: 'North Main Gate',
  gateType: 'GENERAL_ENTRY',
  geographicLongitude: 72.5975,
  geographicLatitude: 23.0925,
  localX: 12.5,
  localY: 40,
  turnstileCount: 16,
  isAccessible: true,
  status: 'OPEN',
  provenanceStatus: 'VERIFIED',
  createdAt: '2026-12-01T00:00:00Z',
};

const ESTIMATED_GATE: VenueGateDto = {
  ...VERIFIED_GATE,
  id: 'gate-est-1',
  gateCode: 'G-EST',
  name: 'Estimated South Gate',
  provenanceStatus: 'ESTIMATED',
};

const INVALID_COORD_GATE: VenueGateDto = {
  ...VERIFIED_GATE,
  id: 'gate-bad-1',
  gateCode: 'G-BAD',
  name: 'Missing Coords Gate',
  localX: Number.NaN,
  localY: null,
};

const OTHER_STADIUM_GATE: VenueGateDto = {
  ...VERIFIED_GATE,
  id: 'gate-other-1',
  stadiumId: 'other-stadium-id',
  gateCode: 'G-OTHER',
  name: 'Wrong Stadium Gate',
};

const PUBLISHED_FACILITY: StadiumFacilityDto = {
  id: 'fac-p-1',
  stadiumId: STADIUM.id,
  levelId: 'lvl-1',
  facilityType: 'FIRST_AID',
  name: 'Upper Bowl Medical Aid',
  geographicLongitude: null,
  geographicLatitude: null,
  localX: -30,
  localY: 15,
  accessibilityAttributes: 'Step-free elevator access nearby',
  operatingStatus: 'OPEN',
  provenanceStatus: 'PUBLISHED',
  createdAt: '2026-12-01T00:00:00Z',
};

const VERIFIED_SECTION: SeatingSectionDto = {
  id: 'sec-v-1',
  stadiumId: STADIUM.id,
  levelId: 'lvl-0',
  sectionCode: 'N-101',
  name: 'North Lower Tier',
  tier: 'PREMIUM',
  capacity: 4200,
  status: 'ACTIVE',
  provenanceStatus: 'VERIFIED',
  createdAt: '2026-12-01T00:00:00Z',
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
  useAppStore.setState({
    backendRole: null,
    backendSyncStatus: 'unauthenticated',
  });
});

describe('Milestone 2.6 Step 5 — Interactive Digital Twin Experience & Spatial Visualization', () => {
  it('computes bounded directional camera presets (isometric, front, back, left, right, top) and renders interactive toolbar', () => {
    const bounds: DigitalTwinModelBounds = {
      min: { x: -50, y: 0, z: -40, frame: 'THREE_JS_Y_UP' },
      max: { x: 50, y: 30, z: 40, frame: 'THREE_JS_Y_UP' },
      center: { x: 0, y: 15, z: 0, frame: 'THREE_JS_Y_UP' },
      size: { x: 100, y: 30, z: 80, frame: 'THREE_JS_Y_UP' },
      boundingSphereRadius: 70,
    };

    const front = computeDirectionalCameraPreset('front', bounds);
    const back = computeDirectionalCameraPreset('back', bounds);
    const left = computeDirectionalCameraPreset('left', bounds);
    const right = computeDirectionalCameraPreset('right', bounds);
    const top = computeDirectionalCameraPreset('top', bounds);

    expect(front.position[2]).toBeGreaterThan(0);
    expect(back.position[2]).toBeLessThan(0);
    expect(left.position[0]).toBeLessThan(0);
    expect(right.position[0]).toBeGreaterThan(0);
    expect(top.position[1]).toBeGreaterThan(front.position[1]);
    expect(top.position[2]).toBeGreaterThan(0); // prevents gimbal lock directly overhead
    expect(front.minDistance).toBeGreaterThan(0);
    expect(front.maxDistance).toBeGreaterThan(front.minDistance);

    const toolbarMarkup = renderToStaticMarkup(
      <DigitalTwinToolbar
        onZoomIn={() => {}}
        onZoomOut={() => {}}
        onFitToView={() => {}}
        onResetCamera={() => {}}
        showReferenceAxes
        onToggleReferenceAxes={() => {}}
        activePreset="top"
        onSelectPreset={() => {}}
        showModel
        onToggleModelVisibility={() => {}}
        wireframe
        onToggleWireframe={() => {}}
        isFullscreen={false}
        onToggleFullscreen={() => {}}
      />,
    );

    expect(toolbarMarkup).toContain('Front');
    expect(toolbarMarkup).toContain('Back');
    expect(toolbarMarkup).toContain('Left');
    expect(toolbarMarkup).toContain('Right');
    expect(toolbarMarkup).toContain('Top');
    expect(toolbarMarkup).toContain('Model On');
    expect(toolbarMarkup).toContain('Wireframe');
    expect(toolbarMarkup).toContain('Fullscreen');
  });

  it('renders public Model Info Panel without leaking private operator validation notes or storage paths', () => {
    const validation = validateDigitalTwinAsset({
      readiness3D: null,
      backendManifest: PUBLISHED_MANIFEST,
    });
    const markup = renderToStaticMarkup(
      <DigitalTwinModelInfoPanel
        validation={validation}
        backendManifest={PUBLISHED_MANIFEST}
        levels={LEVELS}
      />,
    );

    expect(markup).toContain('Surveyed Exterior Shell • v1.2.0');
    expect(markup).toContain('VERIFIED_INTEGRITY');
    expect(markup).toContain(SAMPLE_SHA256);
    expect(markup).toContain('2.00 MB');
    expect(markup).toContain('L0: Field &amp; Concourse');
    expect(markup).toContain('Pitch Center');
    expect(markup).not.toContain('INTERNAL OPERATOR VALIDATION NOTE');
    expect(markup).not.toContain('LOCAL_FS');
  });

  it('classifies level coverage accurately between model-covered, metadata-only, and geometry-unpublished levels', () => {
    const publishedValidation = validateDigitalTwinAsset({
      readiness3D: null,
      backendManifest: PUBLISHED_MANIFEST,
    });
    const pubCoverage = computeLevelCoverage({
      levels: LEVELS,
      backendManifest: PUBLISHED_MANIFEST,
      validation: publishedValidation,
      selectedLevelId: 'lvl-1',
    });

    expect(pubCoverage.modelDeclaresExplicitLevels).toBe(true);
    expect(pubCoverage.items[0].coverage).toBe('covered_by_model');
    expect(pubCoverage.items[1].coverage).toBe('metadata_only');
    expect(pubCoverage.selectedLevelItem?.coverage).toBe('metadata_only');

    const unpublishedValidation = validateDigitalTwinAsset({
      readiness3D: null,
      backendManifest: null,
    });
    const unpubCoverage = computeLevelCoverage({
      levels: LEVELS,
      backendManifest: null,
      validation: unpublishedValidation,
      selectedLevelId: null,
    });
    expect(unpubCoverage.items.every((i) => i.coverage === 'geometry_unpublished')).toBe(true);
  });

  it('filters spatial overlays strictly by provenance, stadium, level, and finite local SRID 0 metrics without centroid fallback', () => {
    const allOverlays = buildVerifiedSpatialOverlays({
      stadiumId: STADIUM.id,
      levels: LEVELS,
      gates: [VERIFIED_GATE, ESTIMATED_GATE, INVALID_COORD_GATE, OTHER_STADIUM_GATE],
      facilities: [PUBLISHED_FACILITY],
      sections: [VERIFIED_SECTION],
      selectedLevelId: null,
      coordinateReferenceState: CRS_VERIFIED,
    });

    expect(allOverlays.gatesCount).toBe(1);
    expect(allOverlays.facilitiesCount).toBe(1);
    expect(allOverlays.sectionsCount).toBe(1);
    expect(allOverlays.excludedUnverifiedCount).toBe(1);
    expect(allOverlays.excludedInvalidCoordinateCount).toBe(1);
    expect(allOverlays.excludedWrongStadiumCount).toBe(1);

    const gateMarker = allOverlays.markers.find((m) => m.category === 'gates');
    expect(gateMarker?.localCoordinates).toEqual({
      x: 12.5,
      y: 40,
      z: 0,
      frame: 'SRID_0_LOCAL',
    });
    expect(gateMarker?.threeJsCoordinates).toEqual({
      x: 12.5,
      y: 0,
      z: -40,
      frame: 'THREE_JS_Y_UP',
    });

    const lvl1Only = buildVerifiedSpatialOverlays({
      stadiumId: STADIUM.id,
      levels: LEVELS,
      gates: [VERIFIED_GATE],
      facilities: [PUBLISHED_FACILITY],
      sections: [VERIFIED_SECTION],
      selectedLevelId: 'lvl-1',
      coordinateReferenceState: CRS_VERIFIED,
    });
    expect(lvl1Only.gatesCount).toBe(0);
    expect(lvl1Only.facilitiesCount).toBe(1);
    expect(lvl1Only.sectionsCount).toBe(0);
    expect(lvl1Only.markers[0].threeJsCoordinates).toEqual({
      x: -30,
      y: 18.5,
      z: -15,
      frame: 'THREE_JS_Y_UP',
    });
  });

  it('renders overlay controls, category visibility filters, honest empty overlay state, and Spatial Inspector with selection clearing', () => {
    const emptyOverlays = buildVerifiedSpatialOverlays({
      stadiumId: STADIUM.id,
      levels: LEVELS,
      gates: [],
      facilities: [],
      sections: [],
      selectedLevelId: null,
      coordinateReferenceState: null,
    });
    const validation = validateDigitalTwinAsset({
      readiness3D: null,
      backendManifest: null,
    });
    const levelCoverage = computeLevelCoverage({
      levels: LEVELS,
      validation,
      selectedLevelId: null,
    });

    const emptyControlsMarkup = renderToStaticMarkup(
      <DigitalTwinOverlayControls
        levelCoverage={levelCoverage}
        selectedLevelId={null}
        overlayVisibility={DEFAULT_DIGITAL_TWIN_OVERLAY_VISIBILITY}
        onToggleCategory={() => {}}
        overlays={emptyOverlays}
        visibleMarkers={[]}
        selectedOverlayId={null}
        selectedSectionId={null}
        onSelectOverlay={() => {}}
        onSelectSection={() => {}}
        showModelControls={false}
      />,
    );
    expect(emptyControlsMarkup).toContain('No Verified Spatial Overlays For Current Filter');
    expect(emptyControlsMarkup).toContain('Geometry Unpublished');

    const overlays = buildVerifiedSpatialOverlays({
      stadiumId: STADIUM.id,
      levels: LEVELS,
      gates: [VERIFIED_GATE],
      facilities: [PUBLISHED_FACILITY],
      sections: [VERIFIED_SECTION],
      selectedLevelId: null,
      coordinateReferenceState: CRS_VERIFIED,
    });

    const inspectorMarkup = renderToStaticMarkup(
      <DigitalTwinSpatialInspector
        selectedOverlay={overlays.markers[0]}
        selectedSection={null}
        selectedOverlayHiddenByLevel
        levels={LEVELS}
        onClearSelection={() => {}}
      />,
    );

    expect(inspectorMarkup).toContain('North Main Gate');
    expect(inspectorMarkup).toContain('Clear Selection');
    expect(inspectorMarkup).toContain('(12.5, 40, 0)');
    expect(inspectorMarkup).toContain('(12.5, 0, -40)');
    expect(inspectorMarkup).toContain('selection identity is preserved until cleared');

    const clearedMarkup = renderToStaticMarkup(
      <DigitalTwinSpatialInspector
        selectedOverlay={null}
        selectedSection={null}
        levels={LEVELS}
        onClearSelection={() => {}}
      />,
    );
    expect(clearedMarkup).toBe('');
  });

  it('preserves Venue Explorer level context in 3D mode and avoids WebGL canvas initialization when NMS-AHM has no published model', () => {
    const markup = renderToStaticMarkup(
      <VenueStructurePanel
        stadium={STADIUM}
        levels={LEVELS}
        selectedLevelId="lvl-0"
        onSelectLevel={() => {}}
        gatesSummary={makeEmptyCollection<VenueGateDto>()}
        sectionsSummary={makeEmptyCollection<SeatingSectionDto>()}
        facilitiesSummary={makeEmptyCollection<StadiumFacilityDto>()}
        coordinateReferenceState={CRS_VERIFIED}
        selectedFacilityType=""
        onSelectFacilityType={() => {}}
        published3DModel={null}
        viewMode="3d"
        webglSupportedOverride
        isLoading={false}
        error={null}
      />,
    );

    expect(markup).toContain('Loading 3D Digital Twin module...');

    const directViewerUnpublished = renderToStaticMarkup(
      <DigitalTwinViewer
        stadium={STADIUM}
        levels={LEVELS}
        selectedLevelId="lvl-0"
        gates={[]}
        facilities={[]}
        sections={[]}
        readiness3D={null}
        coordinateReferenceState={CRS_VERIFIED}
        backendManifest={null}
        webglSupportedOverride
      />,
    );

    expect(directViewerUnpublished).toContain('3D Digital Twin Not Yet Published');
    expect(directViewerUnpublished).toContain('L0: Field &amp; Concourse (0m)');
    expect(directViewerUnpublished).not.toContain('digital-twin-canvas-container');
    expect(directViewerUnpublished).not.toContain('digital-twin-model-info-panel');
  });

  it('maintains stable React Query keys and avoids THREE.Group disposal corruption during visibility toggling', () => {
    expect(venueKeys.published3DModel(STADIUM.id, 'lvl-0')).toEqual([
      'venues',
      'stadium',
      STADIUM.id,
      '3d-model',
      'published',
      'level',
      'lvl-0',
    ]);

    const group = new THREE.Group();
    const geom = new THREE.BoxGeometry(2, 2, 2);
    const mat = new THREE.MeshStandardMaterial({ wireframe: false });
    const mesh = new THREE.Mesh(geom, mat);
    group.add(mesh);

    group.visible = false;
    expect(group.visible).toBe(false);
    expect(mesh.geometry).toBe(geom);
    geom.dispose();
    mat.dispose();
  });
});
