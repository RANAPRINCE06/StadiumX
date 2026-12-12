import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it } from 'vitest';
import DataOnboarding from '@/screens/DataOnboarding';
import { DigitalTwinSeatInfoPanel } from '@/features/digital-twin/components/DigitalTwinSeatInfoPanel';
import { assessTicketingReadinessForViewer } from '@/features/onboarding/utils/readinessUtils';
import type { StadiumBookingReadinessDto } from '@/features/onboarding/types/onboarding';
import { useAppStore } from '@/shared/store/useAppStore';

function buildReadiness(
  overrides: Partial<StadiumBookingReadinessDto> = {},
): StadiumBookingReadinessDto {
  return {
    stadiumId: 'std-1',
    stadiumCode: 'NMS-AHM',
    stadiumName: 'Narendra Modi Stadium',
    hasPublishedSpatialGeometry: true,
    verifiedLevelCount: 3,
    verifiedGateCount: 8,
    verifiedSectionCount: 16,
    hasPublished3DModel: true,
    publishedSeatCount: 1200,
    unpublishedSeatCount: null,
    inventoryLive: false,
    checkoutEnabled: false,
    providerCode: 'UNCONFIGURED_DEFAULT',
    providerStatus: 'UNCONFIGURED',
    availabilityTimestamp: null,
    freshnessTtlSeconds: 0,
    visualPreviewNotice: 'Preview seats are approximate references only.',
    readinessMessage: 'Provider not configured.',
    ...overrides,
  };
}

describe('Milestone 2.10 Booking Readiness & Onboarding Safety', () => {
  beforeEach(() => {
    useAppStore.setState({
      backendRole: 'FAN',
      backendSyncStatus: 'authenticated',
    });
  });

  it('never authorizes checkout on ESTIMATED preview models even if backend readiness flags exist', () => {
    const assessment = assessTicketingReadinessForViewer({
      stadiumCode: 'NMS-AHM',
      modelProvenanceStatus: 'ESTIMATED',
      readiness: buildReadiness({
        checkoutEnabled: true,
        providerStatus: 'CONNECTED',
        publishedSeatCount: 100,
      }),
    });

    expect(assessment.canProceedToCheckout).toBe(false);
    expect(assessment.status).toBe('inventory_unavailable');
    expect(assessment.provenanceStatus).toBe('ESTIMATED');
  });

  it.each(['UNCONFIGURED', 'UNAVAILABLE', 'TIMEOUT', 'STALE', 'MALFORMED'] as const)(
    'keeps checkout disabled on VERIFIED model when provider status is %s',
    (providerStatus) => {
      const assessment = assessTicketingReadinessForViewer({
        stadiumCode: 'TEST-STD',
        modelProvenanceStatus: 'PUBLISHED',
        readiness: buildReadiness({
          stadiumCode: 'TEST-STD',
          providerStatus,
          checkoutEnabled: false,
        }),
      });

      expect(assessment.canProceedToCheckout).toBe(false);
      expect(assessment.statusLabel).toContain(providerStatus);
    },
  );

  it('unlocks checkout readiness ONLY when model is published, inventory exists, and provider is live CONNECTED', () => {
    const assessment = assessTicketingReadinessForViewer({
      stadiumCode: 'TEST-STD',
      modelProvenanceStatus: 'PUBLISHED',
      readiness: buildReadiness({
        stadiumCode: 'TEST-STD',
        providerCode: 'LIVE_PARTNER',
        providerStatus: 'CONNECTED',
        checkoutEnabled: true,
        inventoryLive: true,
        publishedSeatCount: 500,
      }),
    });

    expect(assessment.canProceedToCheckout).toBe(true);
    expect(assessment.status).toBe('verified_inventory_ready');
  });

  it('renders DigitalTwinSeatInfoPanel checkout permanently locked on unverified NMS-AHM preview', () => {
    const assessment = assessTicketingReadinessForViewer({
      stadiumCode: 'NMS-AHM',
      modelProvenanceStatus: 'ESTIMATED',
      readiness: buildReadiness({
        publishedSeatCount: 0,
        hasPublished3DModel: false,
        hasPublishedSpatialGeometry: false,
      }),
    });

    const html = renderToStaticMarkup(
      <DigitalTwinSeatInfoPanel
        stadiumName="Narendra Modi Stadium"
        stadiumCode="NMS-AHM"
        selectedSectorInfo={null}
        selectedSeat={{
          stadiumCode: 'NMS-AHM',
          stadiumName: 'Narendra Modi Stadium',
          meshName: 'Lower_Seat_Instances',
          instanceId: 42,
          blockName: 'BLOCK_LOWER_E',
          sectorCode: 'EAST',
          sectorLabel: 'East Stand',
          tier: 'LOWER',
          visualRowNumber: 5,
          totalRowsInTier: 14,
          visualSeatIndex: 8,
          visualSeatId: 'PREVIEW-NMS-AHM-L-E-R05-008',
          position3D: { x: 80, y: 5, z: 0 },
          viewingDirectionLabel: 'Looking West across square of wicket',
          estimatedStandNote: 'Estimated reference stand',
          provenanceStatus: 'ESTIMATED',
          isOfficialInventorySeat: false,
        }}
        cameraFocusMode="seat"
        canInspectRepresentativeSeat={true}
        onInspectRepresentativeSeat={() => undefined}
        onEnterSeatPerspective={() => undefined}
        onReturnToSeatMap={() => undefined}
        onReturnToOverview={() => undefined}
        onClearSelection={() => undefined}
        ticketingAssessmentOverride={assessment}
      />,
    );

    expect(html).toContain('PREVIEW-NMS-AHM-L-E-R05-008');
    expect(html).toContain('Official Seat Inventory Not Connected');
    expect(html).toContain('disabled=""');
  });

  it('blocks unauthorized FAN access on DataOnboarding screen', () => {
    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    const html = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <DataOnboarding
          authOverride={{
            backendRole: 'FAN',
            backendSyncStatus: 'authenticated',
          }}
        />
      </QueryClientProvider>,
    );

    expect(html).toContain('onboarding-unauthorized-state');
    expect(html).toContain('Staff or Command Admin Backend Identity Required');
  });

  it('renders onboarding workspace cleanly for STAFF backend identity', () => {
    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    const html = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <DataOnboarding
          authOverride={{
            backendRole: 'STAFF',
            backendSyncStatus: 'authenticated',
          }}
        />
      </QueryClientProvider>,
    );

    expect(html).toContain('Stadium Data Onboarding &amp; Ticketing Boundary');
    expect(html).toContain('Dry-Run Validate (Non-Persistent)');
  });
});
