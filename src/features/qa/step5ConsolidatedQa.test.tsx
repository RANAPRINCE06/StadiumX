import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import type {
  BackendSyncStatus,
  BackendUserRole,
  SimulatedGlobalAlert,
  UserProfile,
  UserRole,
} from '@/shared/types';
import type { NavigationIntentContext } from '@/shared/types/navigation';
import type { StadiumDto } from '@/shared/types/venue';

const mockAppState: {
  currentScreen: string;
  user: UserProfile | null;
  activeRole: UserRole;
  backendRole: BackendUserRole | null;
  backendSyncStatus: BackendSyncStatus;
  backendSyncError: string | null;
  simulatedAlert: SimulatedGlobalAlert | null;
  navigationContext: NavigationIntentContext | null;
  toasts: never[];
  setCurrentScreen: ReturnType<typeof vi.fn>;
  clearNavigationContext: ReturnType<typeof vi.fn>;
  triggerSimulatedAlert: ReturnType<typeof vi.fn>;
  clearSimulatedAlert: ReturnType<typeof vi.fn>;
  addToast: ReturnType<typeof vi.fn>;
} = {
  currentScreen: 'nav',
  user: {
    uid: 'uid-qa-1',
    email: 'qa@stadiumx.com',
    displayName: 'QA User',
    role: 'user',
  },
  activeRole: 'user',
  backendRole: 'FAN',
  backendSyncStatus: 'authenticated',
  backendSyncError: null,
  simulatedAlert: null,
  navigationContext: null,
  toasts: [],
  setCurrentScreen: vi.fn(),
  clearNavigationContext: vi.fn(),
  triggerSimulatedAlert: vi.fn(),
  clearSimulatedAlert: vi.fn(),
  addToast: vi.fn(),
};

vi.mock('@/shared/store/useAppStore', () => ({
  useAppStore: (selector?: (s: typeof mockAppState) => unknown) =>
    selector ? selector(mockAppState) : mockAppState,
}));

import GlobalAlert from '@/components/GlobalAlert';
import Login from '@/screens/Login';
import EventScheduler from '@/features/admin/EventScheduler';
import NavigationRoute from '@/screens/NavigationRoute';
import * as navHooks from '@/features/navigation/hooks/useNavigationData';

const NMS_STADIUM: StadiumDto = {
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

beforeEach(() => {
  vi.restoreAllMocks();
  mockAppState.activeRole = 'user';
  mockAppState.backendRole = 'FAN';
  mockAppState.backendSyncStatus = 'authenticated';
  mockAppState.simulatedAlert = null;
  mockAppState.navigationContext = null;
});

describe('Milestone 2.7 Step 5 — Accessibility, Reduced Motion & Consolidated QA', () => {
  it('enforces accessible form labels and password toggle aria-label on Login', () => {
    const html = renderToStaticMarkup(<Login onLogin={vi.fn()} />);
    expect(html).toContain('for="login-email"');
    expect(html).toContain('id="login-email"');
    expect(html).toContain('for="login-password"');
    expect(html).toContain('id="login-password"');
    expect(html).toContain('aria-label="Show password"');
  });

  it('renders GlobalAlert with alertdialog ARIA attributes and honest drill simulation labels', () => {
    expect(renderToStaticMarkup(<GlobalAlert />)).toBe('');

    mockAppState.simulatedAlert = {
      id: 'SEC-9082-CRN',
      title: 'UNAUTHORIZED PERIMETER BREACH',
      details: 'Drill details',
      location: 'Gate South',
      time: '12:00 UTC',
    };
    const activeHtml = renderToStaticMarkup(<GlobalAlert />);
    expect(activeHtml).toContain('role="alertdialog"');
    expect(activeHtml).toContain('aria-modal="true"');
    expect(activeHtml).toContain('LOCAL DRILL SIMULATION — NOT A LIVE INCIDENT');
    expect(activeHtml).toContain('Acknowledge Drill');
    expect(activeHtml).toContain('Dismiss Simulation');
  });

  it('restricts EventScheduler strictly using backendRole rather than UI activeRole', () => {
    mockAppState.activeRole = 'admin';
    mockAppState.backendRole = 'FAN';
    const fanHtml = renderToStaticMarkup(<EventScheduler />);
    expect(fanHtml).toContain('Event Scheduler — Access Restricted');
    expect(fanHtml).not.toContain('Schedule New Event');

    const staffHtml = renderToStaticMarkup(
      <EventScheduler
        authOverride={{ backendRole: 'STAFF', backendSyncStatus: 'authenticated' }}
      />,
    );
    expect(staffHtml).toContain('Event &amp; Match Scheduling');
    expect(staffHtml).toContain('Local Session Preview');
  });

  it('supports NavigationRoute return path to Venue Explorer and includes reduced-motion CSS', () => {
    vi.spyOn(navHooks, 'useStadiums').mockReturnValue({
      data: [NMS_STADIUM],
      isLoading: false,
      error: null,
    } as unknown as ReturnType<typeof navHooks.useStadiums>);
    vi.spyOn(navHooks, 'useStadiumStructure').mockReturnValue({
      levels: [],
      gates: [],
      facilities: [],
      sections: [],
      levelsQuery: { isLoading: false, error: null },
      gatesQuery: { isLoading: false, error: null },
      facilitiesQuery: { isLoading: false, error: null },
      sectionsQuery: { isLoading: false, error: null },
      isLoading: false,
      isPending: false,
      isError: false,
      error: null,
    } as unknown as ReturnType<typeof navHooks.useStadiumStructure>);
    vi.spyOn(navHooks, 'useNavigationGraphNodes').mockReturnValue({
      data: [],
      isLoading: false,
      error: null,
    } as unknown as ReturnType<typeof navHooks.useNavigationGraphNodes>);
    vi.spyOn(navHooks, 'useNavigationGraphEdges').mockReturnValue({
      data: [],
      isLoading: false,
      error: null,
    } as unknown as ReturnType<typeof navHooks.useNavigationGraphEdges>);
    vi.spyOn(navHooks, 'useCalculateRoute').mockReturnValue({
      mutate: vi.fn(),
      isPending: false,
    } as unknown as ReturnType<typeof navHooks.useCalculateRoute>);
    vi.spyOn(navHooks, 'usePreviewRoute').mockReturnValue({
      mutate: vi.fn(),
      isPending: false,
    } as unknown as ReturnType<typeof navHooks.usePreviewRoute>);

    const qc = new QueryClient();
    const html = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <NavigationRoute />
      </QueryClientProvider>,
    );
    expect(html).toContain('INDOOR');
    expect(html).toContain('Narendra Modi Stadium (NMS-AHM)');

    const css = readFileSync(resolve(process.cwd(), 'src/index.css'), 'utf8');
    expect(css).toContain('@media (prefers-reduced-motion: reduce)');
  });
});
