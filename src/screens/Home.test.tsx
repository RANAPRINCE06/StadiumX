import type { ReactNode } from 'react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import type {
  BackendSyncStatus,
  BackendUserRole,
  UserProfile,
  UserRole,
} from '@/shared/types';
import type { StadiumDto } from '@/shared/types/venue';
import { venueKeys } from '@/features/venues/venueKeys';

const mockAppState: {
  currentScreen: string;
  user: UserProfile | null;
  activeRole: UserRole;
  backendRole: BackendUserRole | null;
  backendSyncStatus: BackendSyncStatus;
  backendSyncError: string | null;
  toasts: never[];
  setCurrentScreen: ReturnType<typeof vi.fn>;
  removeToast: ReturnType<typeof vi.fn>;
  triggerSimulatedAlert: ReturnType<typeof vi.fn>;
  setVenueExplorerContext: ReturnType<typeof vi.fn>;
  setNavigationContext: ReturnType<typeof vi.fn>;
} = {
  currentScreen: 'home',
  user: {
    uid: 'uid-fan-1',
    email: 'fan@stadiumx.com',
    displayName: 'Fan One',
    role: 'user',
  },
  activeRole: 'user',
  backendRole: 'FAN',
  backendSyncStatus: 'authenticated',
  backendSyncError: null,
  toasts: [],
  setCurrentScreen: vi.fn(),
  removeToast: vi.fn(),
  triggerSimulatedAlert: vi.fn(),
  setVenueExplorerContext: vi.fn(),
  setNavigationContext: vi.fn(),
};

vi.mock('@/shared/store/useAppStore', () => ({
  useAppStore: (selector?: (s: typeof mockAppState) => unknown) =>
    selector ? selector(mockAppState) : mockAppState,
}));

import * as venueHooks from '@/features/venues/hooks/useVenueExplorer';
import Home from './Home';
import Layout, { getVisibleSidebarItems, NAV_GROUP_LABELS } from '@/components/Layout';

const NMS_STADIUM: StadiumDto = {
  id: '018f0000-0000-7000-8000-000000000001',
  code: 'NMS-AHM',
  slug: 'narendra-modi-stadium-ahmedabad',
  name: 'Narendra Modi Stadium',
  description: 'Cricket stadium in Motera, Ahmedabad.',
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

function renderWithQuery(ui: ReactNode, client: QueryClient) {
  return renderToStaticMarkup(
    <QueryClientProvider client={client}>{ui}</QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.restoreAllMocks();
  mockAppState.currentScreen = 'home';
  mockAppState.user = {
    uid: 'uid-fan-1',
    email: 'fan@stadiumx.com',
    displayName: 'Fan One',
    role: 'user',
  };
  mockAppState.activeRole = 'user';
  mockAppState.backendRole = 'FAN';
  mockAppState.backendSyncStatus = 'authenticated';
  mockAppState.backendSyncError = null;
});

describe('Milestone 2.7 Step 1 — Smart Home Dashboard & Unified App Shell', () => {
  it('renders Home with real NMS-AHM catalog data, unpublished 3D Twin status, and zero fabricated telemetry', () => {
    const client = new QueryClient();
    client.setQueryData(venueKeys.stadiums(), [NMS_STADIUM]);
    client.setQueryData(venueKeys.published3DModel(NMS_STADIUM.id, null), null);

    const html = renderWithQuery(<Home setCurrentScreen={vi.fn()} />, client);

    expect(html).toContain('Welcome back, Fan One');
    expect(html).toContain('Verified Backend Role: FAN');
    expect(html).toContain('Narendra Modi Stadium');
    expect(html).toContain('NMS-AHM');
    expect(html).toContain('132,000');
    expect(html).toContain('Not Yet Published');
    expect(html).toContain('Venue Explorer &amp; 3D Twin');
    expect(html).toContain('Indoor Wayfinding');
    expect(html).toContain('My Tickets &amp; QR Pass');
    expect(html).not.toContain('142,890');
    expect(html).not.toContain('lh3.googleusercontent.com');
    expect(html).not.toContain('Operations &amp; 3D Model Governance Console');
  });

  it('shows honest backend unavailability when stadium catalog query errors', () => {
    vi.spyOn(venueHooks, 'useVenueStadiums').mockReturnValue({
      data: undefined,
      isLoading: false,
      error: new Error('Connection refused'),
    } as ReturnType<typeof venueHooks.useVenueStadiums>);

    const client = new QueryClient();
    const html = renderWithQuery(<Home setCurrentScreen={vi.fn()} />, client);

    expect(html).toContain('Backend Stadium Catalog Unavailable');
    expect(html).not.toContain('142,890');
  });

  it('shows Operations & 3D Model Governance section only for STAFF/COMMAND_ADMIN users', () => {
    mockAppState.activeRole = 'admin';
    mockAppState.backendRole = 'COMMAND_ADMIN';
    mockAppState.backendSyncStatus = 'authenticated';

    const client = new QueryClient();
    client.setQueryData(venueKeys.stadiums(), [NMS_STADIUM]);
    client.setQueryData(venueKeys.published3DModel(NMS_STADIUM.id, null), null);

    const html = renderWithQuery(<Home setCurrentScreen={vi.fn()} />, client);

    expect(html).toContain('Verified Backend Role: COMMAND_ADMIN');
    expect(html).toContain('Operations &amp; 3D Model Governance Console');
    expect(html).toContain('3D Model Governance');
    expect(html).toContain('Staff Command Center');
    expect(html).toContain('Gate QR Scanner');
  });

  it('wraps Home inside the unified Layout shell with grouped navigation and role boundaries', () => {
    const html = renderToStaticMarkup(
      <Layout>
        <div>Home Workspace</div>
      </Layout>,
    );

    expect(html).toContain(NAV_GROUP_LABELS.discover.replace('&', '&amp;'));
    expect(html).toContain(NAV_GROUP_LABELS.matchday);
    expect(html).not.toContain(NAV_GROUP_LABELS.operations.replace('&', '&amp;'));
    expect(html).toContain('Smart Home');
    expect(html).toContain('Help &amp; Support');
    expect(html).toContain('BACKEND: FAN');
    expect(html).toContain('Home Workspace');

    const fanItems = getVisibleSidebarItems('user').map((i) => i.id);
    expect(fanItems).toEqual(
      expect.arrayContaining(['home', 'map', 'venues', 'nav', 'events', 'tickets', 'canteen', 'live', 'support']),
    );
    expect(fanItems).not.toContain('zenith');
    expect(fanItems).not.toContain('model-governance');
  });
});
