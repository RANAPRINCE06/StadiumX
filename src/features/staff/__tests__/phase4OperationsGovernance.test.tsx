import type { ReactNode } from 'react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import type {
  Alert,
  BackendSyncStatus,
  BackendUserRole,
  Seat,
  StadiumEvent,
  UserProfile,
  UserRole,
} from '@/shared/types';
import type { VenueExplorerContext, StadiumDto } from '@/shared/types/venue';
import type { OnboardingPackageReviewDetailDto } from '@/features/onboarding/types/onboarding';

const mockAppState: {
  currentScreen: string;
  user: UserProfile | null;
  activeRole: UserRole;
  backendRole: BackendUserRole | null;
  backendSyncStatus: BackendSyncStatus;
  backendSyncError: string | null;
  venueExplorerContext: VenueExplorerContext | null;
  toasts: never[];
  setCurrentScreen: ReturnType<typeof vi.fn>;
  setVenueExplorerContext: ReturnType<typeof vi.fn>;
  setNavigationContext: ReturnType<typeof vi.fn>;
  triggerSimulatedAlert: ReturnType<typeof vi.fn>;
  addToast: ReturnType<typeof vi.fn>;
} = {
  currentScreen: 'zenith',
  user: {
    uid: 'uid-admin-1',
    email: 'command@stadiumx.com',
    displayName: 'Command Lead',
    role: 'admin',
  },
  activeRole: 'admin',
  backendRole: 'COMMAND_ADMIN',
  backendSyncStatus: 'authenticated',
  backendSyncError: null,
  venueExplorerContext: {
    stadiumId: 'std-nms-1',
    stadiumCode: 'NMS-AHM',
    sourceScreen: 'direct',
    requestedAt: 1000,
  },
  toasts: [],
  setCurrentScreen: vi.fn(),
  setVenueExplorerContext: vi.fn(),
  setNavigationContext: vi.fn(),
  triggerSimulatedAlert: vi.fn(),
  addToast: vi.fn(),
};

vi.mock('@/shared/store/useAppStore', () => ({
  useAppStore: (selector?: (s: typeof mockAppState) => unknown) =>
    selector ? selector(mockAppState) : mockAppState,
}));

vi.mock('@/lib/db', () => ({
  subscribeToOrders: vi.fn((_uid: string, cb: (orders: never[]) => void) => {
    cb([]);
    return () => {};
  }),
  subscribeToAlerts: vi.fn((cb: (alerts: Alert[]) => void) => {
    cb([
      {
        id: 'alert-phase4-1',
        title: 'Gate North Scanner Sync',
        message: 'Verify turnstile lane B connectivity.',
        priority: 'high',
        status: 'active',
      },
    ]);
    return () => {};
  }),
  createAlert: vi.fn(),
}));

import ZenithCommand from '@/screens/ZenithCommand';
import GateScanner from '@/features/staff/GateScanner';
import EventScheduler from '@/features/admin/EventScheduler';
import ModelGovernance from '@/screens/ModelGovernance';
import DataOnboarding from '@/screens/DataOnboarding';
import SpatialReviewWorkspace from '@/screens/SpatialReviewWorkspace';
import CheckoutModal from '@/features/booking/CheckoutModal';
import { OperationsSubNav } from '@/features/staff/OperationsSubNav';
import { venueKeys } from '@/features/venues/venueKeys';
import * as venueHooks from '@/features/venues/hooks/useVenueExplorer';
import * as navHooks from '@/features/navigation/hooks/useNavigationData';
import * as dtHooks from '@/features/digital-twin/hooks/useDigitalTwinManifest';

const NMS_STADIUM: StadiumDto = {
  id: 'std-nms-1',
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

const DEMO_EVENT: StadiumEvent = {
  id: 'evt-nms-test',
  title: 'Ahmedabad T20 Qualifier (Sample)',
  description: 'Sample cricket event fixture.',
  venueId: 'modi',
  venueName: 'Narendra Modi Stadium',
  location: 'Ahmedabad, India',
  date: '2026-06-15',
  time: '19:30',
  status: 'scheduled',
  ticketPriceMin: 50,
  imageUrl: '',
  capacityMax: 132000,
  capacityCurrent: 0,
};

const DEMO_SEATS: Seat[] = [
  {
    id: 'seat-e-101',
    eventId: 'evt-nms-test',
    section: 'East Stand Lower',
    row: 'E',
    seatNumber: 'E-101',
    price: 75,
    status: 'reserved',
    tier: 'VIP',
  },
];

function renderWithQuery(ui: ReactNode, client = new QueryClient({ defaultOptions: { queries: { retry: false } } })) {
  return renderToStaticMarkup(
    <QueryClientProvider client={client}>{ui}</QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.restoreAllMocks();
  mockAppState.backendRole = 'COMMAND_ADMIN';
  mockAppState.backendSyncStatus = 'authenticated';
  mockAppState.backendSyncError = null;

  vi.spyOn(venueHooks, 'useVenueStadiums').mockReturnValue({
    data: [NMS_STADIUM],
    isLoading: false,
    isError: false,
    error: null,
  } as unknown as ReturnType<typeof venueHooks.useVenueStadiums>);

  vi.spyOn(venueHooks, 'useVenueLevels').mockReturnValue({
    data: [],
    isLoading: false,
    error: null,
  } as unknown as ReturnType<typeof venueHooks.useVenueLevels>);

  vi.spyOn(venueHooks, 'useVenueCoordinateReference').mockReturnValue({
    data: null,
    isLoading: false,
    error: null,
  } as unknown as ReturnType<typeof venueHooks.useVenueCoordinateReference>);

  vi.spyOn(navHooks, 'useStadiumStructure').mockReturnValue({
    levels: [],
    gates: [],
    facilities: [],
    sections: [],
    isLoading: false,
    isPending: false,
    isError: false,
    error: null,
  } as unknown as ReturnType<typeof navHooks.useStadiumStructure>);

  vi.spyOn(dtHooks, 'usePublishedDigitalTwinManifest').mockReturnValue({
    data: null,
    isLoading: false,
    error: null,
    refetch: vi.fn(),
  } as unknown as ReturnType<typeof dtHooks.usePublishedDigitalTwinManifest>);

  vi.spyOn(dtHooks, 'useDigitalTwinModelHistory').mockReturnValue({
    data: [],
    isLoading: false,
    error: null,
    refetch: vi.fn(),
  } as unknown as ReturnType<typeof dtHooks.useDigitalTwinModelHistory>);
});

describe('Phase 4 — Stadium Operations & Spatial Governance UI Transformation', () => {
  it('renders OperationsSubNav with active suite indicator and stadium chip', () => {
    const html = renderToStaticMarkup(
      <OperationsSubNav activeScreen="zenith" selectedStadium={NMS_STADIUM} />,
    );
    expect(html).toContain('Operations Suite:');
    expect(html).toContain('NMS-AHM');
    expect(html).toContain('Ahmedabad');
    expect(html).toContain('3D Model Governance');
  });

  it('enforces RBAC on ZenithCommand, GateScanner, and EventScheduler while preserving Phase 4 design system headings', () => {
    const fanZenith = renderWithQuery(
      <ZenithCommand authOverride={{ backendRole: 'FAN', backendSyncStatus: 'authenticated' }} />,
    );
    expect(fanZenith).toContain('Staff Command Center — Access Restricted');

    // Phase 8 grants INCIDENT_RESPONDER operational access to Matchday Operations Center
    const responderZenith = renderWithQuery(
      <ZenithCommand authOverride={{ backendRole: 'INCIDENT_RESPONDER', backendSyncStatus: 'authenticated' }} />,
    );
    expect(responderZenith).toContain('Stadium Operations Command');

    const fanScheduler = renderWithQuery(
      <EventScheduler authOverride={{ backendRole: 'FAN', backendSyncStatus: 'authenticated' }} />,
    );
    expect(fanScheduler).toContain('Event Scheduler — Access Restricted');

    const adminZenith = renderWithQuery(
      <ZenithCommand authOverride={{ backendRole: 'COMMAND_ADMIN', backendSyncStatus: 'authenticated' }} />,
    );
    expect(adminZenith).toContain('Stadium Operations Command');
    expect(adminZenith).toContain('Verified Venue Readiness');

    const staffScanner = renderWithQuery(
      <GateScanner authOverride={{ backendRole: 'STAFF', backendSyncStatus: 'authenticated' }} />,
    );
    expect(staffScanner).toContain('Staff Gate Validation Terminal');
    expect(staffScanner).toContain('/api/v1/ticketing/gate/validate');

    const staffScheduler = renderWithQuery(
      <EventScheduler authOverride={{ backendRole: 'STAFF', backendSyncStatus: 'authenticated' }} />,
    );
    expect(staffScheduler).toContain('Event &amp; Match Scheduling');
    expect(staffScheduler).toContain('Local Session Preview (No Scheduling Backend Endpoint)');
  });

  it('renders ModelGovernance and DataOnboarding with strict safety and provenance disclosures', () => {
    const govDenied = renderWithQuery(
      <ModelGovernance authOverride={{ backendRole: 'INCIDENT_RESPONDER', backendSyncStatus: 'authenticated' }} />,
    );
    expect(govDenied).toContain('3D Model Governance — Access Restricted');

    const govAdmin = renderWithQuery(
      <ModelGovernance authOverride={{ backendRole: 'COMMAND_ADMIN', backendSyncStatus: 'authenticated' }} />,
    );
    expect(govAdmin).toContain('3D Model Manifest Governance Dashboard');
    expect(govAdmin).toContain('Register Draft');
    expect(govAdmin).toContain('Technical validation never auto-promotes provenance');

    const onboardingStaff = renderWithQuery(
      <DataOnboarding authOverride={{ backendRole: 'STAFF', backendSyncStatus: 'authenticated' }} />,
    );
    expect(onboardingStaff).toContain('Stadium Data Onboarding &amp; Ticketing Boundary');
    expect(onboardingStaff).toContain('Dry-Run Validate (Non-Persistent)');
    expect(onboardingStaff).toContain('PREVIEW-*');
  });

  it('renders SpatialReviewWorkspace preloaded review package and COMMAND_ADMIN governance gate', () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const pkgId = 'pkg-phase4-1';
    const detail: OnboardingPackageReviewDetailDto = {
      packageSummary: {
        id: pkgId,
        stadiumId: NMS_STADIUM.id,
        packageName: 'Phase 4 Stand Geometry',
        packageVersion: '2.0.0',
        sourceAttribution: 'Verified CAD Survey',
        evidenceMetadata: '{}',
        coordinateReferenceSystem: 'EPSG:4326',
        dryRun: false,
        status: 'PENDING_VERIFICATION',
        provenanceStatus: 'PENDING_VERIFICATION',
        totalRecords: 1,
        validRecords: 1,
        errorCount: 0,
        warningCount: 0,
        issues: [],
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
      stadiumCode: NMS_STADIUM.code,
      stadiumName: NMS_STADIUM.name,
      authoritativeBoundaryEvaluated: false,
      boundaryNotice: 'Estimated reference boundary kept separate.',
      submittedPackage: null,
      qualityIssues: [],
      comparisonItems: [],
      comparisonCounts: {},
      spatialFeatures: [],
      reviewHistory: [],
    };

    qc.setQueryData(venueKeys.stadiums(), [NMS_STADIUM]);
    qc.setQueryData(venueKeys.onboardingPackages(NMS_STADIUM.id), [detail.packageSummary]);
    qc.setQueryData(venueKeys.onboardingPackageReview(pkgId), detail);

    const html = renderWithQuery(
      <SpatialReviewWorkspace
        authOverride={{ backendRole: 'COMMAND_ADMIN', backendSyncStatus: 'authenticated' }}
        initialPackageId={pkgId}
      />,
      qc,
    );
    expect(html).toContain('Spatial Quality Inspection &amp; Pre-Publication Review');
    expect(html).toContain('Phase 4 Stand Geometry');
    expect(html).toContain('Record Auditable Review');
    expect(html).toContain('COMMAND_ADMIN Governance Gate');
  });

  it('renders CheckoutModal inside DialogPanel with server-authoritative official inventory disclosure', () => {
    const html = renderToStaticMarkup(
      <CheckoutModal
        event={DEMO_EVENT}
        seats={DEMO_SEATS}
        onClose={() => undefined}
        onSuccess={() => undefined}
      />,
    );
    expect(html).toContain('role="dialog"');
    expect(html).toContain('Server-Authoritative Pricing &amp; Issuance');
    expect(html).toContain('Verified Official Inventory Required');
    expect(html).toContain('E-101');
    expect(html).toContain('$75.00');
  });
});
