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

describe('StadiumX Phase 1 — 3D-First Fan Home & Role-Aware Shell', () => {
  it('renders clean Home hero, 3 direct action cards, status line, and non-bookable disclaimer', () => {
    const client = new QueryClient();
    client.setQueryData(venueKeys.stadiums(), [NMS_STADIUM]);
    client.setQueryData(venueKeys.published3DModel(NMS_STADIUM.id, null), null);

    const html = renderWithQuery(<Home setCurrentScreen={vi.fn()} />, client);

    expect(html).toContain('Welcome back, Fan One');
    expect(html).toContain('Explore 3D Stadium');
    expect(html).toContain('Browse Matches');
    expect(html).toContain('My Tickets');
    expect(html).toContain('Featured 3D Stadiums');
    expect(html).toContain('Narendra Modi Stadium');
    expect(html).toContain('Eden Gardens');
    expect(html).toContain('Wankhede Stadium');
    expect(html).toContain('M. Chinnaswamy Stadium');
    expect(html).toContain('HPCA Cricket Stadium');
    expect(html).toContain('Estimated 3D model / seat preview — NOT official bookable inventory');
    expect(html).not.toContain('Operations &amp; Spatial Governance');
    expect(html).not.toContain('142,890');
  });

  it('shows honest offline status line when stadium catalog query errors while keeping 3D preview entry', () => {
    vi.spyOn(venueHooks, 'useVenueStadiums').mockReturnValue({
      data: undefined,
      isLoading: false,
      refetch: vi.fn(),
      error: new Error('Connection refused'),
    } as unknown as ReturnType<typeof venueHooks.useVenueStadiums>);

    const client = new QueryClient();
    const html = renderWithQuery(<Home setCurrentScreen={vi.fn()} />, client);

    expect(html).toContain('Live venue catalog offline');
    expect(html).toContain('Explore 3D Stadium');
    expect(html).not.toContain('142,890');
  });

  it('keeps enterprise/operations cards off the fan Home canvas across all roles', () => {
    const fanClient = new QueryClient();
    fanClient.setQueryData(venueKeys.stadiums(), [NMS_STADIUM]);
    fanClient.setQueryData(venueKeys.published3DModel(NMS_STADIUM.id, null), null);

    mockAppState.activeRole = 'admin';
    mockAppState.backendRole = 'COMMAND_ADMIN';
    const adminHtml = renderWithQuery(<Home setCurrentScreen={vi.fn()} />, fanClient);
    expect(adminHtml).not.toContain('Operations &amp; Spatial Governance');
    expect(adminHtml).not.toContain('Data Onboarding');
    expect(adminHtml).toContain('Explore 3D Stadium');
    expect(adminHtml).toContain('Browse Matches');
    expect(adminHtml).toContain('My Tickets');
  });

  it('wraps Home inside the simplified Layout shell with 5 fan links and role boundaries', () => {
    const html = renderToStaticMarkup(
      <Layout>
        <div>Home Workspace</div>
      </Layout>,
    );

    expect(html).toContain('aria-label="Primary navigation"');
    expect(html).toContain('aria-label="Mobile navigation"');
    expect(html).not.toContain('aria-label="Staff"');
    expect(html).toContain('Home');
    expect(html).toContain('Explore 3D');
    expect(html).toContain('Matches');
    expect(html).toContain('Tickets');
    expect(html).toContain('Navigate');
    expect(html).toContain('Home Workspace');

    const fanItems = getVisibleSidebarItems('user', 'FAN', 'authenticated').map((i) => i.id);
    expect(fanItems).toEqual(
      expect.arrayContaining(['home', 'venues', 'events', 'tickets', 'nav', 'profile', 'support']),
    );
    expect(fanItems).not.toContain('zenith');
    expect(fanItems).not.toContain('model-governance');

    const responderItems = getVisibleSidebarItems('user', 'INCIDENT_RESPONDER', 'authenticated').map((i) => i.id);
    expect(responderItems).toContain('zenith');
    expect(responderItems).not.toContain('model-governance');
    expect(responderItems).not.toContain('onboarding');
    expect(NAV_GROUP_LABELS.operations).toBe('Staff');
  });
});
