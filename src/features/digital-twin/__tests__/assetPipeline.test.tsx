import { describe, it, expect, vi, afterEach } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient } from '@tanstack/react-query';
import { SpringApiError } from '@/shared/lib/api';
import { venueKeys } from '@/features/venues/venueKeys';
import type { StadiumDto, StadiumLevelDto } from '@/shared/types/venue';
import {
  resolveDigitalTwinAssetDeliveryUrl,
  uploadVenue3DModelAsset,
} from '../api/digitalTwinApi';
import { DraftAssetUploadPanel } from '../components/governance/DraftAssetUploadPanel';
import { ManifestDetailsPanel } from '../components/governance/ManifestDetailsPanel';
import { RegisterManifestModal } from '../components/governance/RegisterManifestModal';
import {
  validateDraftAssetFile,
  validateUpdateModelForm,
  createInitialGovernanceFormValues,
} from '../governance/governanceUtils';
import { invalidate3DModelQueriesForStadium } from '../hooks/useDigitalTwinManifest';
import { verifyArrayBufferSha256 } from '../hooks/useDigitalTwinModel';
import type {
  Venue3DModelAssetDto,
  Venue3DModelManifestDto,
} from '../types/digitalTwin';
import { validateDigitalTwinAsset } from '../utils/digitalTwinModelValidation';

const SAMPLE_SHA256 =
  'b94d27b9934d3e08a52e52d7da7dabfac484efe37a5380ee9088f7ace2efcde9'; // sha256("hello world")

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
    name: 'Field Level',
    elevationMeters: 0,
    levelType: 'FIELD_LEVEL',
    localOriginMetadata: null,
    status: 'ACTIVE',
  },
];

function makeAsset(
  overrides: Partial<Venue3DModelAssetDto> = {},
): Venue3DModelAssetDto {
  return {
    id: 'asset-1',
    stadiumId: STADIUM.id,
    manifestId: 'model-1',
    storageProvider: 'LOCAL_FILESYSTEM',
    originalFilename: 'surveyed-shell.glb',
    contentType: 'model/gltf-binary',
    detectedFormat: 'GLB',
    fileSizeBytes: 2048,
    checksumSha256: SAMPLE_SHA256,
    integrityStatus: 'STORED',
    uploadedBy: 'staff@stadiumx.io',
    uploadedAt: '2026-12-09T10:00:00Z',
    lastVerifiedAt: null,
    ...overrides,
  };
}

function makeManifest(
  overrides: Partial<Venue3DModelManifestDto> = {},
): Venue3DModelManifestDto {
  return {
    id: 'model-1',
    stadiumId: STADIUM.id,
    coordinateReferenceId: null,
    modelName: 'Candidate Shell',
    modelVersion: '1.0.0',
    description: 'Draft candidate manifest',
    assetUrl: `/api/v1/stadiums/${STADIUM.id}/3d-models/published/versions/1.0.0/asset.glb`,
    assetFormat: 'GLB',
    checksumSha256: SAMPLE_SHA256,
    assetSizeBytes: 2048,
    dracoVersion: null,
    provenanceStatus: 'DRAFT',
    validationStatus: 'PENDING',
    validationNotes: null,
    validatedAt: null,
    coordinateFrame: 'THREE_JS_Y_UP',
    coordinateUnits: 'METERS',
    originMetadata: null,
    boundsMetadata: null,
    supportedLevelIds: ['lvl-0'],
    active: false,
    withdrawn: false,
    createdBy: 'staff@stadiumx.io',
    updatedBy: 'staff@stadiumx.io',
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
    createdAt: '2026-12-09T10:00:00Z',
    updatedAt: '2026-12-09T10:00:00Z',
    activeAssetId: null,
    activeAsset: null,
    ...overrides,
  };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Milestone 2.6 Step 4 — 3D Asset Ingestion & Delivery Pipeline', () => {
  it('validates candidate GLB/GLTF files and rejects unsupported, empty, or oversized uploads', () => {
    expect(validateDraftAssetFile({ name: 'stadium.glb', size: 1024, type: 'model/gltf-binary' })).toEqual({
      valid: true,
      format: 'GLB',
    });
    expect(validateDraftAssetFile({ name: 'scene.GLTF', size: 512, type: 'model/gltf+json' })).toEqual({
      valid: true,
      format: 'GLTF',
    });

    const badExt = validateDraftAssetFile({ name: 'model.obj', size: 1024, type: 'text/plain' });
    expect(badExt.valid).toBe(false);

    const empty = validateDraftAssetFile({ name: 'empty.glb', size: 0, type: 'model/gltf-binary' });
    expect(empty.valid).toBe(false);

    const oversize = validateDraftAssetFile({ name: 'huge.glb', size: 5000, type: 'model/gltf-binary' }, 4096);
    expect(oversize.valid).toBe(false);
    if (!oversize.valid) {
      expect(oversize.error).toContain('exceeds the maximum upload limit');
    }
  });

  it('shows draft upload controls only for STAFF/COMMAND_ADMIN on non-withdrawn DRAFT manifests', () => {
    const draftManifest = makeManifest({ provenanceStatus: 'DRAFT' });
    const staffMarkup = renderToStaticMarkup(
      <DraftAssetUploadPanel
        manifest={draftManifest}
        auth={{ backendRole: 'STAFF', backendSyncStatus: 'authenticated' }}
        onUploadAsset={async () => {}}
      />,
    );
    expect(staffMarkup).toContain('Upload GLB/GLTF Asset');
    expect(staffMarkup).toContain('type="file"');

    const fanMarkup = renderToStaticMarkup(
      <DraftAssetUploadPanel
        manifest={draftManifest}
        auth={{ backendRole: 'FAN', backendSyncStatus: 'authenticated' }}
        onUploadAsset={async () => {}}
      />,
    );
    expect(fanMarkup).not.toContain('Upload GLB/GLTF Asset');
    expect(fanMarkup).toContain('Asset upload restricted to STAFF and COMMAND_ADMIN roles.');

    const publishedManifest = makeManifest({
      provenanceStatus: 'PUBLISHED',
      active: true,
      activeAssetId: 'asset-1',
      activeAsset: makeAsset({ integrityStatus: 'VERIFIED_INTEGRITY' }),
    });
    const adminOnPublishedMarkup = renderToStaticMarkup(
      <DraftAssetUploadPanel
        manifest={publishedManifest}
        auth={{ backendRole: 'COMMAND_ADMIN', backendSyncStatus: 'authenticated' }}
        onUploadAsset={async () => {}}
      />,
    );
    expect(adminOnPublishedMarkup).not.toContain('type="file"');
    expect(adminOnPublishedMarkup).toContain('Manifest is immutable in PUBLISHED state');
    expect(adminOnPublishedMarkup).toContain('VERIFIED_INTEGRITY');
    expect(adminOnPublishedMarkup).toContain(SAMPLE_SHA256);
  });

  it('renders upload progress, replace confirmation guard, server errors, and validation warnings', () => {
    const manifestWithAsset = makeManifest({
      activeAssetId: 'asset-1',
      activeAsset: makeAsset(),
    });
    const uploadingMarkup = renderToStaticMarkup(
      <DraftAssetUploadPanel
        manifest={manifestWithAsset}
        auth={{ backendRole: 'STAFF', backendSyncStatus: 'authenticated' }}
        isUploadPending
        uploadProgress={65}
        uploadError={new SpringApiError({ status: 422, code: 'VALIDATION_ERROR', message: 'Invalid glTF header' })}
        onUploadAsset={async () => {}}
        onValidateStoredAsset={() => {}}
      />,
    );

    expect(uploadingMarkup).toContain('role="progressbar"');
    expect(uploadingMarkup).toContain('65%');
    expect(uploadingMarkup).toContain('Replace stored draft asset');
    expect(uploadingMarkup).toContain('Validate Stored Asset Integrity');
    expect(uploadingMarkup).toContain('Invalid glTF header');

    const detailsMarkup = renderToStaticMarkup(
      <ManifestDetailsPanel
        stadium={STADIUM}
        levels={LEVELS}
        manifest={manifestWithAsset}
        auth={{ backendRole: 'STAFF', backendSyncStatus: 'authenticated' }}
        latestValidationResult={{
          modelId: manifestWithAsset.id,
          valid: true,
          validationStatus: 'VALIDATED',
          provenanceStatus: 'DRAFT',
          errors: [],
          warnings: ['Asset is valid glTF JSON with embedded external URI notice.'],
          validatedAt: '2026-12-09T10:05:00Z',
          note: 'Technical validation passed cleanly.',
        }}
        isActionPending={false}
        onEditDraft={() => {}}
        onValidate={() => {}}
        onRequestTransition={() => {}}
        onOpenDigitalTwinViewer={() => {}}
      />,
    );

    expect(detailsMarkup).toContain('Technical Validation Warnings');
    expect(detailsMarkup).toContain('embedded external URI notice');
    expect(detailsMarkup).toContain('surveyed-shell.glb');
  });

  it('locks authoritative asset URL/checksum/format when editing a draft with an attached asset', () => {
    const attached = makeManifest({
      activeAssetId: 'asset-1',
      activeAsset: makeAsset(),
    });

    const modalMarkup = renderToStaticMarkup(
      <RegisterManifestModal
        isOpen
        stadium={STADIUM}
        levels={LEVELS}
        coordinateReference={null}
        editingManifest={attached}
        isSubmitting={false}
        serverError={null}
        onClose={() => {}}
        onSubmitRegister={async () => {}}
        onSubmitUpdate={async () => {}}
      />,
    );

    expect(modalMarkup).toContain('Locked to controlled delivery path by attached binary asset.');
    expect(modalMarkup).toContain('Authoritative SHA-256 and byte size are computed server-side');

    const formValues = createInitialGovernanceFormValues(attached);
    const result = validateUpdateModelForm(formValues, { hasStoredAsset: true });
    expect(result.valid).toBe(true);
    if (result.valid) {
      expect(result.command.assetUrl).toBeUndefined();
      expect(result.command.checksumSha256).toBeUndefined();
      expect(result.command.assetFormat).toBeUndefined();
      expect(result.command.assetSizeBytes).toBeUndefined();
      expect(result.command.modelName).toBe('Candidate Shell');
    }
  });

  it('rejects FAN uploads client-side before network call and keeps draft cache isolated from public discovery', async () => {
    const file = new File([new Uint8Array([1, 2, 3])], 'test.glb', {
      type: 'model/gltf-binary',
    });

    await expect(
      uploadVenue3DModelAsset(
        STADIUM.id,
        'model-1',
        file,
        { backendRole: 'FAN', isAuthenticated: true },
      ),
    ).rejects.toMatchObject({ status: 403 });

    const queryClient = new QueryClient();
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');
    await invalidate3DModelQueriesForStadium(queryClient, STADIUM.id, {
      includePublicDiscovery: false,
    });

    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: venueKeys.model3DHistory(STADIUM.id),
    });
    expect(invalidateSpy).not.toHaveBeenCalledWith({
      queryKey: venueKeys.model3DRoot(STADIUM.id),
    });
  });

  it('resolves approved public and operator delivery URLs without allowing unsafe remote origins', () => {
    const relPublic = `/api/v1/stadiums/${STADIUM.id}/3d-models/published/versions/1.0.0/asset.glb`;

    expect(
      resolveDigitalTwinAssetDeliveryUrl(relPublic, {
        springApiBaseUrlOverride: 'http://localhost:8080/api/v1',
        windowOriginOverride: 'http://localhost:5173',
      }),
    ).toBe(`http://localhost:8080${relPublic}`);

    expect(
      resolveDigitalTwinAssetDeliveryUrl(relPublic, {
        stadiumId: STADIUM.id,
        operatorModelId: 'model-99',
        isOperatorPreview: true,
        springApiBaseUrlOverride: 'http://localhost:8080/api/v1',
        windowOriginOverride: 'http://localhost:5173',
      }),
    ).toBe(
      `http://localhost:8080/api/v1/stadiums/${STADIUM.id}/3d-models/model-99/asset.glb`,
    );

    expect(
      resolveDigitalTwinAssetDeliveryUrl('http://evil.example.com/shell.glb'),
    ).toBeNull();
  });

  it('verifies downloaded asset bytes against manifest SHA-256 and blocks withdrawn/draft manifests publicly', async () => {
    const payload = new TextEncoder().encode('hello world').buffer;
    const validCheck = await verifyArrayBufferSha256(payload, SAMPLE_SHA256);
    expect(validCheck.valid).toBe(true);
    expect(validCheck.actualSha256).toBe(SAMPLE_SHA256);

    const corruptedCheck = await verifyArrayBufferSha256(
      new TextEncoder().encode('tampered').buffer,
      SAMPLE_SHA256,
    );
    expect(corruptedCheck.valid).toBe(false);

    const withdrawnResult = validateDigitalTwinAsset({
      readiness3D: null,
      backendManifest: makeManifest({
        provenanceStatus: 'PUBLISHED',
        active: false,
        withdrawn: true,
      }),
    });
    expect(withdrawnResult.canRenderCanvas).toBe(false);
    expect(withdrawnResult.status).toBe('unverified_blocked');
  });
});
