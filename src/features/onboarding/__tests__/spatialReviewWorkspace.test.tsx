import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import SpatialReviewWorkspace from '@/screens/SpatialReviewWorkspace';
import { SpatialReviewCanvas } from '@/features/onboarding/components/SpatialReviewCanvas';
import {
  buildSpatialReviewPlot,
  clampFloorplanViewport,
  computeZoomedViewBox,
  getReviewFeatureVisualStyle,
} from '@/features/onboarding/utils/spatialReviewGeometry';
import type {
  OnboardingPackageReviewDetailDto,
  SpatialReviewFeatureDto,
} from '@/features/onboarding/types/onboarding';
import { venueKeys } from '@/features/venues/venueKeys';
import type { StadiumDto } from '@/shared/types/venue';

const SAMPLE_STADIUM: StadiumDto = {
  id: 'std-qual-1',
  code: 'NMS-AHM',
  slug: 'nms-ahm',
  name: 'Narendra Modi Stadium',
  description: null,
  city: 'Ahmedabad',
  state: 'Gujarat',
  country: 'India',
  address: null,
  timezone: 'Asia/Kolkata',
  status: 'ACTIVE',
  totalCapacity: 132000,
  latitude: 23.0917,
  longitude: 72.5975,
  model3dManifestUrl: null,
  model3dDracoVersion: null,
  createdAt: '2026-12-14T00:00:00Z',
};

const SAMPLE_FEATURES: SpatialReviewFeatureDto[] = [
  {
    featureId: 'boundary-1',
    entityScope: 'STADIUM_BOUNDARY',
    sourceOrigin: 'STADIUM_BOUNDARY',
    identifier: 'NMS-AHM',
    displayName: 'NMS Estimated Boundary Reference',
    levelIndex: null,
    levelId: null,
    levelName: 'All Levels',
    provenanceStatus: 'ESTIMATED',
    changeType: 'REFERENCE_BOUNDARY',
    longitude: null,
    latitude: null,
    localX: null,
    localY: null,
    localPolygon: [
      [-150, -150],
      [150, -150],
      [150, 150],
      [-150, 150],
      [-150, -150],
    ],
    geographicPolygon: null,
    coordinateFrame: 'SRID_0_LOCAL',
    hasError: false,
    hasWarning: false,
    issueCodes: [],
    metadata: { authoritative: false },
  },
  {
    featureId: 'sub-sec-0',
    entityScope: 'SEATING_SECTION',
    sourceOrigin: 'SUBMITTED_PACKAGE',
    identifier: 'SEC-EAST-1',
    displayName: 'East Stand Lower',
    levelIndex: 1,
    levelId: null,
    levelName: 'Lower Concourse',
    provenanceStatus: 'PENDING_VERIFICATION',
    changeType: 'ADDED',
    longitude: null,
    latitude: null,
    localX: null,
    localY: null,
    localPolygon: [
      [40, -30],
      [90, -30],
      [90, 30],
      [40, 30],
      [40, -30],
    ],
    geographicPolygon: null,
    coordinateFrame: 'SRID_0_LOCAL',
    hasError: false,
    hasWarning: true,
    issueCodes: ['OVERLAPPING_SECTION_GEOMETRY'],
    metadata: { tier: 'LOWER_BOWL', capacity: 800 },
  },
  {
    featureId: 'existing-gate-1',
    entityScope: 'VENUE_GATE',
    sourceOrigin: 'EXISTING_APPROVED',
    identifier: 'GATE-1',
    displayName: 'Gate 1 Verified',
    levelIndex: 1,
    levelId: 'lvl-1',
    levelName: 'Lower Concourse',
    provenanceStatus: 'VERIFIED',
    changeType: 'EXISTING_APPROVED',
    longitude: 72.595,
    latitude: 23.0917,
    localX: -120,
    localY: 0,
    localPolygon: null,
    geographicPolygon: null,
    coordinateFrame: 'SRID_0_LOCAL',
    hasError: false,
    hasWarning: false,
    issueCodes: [],
    metadata: { turnstileCount: 8 },
  },
];

describe('Milestone 2.11 Spatial Data Quality & Review Workspace', () => {
  it('computes SVG review plots, clamps viewport zoom/pan, and distinguishes provenance visuals', () => {
    const plot = buildSpatialReviewPlot(SAMPLE_FEATURES);
    expect(plot.bounds.isEmpty).toBe(false);
    expect(plot.projected).toHaveLength(3);
    expect(plot.usesWgs84DisplayFallback).toBe(false);

    const clamped = clampFloorplanViewport({ zoom: 99, panX: 50000, panY: -50000 }, plot.bounds);
    expect(clamped.zoom).toBeLessThanOrEqual(5);
    expect(clamped.panX).toBeLessThanOrEqual(plot.bounds.width * 0.75);

    const zoomed = computeZoomedViewBox(plot.bounds, { zoom: 2, panX: 0, panY: 0 });
    expect(zoomed.width).toBeLessThan(plot.bounds.width);

    expect(getReviewFeatureVisualStyle(SAMPLE_FEATURES[0]).statusLabel).toContain('NON-AUTHORITATIVE');
    expect(getReviewFeatureVisualStyle(SAMPLE_FEATURES[1]).stroke).toBe('#22d3ee');
    expect(getReviewFeatureVisualStyle(SAMPLE_FEATURES[2]).stroke).toBe('#34d399');
    expect(
      getReviewFeatureVisualStyle({ ...SAMPLE_FEATURES[1], provenanceStatus: 'REJECTED' }).statusLabel,
    ).toBe('REJECTED');
    expect(
      getReviewFeatureVisualStyle({ ...SAMPLE_FEATURES[1], provenanceStatus: 'WITHDRAWN' }).statusLabel,
    ).toBe('WITHDRAWN');
  });

  it('renders SpatialReviewCanvas polygons, point markers, zoom controls, and empty state cleanly', () => {
    const html = renderToStaticMarkup(
      <SpatialReviewCanvas
        features={SAMPLE_FEATURES}
        selectedFeatureId="sub-sec-0"
        onSelectFeature={() => undefined}
        stadiumName="Narendra Modi Stadium"
      />,
    );

    expect(html).toContain('Zoom in spatial review canvas');
    expect(html).toContain('Fit all spatial features to content');
    expect(html).toContain('SEC-EAST-1');
    expect(html).toContain('GATE-1');

    const emptyHtml = renderToStaticMarkup(
      <SpatialReviewCanvas
        features={[]}
        selectedFeatureId={null}
        onSelectFeature={() => undefined}
        stadiumName="Narendra Modi Stadium"
      />,
    );
    expect(emptyHtml).toContain('spatial-review-empty-canvas');
  });

  it('enforces backendRole authorization on SpatialReviewWorkspace', () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    const fanHtml = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <SpatialReviewWorkspace
          authOverride={{ backendRole: 'FAN', backendSyncStatus: 'authenticated' }}
        />
      </QueryClientProvider>,
    );

    expect(fanHtml).toContain('spatial-review-unauthorized-state');
    expect(fanHtml).toContain('Authorized Staff or Command Admin Identity Required');
  });

  it('renders preloaded package review detail, comparison badges, and review actions for STAFF/ADMIN', () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const pkgId = 'pkg-review-1';

    const detail: OnboardingPackageReviewDetailDto = {
      packageSummary: {
        id: pkgId,
        stadiumId: SAMPLE_STADIUM.id,
        packageName: 'North Concourse Survey',
        packageVersion: '1.2.0',
        sourceAttribution: 'Official Survey 2026',
        evidenceMetadata: '{}',
        coordinateReferenceSystem: 'EPSG:4326',
        dryRun: false,
        status: 'PENDING_VERIFICATION',
        provenanceStatus: 'PENDING_VERIFICATION',
        totalRecords: 3,
        validRecords: 3,
        errorCount: 0,
        warningCount: 1,
        issues: [
          {
            issueIndex: 0,
            entityScope: 'SEATING_SECTION',
            identifier: 'SEC-EAST-1',
            errorCode: 'OVERLAPPING_SECTION_GEOMETRY',
            fieldName: 'sections[]',
            message: 'Overlaps nearby stand boundary.',
            severity: 'WARNING',
          },
        ],
        submittedBy: 'staff-1',
        reviewedBy: null,
        reviewedAt: null,
        reviewDecision: null,
        reviewNotes: null,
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
        createdAt: '2026-12-14T00:00:00Z',
        updatedAt: '2026-12-14T00:00:00Z',
      },
      stadiumCode: SAMPLE_STADIUM.code,
      stadiumName: SAMPLE_STADIUM.name,
      authoritativeBoundaryEvaluated: false,
      boundaryNotice: 'Stadium perimeter boundary exists without verified authoritative calibration and was NOT used.',
      submittedPackage: null,
      qualityIssues: [
        {
          issueIndex: 0,
          entityScope: 'SEATING_SECTION',
          identifier: 'SEC-EAST-1',
          errorCode: 'OVERLAPPING_SECTION_GEOMETRY',
          fieldName: 'sections[]',
          message: 'Overlaps nearby stand boundary.',
          severity: 'WARNING',
        },
      ],
      comparisonItems: [
        {
          entityScope: 'SEATING_SECTION',
          identifier: 'SEC-EAST-1',
          displayName: 'East Stand Lower',
          changeType: 'ADDED',
          submittedSummary: 'East Stand Lower (cap=800)',
          existingSummary: null,
          existingProvenanceStatus: null,
          changedFields: ['sectionCode', 'polygon'],
        },
      ],
      comparisonCounts: { ADDED: 1, MODIFIED: 0, CONFLICT: 0, POTENTIAL_REMOVAL: 0, UNCHANGED: 0 },
      spatialFeatures: SAMPLE_FEATURES,
      reviewHistory: [
        {
          id: 'rev-1',
          packageId: pkgId,
          actionType: 'SUBMITTED',
          decision: null,
          previousStatus: 'UNSUBMITTED',
          newStatus: 'PENDING_VERIFICATION',
          actor: 'staff-1',
          actorRole: 'STAFF',
          notes: 'Submitted for review',
          qualityErrorCount: 0,
          qualityWarningCount: 1,
          createdAt: '2026-12-14T00:00:00Z',
        },
      ],
    };

    qc.setQueryData(venueKeys.stadiums(), [SAMPLE_STADIUM]);
    qc.setQueryData(venueKeys.onboardingPackages(SAMPLE_STADIUM.id), [detail.packageSummary]);
    qc.setQueryData(venueKeys.onboardingPackageReview(pkgId), detail);

    const adminHtml = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <SpatialReviewWorkspace
          authOverride={{ backendRole: 'COMMAND_ADMIN', backendSyncStatus: 'authenticated' }}
          initialPackageId={pkgId}
        />
      </QueryClientProvider>,
    );

    expect(adminHtml).toContain('North Concourse Survey');
    expect(adminHtml).toContain('SEC-EAST-1');
    expect(adminHtml).toContain('OVERLAPPING_SECTION_GEOMETRY');
    expect(adminHtml).toContain('Record Auditable Review');
    expect(adminHtml).toContain('COMMAND_ADMIN Governance Gate');
  });
});
