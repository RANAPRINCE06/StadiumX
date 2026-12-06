import { describe, it, expect, beforeEach, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import * as THREE from 'three';

import { useAppStore } from '@/shared/store/useAppStore';
import { VenueStructurePanel } from '@/features/venues/components/VenueStructurePanel';
import { buildVenue3DReadiness } from '@/features/venues/venueApi';
import type {
  SpatialCoordinateReferenceDto,
  StadiumDto,
  StadiumLevelDto,
  VenueCoordinateReferenceState,
} from '@/shared/types/venue';
import DigitalTwinViewer from '../components/DigitalTwinViewer';
import { DigitalTwinToolbar } from '../components/DigitalTwinToolbar';
import { disposeObject3DResources } from '../hooks/useDigitalTwinModel';
import {
  buildDigitalTwinSpatialFrameSummary,
  computeFitCameraPreset,
  DEFAULT_DIGITAL_TWIN_CAMERA_PRESET,
  localToThreeJsPoint,
  threeJsToLocalPoint,
} from '../utils/digitalTwinCoordinates';
import {
  isSafeModelAssetUrl,
  validateDigitalTwinAsset,
  validateDigitalTwinManifestPayload,
} from '../utils/digitalTwinModelValidation';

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
  isVerified: true,
  rawProvenanceStatus: 'VERIFIED',
  availability: 'verified_available',
};

describe('Milestone 2.6 Step 1 — Coordinate Conversions (SRID 0 <-> Three.js Y-Up)', () => {
  it('converts Stadium-Local SRID 0 (+X East, +Y North, +Z Up) to Three.js Y-up (+X East, +Y Elevation, -Z North)', () => {
    const threePoint = localToThreeJsPoint({ x: 12.3456, y: 45.6784, z: 8.9 });
    expect(threePoint).toEqual({
      x: 12.346,
      y: 8.9,
      z: -45.678,
      frame: 'THREE_JS_Y_UP',
    });

    const roundTrip = threeJsToLocalPoint(threePoint);
    expect(roundTrip).toEqual({
      x: 12.346,
      y: 45.678,
      z: 8.9,
      frame: 'SRID_0_LOCAL',
    });
  });

  it('normalizes signed zero and rejects non-finite coordinates', () => {
    expect(localToThreeJsPoint({ x: 0, y: 0, z: 0 })).toEqual({
      x: 0,
      y: 0,
      z: 0,
      frame: 'THREE_JS_Y_UP',
    });
    expect(() => localToThreeJsPoint({ x: Number.NaN, y: 1, z: 0 })).toThrow(
      /non-finite/i,
    );
    expect(() =>
      threeJsToLocalPoint({ x: 0, y: Number.POSITIVE_INFINITY, z: 0 }),
    ).toThrow(/non-finite/i);
  });

  it('builds spatial frame summary without promoting unverified CRS', () => {
    const readiness3D = buildVenue3DReadiness({
      stadium: NMS_STADIUM,
      levels: LEVELS,
      coordinateReference: VERIFIED_CRS,
    });

    const verifiedFrame = buildDigitalTwinSpatialFrameSummary({
      readiness3D,
      coordinateReferenceState: VERIFIED_CRS_STATE,
    });
    expect(verifiedFrame.crsVerified).toBe(true);
    expect(verifiedFrame.projectedSrid).toBe(32643);
    expect(verifiedFrame.levels.map((l) => l.threeJsY)).toEqual([0, 4.5]);

    const unverifiedFrame = buildDigitalTwinSpatialFrameSummary({
      readiness3D,
      coordinateReferenceState: {
        scope: 'operator_all',
        coordinateReference: null,
        isVerified: false,
        rawProvenanceStatus: 'ESTIMATED',
        availability: 'unverified_only',
      },
    });
    expect(unverifiedFrame.crsVerified).toBe(false);
    expect(unverifiedFrame.projectedSrid).toBeNull();
    expect(unverifiedFrame.crsProvenanceStatus).toBe('ESTIMATED');
  });

  it('computes deterministic fit camera presets from bounding volumes and safe fallback', () => {
    expect(computeFitCameraPreset(null)).toEqual(DEFAULT_DIGITAL_TWIN_CAMERA_PRESET);

    const preset = computeFitCameraPreset({
      min: { x: -50, y: 0, z: -60, frame: 'THREE_JS_Y_UP' },
      max: { x: 50, y: 30, z: 60, frame: 'THREE_JS_Y_UP' },
      center: { x: 0, y: 15, z: 0, frame: 'THREE_JS_Y_UP' },
      size: { x: 100, y: 30, z: 120, frame: 'THREE_JS_Y_UP' },
      boundingSphereRadius: 80,
    });

    expect(preset.target).toEqual([0, 15, 0]);
    expect(preset.position[1]).toBeGreaterThan(15);
    expect(preset.far).toBeGreaterThanOrEqual(2000);
  });
});

describe('Milestone 2.6 Step 1 — 3D Asset Provenance & URL Security Gate', () => {
  it('treats NMS-AHM manifestUrl metadata alone as manifest_without_verified_asset (cannot render canvas)', () => {
    const readiness3D = buildVenue3DReadiness({
      stadium: NMS_STADIUM,
      levels: LEVELS,
      coordinateReference: VERIFIED_CRS,
    });

    const validation = validateDigitalTwinAsset({ readiness3D });
    expect(validation.status).toBe('manifest_without_verified_asset');
    expect(validation.canLoadModel).toBe(false);
    expect(validation.canRenderCanvas).toBe(false);
    expect(validation.isPublicVerified).toBe(false);
    expect(validation.missingContractFields).toContain('assetUrl (.glb/.gltf)');
    expect(validation.missingContractFields).toContain(
      'modelProvenanceStatus (VERIFIED | PUBLISHED)',
    );
  });

  it('returns not_published when no readiness metadata or asset descriptor exists', () => {
    const validation = validateDigitalTwinAsset({ readiness3D: null });
    expect(validation.status).toBe('not_published');
    expect(validation.canRenderCanvas).toBe(false);
  });

  it('rejects unsafe schemes, traversal paths, HTTP URLs, and non-allowlisted origins', () => {
    expect(isSafeModelAssetUrl('/models/nms.glb')).toBe(true);
    expect(isSafeModelAssetUrl('/models/nms.gltf?v=1')).toBe(true);
    expect(isSafeModelAssetUrl('http://cdn.example.com/nms.glb')).toBe(false);
    expect(isSafeModelAssetUrl('javascript:alert(1)//.glb')).toBe(false);
    expect(isSafeModelAssetUrl('/models/../secret.glb')).toBe(false);
    expect(isSafeModelAssetUrl('https://evil.example.com/nms.glb')).toBe(false);
    expect(
      isSafeModelAssetUrl('https://assets.stadiumx.io/models/nms.glb', [
        'https://assets.stadiumx.io',
      ]),
    ).toBe(true);
  });

  it('rejects unsupported formats (.obj) and blocks unverified provenance for public viewers', () => {
    const badFormat = validateDigitalTwinAsset({
      readiness3D: null,
      explicitAsset: {
        assetUrl: '/models/nms.obj',
        provenanceStatus: 'VERIFIED',
      },
    });
    expect(badFormat.status).toBe('unsupported_format');
    expect(badFormat.canRenderCanvas).toBe(false);

    for (const status of ['ESTIMATED', 'PLACEHOLDER', 'UNVERIFIED', 'DRAFT', 'REJECTED'] as const) {
      const blocked = validateDigitalTwinAsset({
        readiness3D: null,
        explicitAsset: {
          assetUrl: '/models/nms.glb',
          provenanceStatus: status,
        },
        allowOperatorPreview: false,
      });
      expect(blocked.status).toBe('unverified_blocked');
      expect(blocked.canLoadModel).toBe(false);
      expect(blocked.canRenderCanvas).toBe(false);
    }
  });

  it('allows authenticated STAFF/COMMAND_ADMIN operator preview only when non-REJECTED, and approves VERIFIED/PUBLISHED publicly', () => {
    const staffPreview = validateDigitalTwinAsset({
      readiness3D: null,
      explicitAsset: {
        assetUrl: '/models/candidate.glb',
        provenanceStatus: 'ESTIMATED',
      },
      allowOperatorPreview: true,
      auth: { backendRole: 'STAFF', backendSyncStatus: 'authenticated' },
    });
    expect(staffPreview.status).toBe('unverified_operator_preview');
    expect(staffPreview.canRenderCanvas).toBe(true);
    expect(staffPreview.isPublicVerified).toBe(false);

    const rejectedOperator = validateDigitalTwinAsset({
      readiness3D: null,
      explicitAsset: {
        assetUrl: '/models/rejected.glb',
        provenanceStatus: 'REJECTED',
      },
      allowOperatorPreview: true,
      auth: { backendRole: 'COMMAND_ADMIN', backendSyncStatus: 'authenticated' },
    });
    expect(rejectedOperator.status).toBe('unverified_blocked');

    const verified = validateDigitalTwinAsset({
      readiness3D: null,
      explicitAsset: {
        assetUrl: '/models/verified.gltf',
        provenanceStatus: 'PUBLISHED',
      },
    });
    expect(verified.status).toBe('verified_loadable');
    expect(verified.isPublicVerified).toBe(true);
    expect(verified.canRenderCanvas).toBe(true);
    expect(verified.format).toBe('gltf');
  });

  it('validates manifest schema payloads strictly', () => {
    const invalid = validateDigitalTwinManifestPayload({
      assetUrl: 'http://insecure.example/a.glb',
      provenanceStatus: 'UNKNOWN_STATUS',
      coordinateFrame: 'WGS84',
    });
    expect(invalid.valid).toBe(false);

    const valid = validateDigitalTwinManifestPayload({
      stadiumCode: 'NMS-AHM',
      assetUrl: '/models/nms-ahm.glb',
      format: 'glb',
      provenanceStatus: 'VERIFIED',
      coordinateFrame: 'THREE_JS_Y_UP',
    });
    expect(valid.valid).toBe(true);
  });
});

describe('Milestone 2.6 Step 1 — Viewer UI, WebGL Fallback, Disposal & Venue Explorer Mode Switch', () => {
  beforeEach(() => {
    useAppStore.setState({
      backendRole: 'FAN',
      backendSyncStatus: 'unauthenticated',
    });
  });

  it('renders clean empty state for NMS-AHM without placeholder 3D canvas or synthetic geometry', () => {
    const readiness3D = buildVenue3DReadiness({
      stadium: NMS_STADIUM,
      levels: LEVELS,
      coordinateReference: VERIFIED_CRS,
    });

    const html = renderToStaticMarkup(
      <DigitalTwinViewer
        stadium={NMS_STADIUM}
        levels={LEVELS}
        selectedLevelId="lvl-1"
        readiness3D={readiness3D}
        coordinateReferenceState={VERIFIED_CRS_STATE}
      />,
    );

    expect(html).toContain('3D Digital Twin Not Yet Published');
    expect(html).toContain('L1: Lower Concourse (4.5m)');
    expect(html).toContain('EPSG:32643');
    expect(html).not.toContain('data-testid="digital-twin-canvas-container"');
  });

  it('renders graceful WebGL-unavailable fallback with Switch to 2D button when a valid verified asset exists', () => {
    const readiness3D = buildVenue3DReadiness({
      stadium: NMS_STADIUM,
      levels: LEVELS,
      coordinateReference: VERIFIED_CRS,
    });

    const html = renderToStaticMarkup(
      <DigitalTwinViewer
        stadium={NMS_STADIUM}
        levels={LEVELS}
        selectedLevelId={null}
        readiness3D={readiness3D}
        coordinateReferenceState={VERIFIED_CRS_STATE}
        explicitAsset={{
          assetUrl: '/models/verified-nms.glb',
          provenanceStatus: 'VERIFIED',
        }}
        onSwitchTo2D={() => undefined}
        webglSupportedOverride={false}
      />,
    );

    expect(html).toContain('3D Viewer Unavailable');
    expect(html).toContain('WEBGL_UNAVAILABLE');
    expect(html).toContain('Switch to 2D Spatial View');
  });

  it('integrates 2D/3D viewing mode switcher inside VenueStructurePanel while preserving stadium/level selection', () => {
    const html2D = renderToStaticMarkup(
      <VenueStructurePanel
        stadium={NMS_STADIUM}
        levels={LEVELS}
        selectedLevelId="lvl-1"
        onSelectLevel={() => undefined}
        gatesSummary={null}
        sectionsSummary={null}
        facilitiesSummary={null}
        coordinateReferenceState={VERIFIED_CRS_STATE}
        selectedFacilityType=""
        onSelectFacilityType={() => undefined}
        viewMode="2d"
        isLoading={false}
        error={null}
      />,
    );
    expect(html2D).toContain('2D Spatial View');
    expect(html2D).toContain('3D Digital Twin');
    expect(html2D).toContain('role="tablist"');

    const readiness3D = buildVenue3DReadiness({
      stadium: NMS_STADIUM,
      levels: LEVELS,
      coordinateReference: VERIFIED_CRS,
    });

    const html3D = renderToStaticMarkup(
      <VenueStructurePanel
        stadium={NMS_STADIUM}
        levels={LEVELS}
        selectedLevelId="lvl-1"
        onSelectLevel={() => undefined}
        gatesSummary={null}
        sectionsSummary={null}
        facilitiesSummary={null}
        coordinateReferenceState={VERIFIED_CRS_STATE}
        selectedFacilityType=""
        onSelectFacilityType={() => undefined}
        readiness3D={readiness3D}
        viewMode="3d"
        isLoading={false}
        error={null}
      />,
    );
    expect(html3D).toContain('Loading 3D Digital Twin module...');
    expect(html3D).toContain('L1: Lower Concourse (4.5m)');
  });

  it('disposes geometries, materials, and textures when cleaning up Three.js scene resources', () => {
    const geometry = new THREE.BoxGeometry(1, 1, 1);
    const diffuseMap = new THREE.Texture();
    const normalMap = new THREE.Texture();
    const material = new THREE.MeshStandardMaterial({
      map: diffuseMap,
      normalMap,
    });

    const geoSpy = vi.spyOn(geometry, 'dispose');
    const matSpy = vi.spyOn(material, 'dispose');
    const diffuseSpy = vi.spyOn(diffuseMap, 'dispose');
    const normalSpy = vi.spyOn(normalMap, 'dispose');

    const group = new THREE.Group();
    group.add(new THREE.Mesh(geometry, material));

    disposeObject3DResources(group);

    expect(geoSpy).toHaveBeenCalledTimes(1);
    expect(matSpy).toHaveBeenCalledTimes(1);
    expect(diffuseSpy).toHaveBeenCalledTimes(1);
    expect(normalSpy).toHaveBeenCalledTimes(1);
  });

  it('renders accessible camera control toolbar buttons', () => {
    const html = renderToStaticMarkup(
      <DigitalTwinToolbar
        onZoomIn={() => undefined}
        onZoomOut={() => undefined}
        onFitToView={() => undefined}
        onResetCamera={() => undefined}
        showReferenceAxes={true}
        onToggleReferenceAxes={() => undefined}
      />,
    );

    expect(html).toContain('role="toolbar"');
    expect(html).toContain('Zoom In');
    expect(html).toContain('Zoom Out');
    expect(html).toContain('Fit Model');
    expect(html).toContain('Reset');
    expect(html).toContain('Ref Axes');
  });
});
