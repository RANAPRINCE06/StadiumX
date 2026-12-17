import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import type {
  BackendSyncStatus,
  BackendUserRole,
  UserProfile,
  UserRole,
} from '@/shared/types';
import type { StadiumDto } from '@/shared/types/venue';

const mockAppState: {
  currentScreen: string;
  user: UserProfile | null;
  activeRole: UserRole;
  backendRole: BackendUserRole | null;
  backendSyncStatus: BackendSyncStatus;
  backendSyncError: string | null;
  backendUser: null;
  venueExplorerContext: null;
  toasts: never[];
  setCurrentScreen: ReturnType<typeof vi.fn>;
  setVenueExplorerContext: ReturnType<typeof vi.fn>;
  setNavigationContext: ReturnType<typeof vi.fn>;
  clearVenueExplorerContext: ReturnType<typeof vi.fn>;
  removeToast: ReturnType<typeof vi.fn>;
  triggerSimulatedAlert: ReturnType<typeof vi.fn>;
  addToast: ReturnType<typeof vi.fn>;
} = {
  currentScreen: 'home',
  user: {
    uid: 'uid-brand-1',
    email: 'staff@stadiumx.com',
    displayName: 'Brand Auditor',
    role: 'staff',
  },
  activeRole: 'staff',
  backendRole: 'STAFF',
  backendSyncStatus: 'authenticated',
  backendSyncError: null,
  backendUser: null,
  venueExplorerContext: null,
  toasts: [],
  setCurrentScreen: vi.fn(),
  setVenueExplorerContext: vi.fn(),
  setNavigationContext: vi.fn(),
  clearVenueExplorerContext: vi.fn(),
  removeToast: vi.fn(),
  triggerSimulatedAlert: vi.fn(),
  addToast: vi.fn(),
};

vi.mock('@/shared/store/useAppStore', () => ({
  useAppStore: (selector?: (s: typeof mockAppState) => unknown) =>
    selector ? selector(mockAppState) : mockAppState,
}));

vi.mock('@/lib/db', () => ({
  subscribeToOrders: vi.fn(() => () => {}),
  subscribeToAlerts: vi.fn(() => () => {}),
  createAlert: vi.fn(),
}));

import { StadiumXLogo, STADIUMX_LOGO_ASSETS } from './StadiumXLogo';
import Layout from './Layout';
import Login from '@/screens/Login';
import Profile from '@/screens/Profile';
import ZenithCommand from '@/screens/ZenithCommand';
import GateScanner from '@/features/staff/GateScanner';
import { DigitalTwinEmptyState } from '@/features/digital-twin/components/DigitalTwinEmptyState';
import { DigitalTwinLoadingState } from '@/features/digital-twin/components/DigitalTwinLoadingState';
import { buildDigitalTwinSpatialFrameSummary } from '@/features/digital-twin/utils/digitalTwinCoordinates';
import { validateDigitalTwinAsset } from '@/features/digital-twin/utils/digitalTwinModelValidation';

const SAMPLE_STADIUM: StadiumDto = {
  id: '018f0000-0000-7000-8000-000000000001',
  code: 'NMS-AHM',
  slug: 'narendra-modi-stadium-ahmedabad',
  name: 'Narendra Modi Stadium',
  description: 'Motera cricket stadium.',
  city: 'Ahmedabad',
  state: 'Gujarat',
  country: 'India',
  address: 'Motera, Ahmedabad',
  timezone: 'Asia/Kolkata',
  status: 'ACTIVE',
  totalCapacity: 132000,
  latitude: 23.0917,
  longitude: 72.5975,
  model3dManifestUrl: null,
  model3dDracoVersion: null,
  createdAt: '2026-12-01T00:00:00Z',
};

describe('Global StadiumX Branding & Logo Component', () => {
  beforeEach(() => {
    mockAppState.backendRole = 'STAFF';
    mockAppState.backendSyncStatus = 'authenticated';
  });

  it('renders full, compact, and icon StadiumXLogo variants with object-contain and clean alt handling', () => {
    const fullHtml = renderToStaticMarkup(
      <StadiumXLogo variant="full" size="lg" showWordmark={false} />,
    );
    expect(fullHtml).toContain(STADIUMX_LOGO_ASSETS.full);
    expect(fullHtml).toContain('object-contain');
    expect(fullHtml).toContain('alt="StadiumX 3D Digital Stadium Logo"');

    const compactHtml = renderToStaticMarkup(
      <StadiumXLogo variant="compact" size="sm" subtitle="SMART STADIUM ENGINE" />,
    );
    expect(compactHtml).toContain(STADIUMX_LOGO_ASSETS.mark);
    expect(compactHtml).toContain('STADIUM');
    expect(compactHtml).toContain('SMART STADIUM ENGINE');

    const iconHtml = renderToStaticMarkup(
      <StadiumXLogo variant="icon" size="md" decorative />,
    );
    expect(iconHtml).toContain(STADIUMX_LOGO_ASSETS.mark);
    expect(iconHtml).toContain('aria-hidden="true"');
  });

  it('integrates StadiumXLogo across Layout shell, Login screen, Profile, Digital Twin, and Staff screens', () => {
    const qc = new QueryClient();

    const layoutHtml = renderToStaticMarkup(
      <Layout>
        <div>Body</div>
      </Layout>,
    );
    expect(layoutHtml).not.toContain(STADIUMX_LOGO_ASSETS.full);
    expect(layoutHtml).toContain(STADIUMX_LOGO_ASSETS.mark);

    const loginHtml = renderToStaticMarkup(<Login onLogin={vi.fn()} />);
    expect(loginHtml).toContain(STADIUMX_LOGO_ASSETS.full);
    expect(loginHtml).toContain(STADIUMX_LOGO_ASSETS.mark);
    expect(loginHtml).not.toContain('lh3.googleusercontent.com');

    const profileHtml = renderToStaticMarkup(<Profile onLogout={vi.fn()} />);
    expect(profileHtml).toContain(STADIUMX_LOGO_ASSETS.mark);

    const dtLoadingHtml = renderToStaticMarkup(<DigitalTwinLoadingState />);
    expect(dtLoadingHtml).toContain(STADIUMX_LOGO_ASSETS.mark);

    const dtEmptyHtml = renderToStaticMarkup(
      <DigitalTwinEmptyState
        stadium={SAMPLE_STADIUM}
        validation={validateDigitalTwinAsset({
          readiness3D: null,
          backendManifest: null,
        })}
        spatialFrame={buildDigitalTwinSpatialFrameSummary({
          readiness3D: null,
          coordinateReferenceState: null,
        })}
        webglSupported={true}
      />,
    );
    expect(dtEmptyHtml).toContain(STADIUMX_LOGO_ASSETS.mark);

    const zenithHtml = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <ZenithCommand />
      </QueryClientProvider>,
    );
    expect(zenithHtml).toContain(STADIUMX_LOGO_ASSETS.mark);

    const scannerHtml = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <GateScanner />
      </QueryClientProvider>,
    );
    expect(scannerHtml).toContain(STADIUMX_LOGO_ASSETS.mark);
  });
});
