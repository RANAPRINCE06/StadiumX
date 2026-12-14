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
  it('renders Home centered on 3D Digital Twin experience with real NMS-AHM data and explicit ESTIMATED disclosure', () => {
    const client = new QueryClient();
    client.setQueryData(venueKeys.stadiums(), [NMS_STADIUM]);
    client.setQueryData(venueKeys.published3DModel(NMS_STADIUM.id, null), null);

    const html = renderWithQuery(<Home setCurrentScreen={vi.fn()} />, client);

    expect(html).toContain('Beyond the Stadium. Into the Experience.');
    expect(html).toContain('Welcome back,');
    expect(html).toContain('Fan One');
    expect(html).toContain('Enter 3D Stadium Experience');
    expect(html).toContain('Interactive 3D Stadium &amp; Seat View');
    expect(html).toContain('Narendra Modi Stadium');
    expect(html).toContain('NMS-AHM');
    expect(html).toContain('132,000');
    expect(html).toContain('Not Yet Published');
    expect(html).toContain('Approximate Visual Reference (ESTIMATED)');
    expect(html).toContain('Indoor Wayfinding');
    expect(html).toContain('Ticket Pass &amp; Seat Stand Link');
    expect(html).not.toContain('142,890');
    expect(html).not.toContain('lh3.googleusercontent.com');
    expect(html).not.toContain('Operations &amp; Spatial Governance');
  });

  it('shows honest backend unavailability when stadium catalog query errors while keeping NMS-AHM ESTIMATED preview accessible', () => {
    vi.spyOn(venueHooks, 'useVenueStadiums').mockReturnValue({
      data: undefined,
      isLoading: false,
      refetch: vi.fn(),
      error: new Error('Connection refused'),
    } as unknown as ReturnType<typeof venueHooks.useVenueStadiums>);

    const client = new QueryClient();
    const html = renderWithQuery(<Home setCurrentScreen={vi.fn()} />, client);

    expect(html).toContain('Stadium Catalog Service Offline');
    expect(html).toContain('Launch Reference 3D Model (ESTIMATED)');
    expect(html).not.toContain('142,890');
  });

  it('shows Operations & Spatial Governance strictly according to authoritative backendRole', () => {
    // Stale UI activeRole must NOT bypass backend FAN restriction
    mockAppState.activeRole = 'admin';
    mockAppState.backendRole = 'FAN';
    mockAppState.backendSyncStatus = 'authenticated';

    const fanClient = new QueryClient();
    fanClient.setQueryData(venueKeys.stadiums(), [NMS_STADIUM]);
    fanClient.setQueryData(venueKeys.published3DModel(NMS_STADIUM.id, null), null);

    const fanHtml = renderWithQuery(<Home setCurrentScreen={vi.fn()} />, fanClient);
    expect(fanHtml).not.toContain('Operations &amp; Spatial Governance');

    // INCIDENT_RESPONDER sees Staff Command Center only (no governance/onboarding)
    mockAppState.backendRole = 'INCIDENT_RESPONDER';
    const responderHtml = renderWithQuery(<Home setCurrentScreen={vi.fn()} />, fanClient);
    expect(responderHtml).toContain('Operations &amp; Spatial Governance');
    expect(responderHtml).toContain('Staff Command Center');
    expect(responderHtml).not.toContain('3D Model Governance');
    expect(responderHtml).not.toContain('Data Onboarding');

    // COMMAND_ADMIN sees full Operations & Spatial Governance
    mockAppState.activeRole = 'admin';
    mockAppState.backendRole = 'COMMAND_ADMIN';
    const adminHtml = renderWithQuery(<Home setCurrentScreen={vi.fn()} />, fanClient);
    expect(adminHtml).toContain('COMMAND_ADMIN');
    expect(adminHtml).toContain('Operations &amp; Spatial Governance');
    expect(adminHtml).toContain('3D Model Governance');
    expect(adminHtml).toContain('Staff Command Center');
    expect(adminHtml).toContain('Gate QR Scanner');
    expect(adminHtml).toContain('Data Onboarding');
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

    const fanItems = getVisibleSidebarItems('user', 'FAN', 'authenticated').map((i) => i.id);
    expect(fanItems).toEqual(
      expect.arrayContaining(['home', 'map', 'venues', 'nav', 'events', 'tickets', 'canteen', 'live', 'support']),
    );
    expect(fanItems).not.toContain('zenith');
    expect(fanItems).not.toContain('model-governance');

    const responderItems = getVisibleSidebarItems('user', 'INCIDENT_RESPONDER', 'authenticated').map((i) => i.id);
    expect(responderItems).toContain('zenith');
    expect(responderItems).not.toContain('model-governance');
    expect(responderItems).not.toContain('onboarding');
  });
});
