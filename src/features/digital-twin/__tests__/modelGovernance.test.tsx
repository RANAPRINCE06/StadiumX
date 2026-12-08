import { describe, it, expect, beforeEach, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import ModelGovernance from '@/screens/ModelGovernance';
import { useAppStore } from '@/shared/store/useAppStore';
import { venueKeys } from '@/features/venues/venueKeys';
import type {
  SpatialCoordinateReferenceDto,
  StadiumDto,
  StadiumLevelDto,
} from '@/shared/types/venue';
import { GovernanceRegistryTable } from '../components/governance/GovernanceRegistryTable';
import { ManifestDetailsPanel } from '../components/governance/ManifestDetailsPanel';
import { ManifestTransitionDialog } from '../components/governance/ManifestTransitionDialog';
import { ManifestVersionHistoryPanel } from '../components/governance/ManifestVersionHistoryPanel';
import { RegisterManifestModal } from '../components/governance/RegisterManifestModal';
import {
  canAccessModelGovernance,
  canPerformGovernanceAction,
  createInitialGovernanceFormValues,
  DEFAULT_REGISTRY_FILTERS,
  filterManifestRegistry,
  getDefaultGovernanceStadium,
  isActionEligibleForManifest,
  paginateManifests,
  validateRegisterModelForm,
  validateUpdateModelForm,
} from '../governance/governanceUtils';
import { invalidate3DModelQueriesForStadium } from '../hooks/useDigitalTwinManifest';
import type { Venue3DModelManifestDto } from '../types/digitalTwin';
import { validateDigitalTwinAsset } from '../utils/digitalTwinModelValidation';

const SAMPLE_SHA256 =
  'a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90';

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
  transformationParameters: '{}',
  coordinateVersion: '1.0.0',
  provenanceStatus: 'VERIFIED',
  createdAt: '2026-12-01T00:00:00Z',
};

function makeManifest(
  overrides: Partial<Venue3DModelManifestDto> = {},
): Venue3DModelManifestDto {
  return {
    id: 'model-1',
    stadiumId: NMS_STADIUM.id,
    coordinateReferenceId: VERIFIED_CRS.id,
    modelName: 'Surveyed Bowl Architecture',
    modelVersion: '1.0.0',
    description: 'Surveyed glTF/GLB venue shell',
    assetUrl: '/models/nms/v1.glb',
    assetFormat: 'GLB',
    checksumSha256: SAMPLE_SHA256,
    assetSizeBytes: 2048000,
    dracoVersion: '1.5.6',
    provenanceStatus: 'DRAFT',
    validationStatus: 'PENDING',
    validationNotes: null,
    validatedAt: null,
    coordinateFrame: 'THREE_JS_Y_UP',
    coordinateUnits: 'METERS',
    originMetadata: {
      x: 0,
      y: 0,
      z: 0,
      referencePoint: 'PITCH_CENTER',
      trueNorthBearingDegrees: 0,
      notes: null,
    },
    boundsMetadata: {
      minX: -120,
      minY: 0,
      minZ: -120,
      maxX: 120,
      maxY: 45,
      maxZ: 120,
      boundingSphereRadius: 175,
    },
    supportedLevelIds: ['lvl-0', 'lvl-1'],
    active: false,
    withdrawn: false,
    createdBy: 'staff-1',
    updatedBy: 'staff-1',
    verifiedBy: null,
    verifiedAt: null,
    publishedBy: null,
    publishedAt: null,
    rejectedBy: null,
    rejectedAt: null,
    rejectionReason: null,
    withdrawnBy: null,
    withdrawnAt: null,
    withdrawalReason: null,
    createdAt: '2026-12-07T10:00:00Z',
    updatedAt: '2026-12-07T10:00:00Z',
    ...overrides,
  };
}

describe('Milestone 2.6 Step 3 — 3D Model Governance Access Control & Action Matrix', () => {
  beforeEach(() => {
    useAppStore.setState({
      activeRole: 'user',
      backendRole: 'FAN',
      backendSyncStatus: 'authenticated',
      backendSyncError: null,
    });
  });

  it('enforces backendRole governance visibility and blocks FAN / INCIDENT_RESPONDER even when client activeRole is spoofed', () => {
    expect(
      canAccessModelGovernance({
        backendRole: 'FAN',
        backendSyncStatus: 'authenticated',
      }),
    ).toBe(false);
    expect(
      canAccessModelGovernance({
        backendRole: 'INCIDENT_RESPONDER',
        backendSyncStatus: 'authenticated',
      }),
    ).toBe(false);
    expect(
      canAccessModelGovernance({
        backendRole: 'COMMAND_ADMIN',
        backendSyncStatus: 'unauthenticated',
      }),
    ).toBe(false);
    expect(
      canAccessModelGovernance({
        backendRole: 'STAFF',
        backendSyncStatus: 'authenticated',
      }),
    ).toBe(true);
    expect(
      canAccessModelGovernance({
        backendRole: 'COMMAND_ADMIN',
        backendSyncStatus: 'authenticated',
      }),
    ).toBe(true);

    // UI guard check with spoofed activeRole='admin' but backendRole='INCIDENT_RESPONDER'
    useAppStore.setState({
      activeRole: 'admin',
      backendRole: 'INCIDENT_RESPONDER',
      backendSyncStatus: 'authenticated',
    });

    const client = new QueryClient();
    const unauthHtml = renderToStaticMarkup(
      <QueryClientProvider client={client}>
        <ModelGovernance />
      </QueryClientProvider>,
    );
    expect(unauthHtml).toContain('Access Restricted');
    expect(unauthHtml).toContain('UNAUTHORIZED');
    expect(unauthHtml).not.toContain('Register Draft Manifest');

    const responderHtml = renderToStaticMarkup(
      <QueryClientProvider client={client}>
        <ModelGovernance
          authOverride={{
            backendRole: 'INCIDENT_RESPONDER',
            backendSyncStatus: 'authenticated',
          }}
        />
      </QueryClientProvider>,
    );
    expect(responderHtml).toContain('Access Restricted');
    expect(responderHtml).toContain('FORBIDDEN');
    expect(responderHtml).not.toContain('Register Draft Manifest');

    client.setQueryData(venueKeys.stadiums(), [NMS_STADIUM]);
    client.setQueryData(venueKeys.model3DHistory(NMS_STADIUM.id), []);
    client.setQueryData(venueKeys.published3DModel(NMS_STADIUM.id), null);

    const staffHtml = renderToStaticMarkup(
      <QueryClientProvider client={client}>
        <ModelGovernance
          authOverride={{
            backendRole: 'STAFF',
            backendSyncStatus: 'authenticated',
          }}
        />
      </QueryClientProvider>,
    );
    expect(staffHtml).toContain('3D Model Manifest Governance Dashboard');
    expect(staffHtml).toContain('Role: STAFF');
    expect(staffHtml).toContain('Register Draft');
    expect(staffHtml).toContain('No Published 3D Model');
    expect(staffHtml).toContain('No 3D Model Manifests Registered');

    const adminHtml = renderToStaticMarkup(
      <QueryClientProvider client={client}>
        <ModelGovernance
          authOverride={{
            backendRole: 'COMMAND_ADMIN',
            backendSyncStatus: 'authenticated',
          }}
        />
      </QueryClientProvider>,
    );
    expect(adminHtml).toContain('Role: COMMAND_ADMIN');
  });

  it('separates STAFF vs COMMAND_ADMIN permissions cleanly in action matrix and details panel', () => {
    const staffAuth = {
      backendRole: 'STAFF' as const,
      backendSyncStatus: 'authenticated' as const,
    };
    const adminAuth = {
      backendRole: 'COMMAND_ADMIN' as const,
      backendSyncStatus: 'authenticated' as const,
    };

    expect(canPerformGovernanceAction(staffAuth, 'register')).toBe(true);
    expect(canPerformGovernanceAction(staffAuth, 'update_draft')).toBe(true);
    expect(canPerformGovernanceAction(staffAuth, 'validate')).toBe(true);
    expect(canPerformGovernanceAction(staffAuth, 'verify')).toBe(false);
    expect(canPerformGovernanceAction(staffAuth, 'publish')).toBe(false);
    expect(canPerformGovernanceAction(staffAuth, 'reject')).toBe(false);
    expect(canPerformGovernanceAction(staffAuth, 'withdraw')).toBe(false);

    expect(canPerformGovernanceAction(adminAuth, 'verify')).toBe(true);
    expect(canPerformGovernanceAction(adminAuth, 'publish')).toBe(true);
    expect(canPerformGovernanceAction(adminAuth, 'reject')).toBe(true);
    expect(canPerformGovernanceAction(adminAuth, 'withdraw')).toBe(true);

    const validatedDraft = makeManifest({ validationStatus: 'VALIDATED' });

    const staffPanel = renderToStaticMarkup(
      <ManifestDetailsPanel
        stadium={NMS_STADIUM}
        levels={LEVELS}
        manifest={validatedDraft}
        auth={staffAuth}
        isActionPending={false}
        onEditDraft={() => undefined}
        onValidate={() => undefined}
        onRequestTransition={() => undefined}
        onOpenDigitalTwinViewer={() => undefined}
      />,
    );
    expect(staffPanel).toContain('Edit Draft');
    expect(staffPanel).toContain('Validate Metadata');
    expect(staffPanel).not.toContain('Confirm Publication');
    expect(staffPanel).not.toContain('>Verify<');
    expect(staffPanel).not.toContain('>Publish<');
    expect(staffPanel).not.toContain('>Withdraw<');

    const adminPanel = renderToStaticMarkup(
      <ManifestDetailsPanel
        stadium={NMS_STADIUM}
        levels={LEVELS}
        manifest={validatedDraft}
        auth={adminAuth}
        isActionPending={false}
        onEditDraft={() => undefined}
        onValidate={() => undefined}
        onRequestTransition={() => undefined}
        onOpenDigitalTwinViewer={() => undefined}
      />,
    );
    expect(adminPanel).toContain('1. Technical Validation');
    expect(adminPanel).toContain('2. Provenance Verification');
    expect(adminPanel).toContain('3. Publication Approval');
    expect(adminPanel).toContain('Verify');
    expect(adminPanel).toContain('Publish');
    expect(adminPanel).toContain('Reject');
  });
});

describe('Milestone 2.6 Step 3 — Registry Filtering, History, Loading, Empty & Error States', () => {
  it('filters registry across lifecycle views, provenance, validation, format, active/withdrawn, and search', () => {
    const draft = makeManifest({ id: 'm-draft', modelVersion: '0.1.0', provenanceStatus: 'DRAFT', validationStatus: 'PENDING' });
    const pendingVal = makeManifest({ id: 'm-est', modelVersion: '0.2.0', provenanceStatus: 'ESTIMATED', validationStatus: 'PENDING', assetFormat: 'GLTF' });
    const verified = makeManifest({ id: 'm-ver', modelVersion: '0.9.0', provenanceStatus: 'VERIFIED', validationStatus: 'VALIDATED' });
    const activePub = makeManifest({ id: 'm-pub', modelVersion: '2.0.0', provenanceStatus: 'PUBLISHED', validationStatus: 'VALIDATED', active: true, publishedAt: '2026-12-07T12:00:00Z' });
    const historicalPub = makeManifest({ id: 'm-hist', modelVersion: '1.0.0', provenanceStatus: 'PUBLISHED', validationStatus: 'VALIDATED', active: false, publishedAt: '2026-12-06T12:00:00Z' });
    const rejected = makeManifest({ id: 'm-rej', modelVersion: '0.3.0', provenanceStatus: 'REJECTED', validationStatus: 'INVALID' });
    const withdrawn = makeManifest({ id: 'm-wd', modelVersion: '1.5.0', provenanceStatus: 'PUBLISHED', validationStatus: 'VALIDATED', active: false, withdrawn: true, publishedAt: '2026-12-06T18:00:00Z' });

    const all = [draft, pendingVal, verified, activePub, historicalPub, rejected, withdrawn];

    expect(filterManifestRegistry(all, { ...DEFAULT_REGISTRY_FILTERS, quickView: 'draft' }).map((m) => m.id)).toEqual(['m-draft']);
    expect(filterManifestRegistry(all, { ...DEFAULT_REGISTRY_FILTERS, quickView: 'pending_validation' }).map((m) => m.id)).toEqual(['m-draft', 'm-est']);
    expect(filterManifestRegistry(all, { ...DEFAULT_REGISTRY_FILTERS, quickView: 'verified' }).map((m) => m.id)).toEqual(['m-ver']);
    expect(filterManifestRegistry(all, { ...DEFAULT_REGISTRY_FILTERS, quickView: 'published' }).map((m) => m.id)).toEqual(['m-pub', 'm-hist']);
    expect(filterManifestRegistry(all, { ...DEFAULT_REGISTRY_FILTERS, quickView: 'rejected' }).map((m) => m.id)).toEqual(['m-rej']);
    expect(filterManifestRegistry(all, { ...DEFAULT_REGISTRY_FILTERS, quickView: 'withdrawn' }).map((m) => m.id)).toEqual(['m-wd']);
    expect(filterManifestRegistry(all, { ...DEFAULT_REGISTRY_FILTERS, quickView: 'historical' }).map((m) => m.id)).toEqual(['m-hist', 'm-wd']);

    expect(filterManifestRegistry(all, { ...DEFAULT_REGISTRY_FILTERS, assetFormat: 'GLTF' }).map((m) => m.id)).toEqual(['m-est']);
    expect(filterManifestRegistry(all, { ...DEFAULT_REGISTRY_FILTERS, activeState: 'active' }).map((m) => m.id)).toEqual(['m-pub']);
    expect(filterManifestRegistry(all, { ...DEFAULT_REGISTRY_FILTERS, search: '2.0.0' }).map((m) => m.id)).toEqual(['m-pub']);

    const paged = paginateManifests(all, 2, 3);
    expect(paged.totalPages).toBe(3);
    expect(paged.items.map((m) => m.id)).toEqual(['m-pub', 'm-hist', 'm-rej']);
    expect(getDefaultGovernanceStadium([NMS_STADIUM])?.code).toBe('NMS-AHM');
  });

  it('renders GovernanceRegistryTable empty state for NMS-AHM, loading skeleton, error state, and populated rows', () => {
    const emptyHtml = renderToStaticMarkup(
      <GovernanceRegistryTable
        stadium={NMS_STADIUM}
        manifests={[]}
        totalUnfilteredCount={0}
        selectedModelId={null}
        onSelectModel={() => undefined}
        filters={DEFAULT_REGISTRY_FILTERS}
        onChangeFilters={() => undefined}
        page={1}
        onPageChange={() => undefined}
        isLoading={false}
        error={null}
      />,
    );
    expect(emptyHtml).toContain('No 3D Model Manifests Registered');
    expect(emptyHtml).toContain('NMS-AHM');

    const loadingHtml = renderToStaticMarkup(
      <GovernanceRegistryTable
        stadium={NMS_STADIUM}
        manifests={[]}
        totalUnfilteredCount={0}
        selectedModelId={null}
        onSelectModel={() => undefined}
        filters={DEFAULT_REGISTRY_FILTERS}
        onChangeFilters={() => undefined}
        page={1}
        onPageChange={() => undefined}
        isLoading={true}
        error={null}
      />,
    );
    expect(loadingHtml).toContain('aria-busy="true"');

    const errorHtml = renderToStaticMarkup(
      <GovernanceRegistryTable
        stadium={NMS_STADIUM}
        manifests={[]}
        totalUnfilteredCount={0}
        selectedModelId={null}
        onSelectModel={() => undefined}
        filters={DEFAULT_REGISTRY_FILTERS}
        onChangeFilters={() => undefined}
        page={1}
        onPageChange={() => undefined}
        isLoading={false}
        error={new Error('Registry fetch failed')}
      />,
    );
    expect(errorHtml).toContain('role="alert"');
    expect(errorHtml).toContain('Registry fetch failed');

    const activeRow = makeManifest({ provenanceStatus: 'PUBLISHED', validationStatus: 'VALIDATED', active: true });
    const populatedHtml = renderToStaticMarkup(
      <GovernanceRegistryTable
        stadium={NMS_STADIUM}
        manifests={[activeRow]}
        totalUnfilteredCount={1}
        selectedModelId={activeRow.id}
        onSelectModel={() => undefined}
        filters={DEFAULT_REGISTRY_FILTERS}
        onChangeFilters={() => undefined}
        page={1}
        onPageChange={() => undefined}
        isLoading={false}
        error={null}
      />,
    );
    expect(populatedHtml).toContain('Surveyed Bowl Architecture');
    expect(populatedHtml).toContain('v1.0.0');
    expect(populatedHtml).toContain('VALIDATED');
    expect(populatedHtml).toContain('THREE_JS_Y_UP');
  });

  it('renders chronological ManifestVersionHistoryPanel with active/withdrawn metadata', () => {
    const older = makeManifest({ id: 'v1', modelVersion: '1.0.0', createdAt: '2026-12-01T00:00:00Z', provenanceStatus: 'PUBLISHED', active: false, publishedAt: '2026-12-01T01:00:00Z' });
    const newer = makeManifest({ id: 'v2', modelVersion: '2.0.0', createdAt: '2026-12-07T00:00:00Z', provenanceStatus: 'PUBLISHED', active: true, publishedAt: '2026-12-07T01:00:00Z' });

    const html = renderToStaticMarkup(
      <ManifestVersionHistoryPanel
        stadium={NMS_STADIUM}
        manifests={[older, newer]}
        selectedModelId="v2"
        onSelectModel={() => undefined}
      />,
    );
    expect(html).toContain('v2.0.0');
    expect(html).toContain('v1.0.0');
    expect(html).toContain('ACTIVE');
    expect(html).toContain('INACTIVE');
  });
});

describe('Milestone 2.6 Step 3 — Draft Validation, Workflow Eligibility, Confirmation & Public Restriction', () => {
  it('enforces client-side draft registration & update validation mirroring backend constraints', () => {
    const base = createInitialGovernanceFormValues(null, VERIFIED_CRS.id);
    const badCheck = validateRegisterModelForm({
      ...base,
      modelName: '',
      modelVersion: '',
      assetUrl: 'http://insecure.example/bowl.obj',
      assetFormat: 'GLB',
      checksumSha256: 'short-hash',
      assetSizeBytes: '-5',
      boundsMinX: '50',
      boundsMaxX: '10',
      boundsRadius: '0',
      originX: 'not-a-number',
      initialProvenanceStatus: 'VERIFIED' as never,
    });
    expect(badCheck.valid).toBe(false);
    expect(badCheck.errors.modelName).toBeTruthy();
    expect(badCheck.errors.modelVersion).toBeTruthy();
    expect(badCheck.errors.assetUrl).toBeTruthy();
    expect(badCheck.errors.checksumSha256).toBeTruthy();
    expect(badCheck.errors.assetSizeBytes).toBeTruthy();
    expect(badCheck.errors.boundsMaxX).toBeTruthy();
    expect(badCheck.errors.boundsRadius).toBeTruthy();
    expect(badCheck.errors.originX).toBeTruthy();
    expect(badCheck.errors.initialProvenanceStatus).toContain('VERIFIED');

    const goodCheck = validateRegisterModelForm({
      ...base,
      modelName: 'Motera Survey Shell',
      modelVersion: '1.0.0',
      assetUrl: 'https://assets.stadiumx.io/models/nms/v1.glb',
      assetFormat: 'GLB',
      checksumSha256: SAMPLE_SHA256,
      assetSizeBytes: '4096',
      supportedLevelIds: ['lvl-0', 'lvl-1'],
      boundsMinX: '-120',
      boundsMaxX: '120',
      boundsRadius: '180',
    });
    expect(goodCheck.valid).toBe(true);
    if (goodCheck.valid) {
      expect(goodCheck.command.initialProvenanceStatus).toBe('DRAFT');
      expect(goodCheck.command.checksumSha256).toBe(SAMPLE_SHA256);
    }

    const updateCheck = validateUpdateModelForm({
      ...base,
      modelName: 'Updated Draft',
      assetUrl: '/models/nms/v1-fix.glb',
      assetFormat: 'GLB',
      checksumSha256: SAMPLE_SHA256,
    });
    expect(updateCheck.valid).toBe(true);
  });

  it('renders RegisterManifestModal with backend errors cleanly', () => {
    const html = renderToStaticMarkup(
      <RegisterManifestModal
        isOpen={true}
        stadium={NMS_STADIUM}
        levels={LEVELS}
        coordinateReference={VERIFIED_CRS}
        isSubmitting={false}
        serverError={new Error('Duplicate model version 1.0.0')}
        onClose={() => undefined}
        onSubmitRegister={async () => undefined}
        onSubmitUpdate={async () => undefined}
      />,
    );
    expect(html).toContain('role="dialog"');
    expect(html).toContain('Duplicate model version 1.0.0');
    expect(html).toContain('VERIFIED and PUBLISHED statuses cannot be assigned at registration');
  });

  it('blocks verification before technical validation and publication before provenance verification', () => {
    const pendingDraft = makeManifest({ provenanceStatus: 'DRAFT', validationStatus: 'PENDING' });
    expect(isActionEligibleForManifest(pendingDraft, 'validate')).toBe(true);
    expect(isActionEligibleForManifest(pendingDraft, 'verify')).toBe(false);
    expect(isActionEligibleForManifest(pendingDraft, 'publish')).toBe(false);

    const validatedDraft = makeManifest({ provenanceStatus: 'DRAFT', validationStatus: 'VALIDATED' });
    expect(isActionEligibleForManifest(validatedDraft, 'verify')).toBe(true);
    expect(isActionEligibleForManifest(validatedDraft, 'publish')).toBe(false);

    const verified = makeManifest({ provenanceStatus: 'VERIFIED', validationStatus: 'VALIDATED' });
    expect(isActionEligibleForManifest(verified, 'publish')).toBe(true);
    expect(isActionEligibleForManifest(verified, 'update_draft')).toBe(false);

    const published = makeManifest({ provenanceStatus: 'PUBLISHED', validationStatus: 'VALIDATED', active: true });
    expect(isActionEligibleForManifest(published, 'withdraw')).toBe(true);
    expect(isActionEligibleForManifest(published, 'reject')).toBe(false);
    expect(isActionEligibleForManifest(published, 'update_draft')).toBe(false);
  });

  it('renders ManifestTransitionDialog confirmation notices for publish replacement and required withdrawal reason', () => {
    const activeV1 = makeManifest({ id: 'v1', modelVersion: '1.0.0', provenanceStatus: 'PUBLISHED', active: true });
    const candidateV2 = makeManifest({ id: 'v2', modelVersion: '2.0.0', provenanceStatus: 'VERIFIED', validationStatus: 'VALIDATED' });

    const publishDialogHtml = renderToStaticMarkup(
      <ManifestTransitionDialog
        isOpen={true}
        action="publish"
        manifest={candidateV2}
        stadium={NMS_STADIUM}
        currentlyActiveManifest={activeV1}
        isSubmitting={false}
        serverError={null}
        onClose={() => undefined}
        onConfirm={async () => undefined}
      />,
    );
    expect(publishDialogHtml).toContain('Public Digital Twin Publication Impact');
    expect(publishDialogHtml).toContain('deactivate currently active v1.0.0');

    const withdrawDialogHtml = renderToStaticMarkup(
      <ManifestTransitionDialog
        isOpen={true}
        action="withdraw"
        manifest={activeV1}
        stadium={NMS_STADIUM}
        currentlyActiveManifest={activeV1}
        isSubmitting={false}
        serverError={new Error('Missing audit reason')}
        onClose={() => undefined}
        onConfirm={async () => undefined}
      />,
    );
    expect(withdrawDialogHtml).toContain('Audit Reason (Required)');
    expect(withdrawDialogHtml).toContain('Immediate Public Removal');
    expect(withdrawDialogHtml).toContain('Missing audit reason');
  });

  it('invalidates history queries on draft transitions and also public 3D discovery caches on verify/publish/withdraw', async () => {
    const qc = new QueryClient();
    const invalidateSpy = vi.spyOn(qc, 'invalidateQueries');

    await invalidate3DModelQueriesForStadium(qc, NMS_STADIUM.id, {
      includePublicDiscovery: false,
    });
    expect(invalidateSpy).toHaveBeenCalledTimes(1);
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: venueKeys.model3DHistory(NMS_STADIUM.id),
    });

    invalidateSpy.mockClear();

    await invalidate3DModelQueriesForStadium(qc, NMS_STADIUM.id, {
      includePublicDiscovery: true,
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: venueKeys.model3DHistory(NMS_STADIUM.id),
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: venueKeys.model3DRoot(NMS_STADIUM.id),
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: venueKeys.detail(NMS_STADIUM.id),
    });
  });

  it('keeps public Digital Twin viewer strictly restricted to active, non-withdrawn VERIFIED/PUBLISHED manifests', () => {
    for (const status of ['DRAFT', 'ESTIMATED', 'PLACEHOLDER', 'UNVERIFIED', 'REJECTED'] as const) {
      const blocked = validateDigitalTwinAsset({
        readiness3D: null,
        backendManifest: makeManifest({
          provenanceStatus: status,
          validationStatus: 'VALIDATED',
          active: true,
        }),
      });
      expect(blocked.canRenderCanvas).toBe(false);
    }

    const withdrawnPub = validateDigitalTwinAsset({
      readiness3D: null,
      backendManifest: makeManifest({
        provenanceStatus: 'PUBLISHED',
        validationStatus: 'VALIDATED',
        active: false,
        withdrawn: true,
      }),
    });
    expect(withdrawnPub.canRenderCanvas).toBe(false);

    const eligiblePub = validateDigitalTwinAsset({
      readiness3D: null,
      backendManifest: makeManifest({
        provenanceStatus: 'PUBLISHED',
        validationStatus: 'VALIDATED',
        active: true,
        withdrawn: false,
      }),
    });
    expect(eligiblePub.canRenderCanvas).toBe(true);
  });
});
