import { describe, it, expect, beforeEach, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { UserProfile, UserRole } from '@/shared/types';

const mockStoreState: {
  currentScreen: string;
  user: UserProfile | null;
  activeRole: UserRole;
  toasts: never[];
  setCurrentScreen: ReturnType<typeof vi.fn>;
  removeToast: ReturnType<typeof vi.fn>;
  triggerSimulatedAlert: ReturnType<typeof vi.fn>;
} = {
  currentScreen: 'events',
  user: {
    uid: 'uid-1',
    email: 'fan@stadiumx.com',
    displayName: 'Fan One',
    role: 'user',
  },
  activeRole: 'user',
  toasts: [],
  setCurrentScreen: vi.fn((screen: string) => {
    mockStoreState.currentScreen = screen;
  }),
  removeToast: vi.fn(),
  triggerSimulatedAlert: vi.fn(),
};

vi.mock('@/shared/store/useAppStore', () => ({
  useAppStore: (selector?: (s: typeof mockStoreState) => unknown) =>
    selector ? selector(mockStoreState) : mockStoreState,
}));

import Layout, {
  FAN_NAV_ITEMS,
  STAFF_NAV_ITEMS,
  getVisibleSidebarItems,
  getVisibleStaffItems,
} from './Layout';

describe('Layout navigation shell (5 Fan + role-gated Staff)', () => {
  beforeEach(() => {
    mockStoreState.currentScreen = 'events';
    mockStoreState.activeRole = 'user';
    mockStoreState.user = {
      uid: 'uid-1',
      email: 'fan@stadiumx.com',
      displayName: 'Fan One',
      role: 'user',
    };
    mockStoreState.setCurrentScreen.mockClear();
  });

  it('defines exactly 5 Fan Navigation items with unique ids', () => {
    expect(FAN_NAV_ITEMS.map((item) => item.id)).toEqual([
      'home',
      'venues',
      'events',
      'tickets',
      'nav',
    ]);
    expect(FAN_NAV_ITEMS.map((item) => item.label)).toEqual([
      'Home',
      'Explore 3D',
      'Matches',
      'Tickets',
      'Navigate',
    ]);
    expect(STAFF_NAV_ITEMS.map((item) => item.id)).toEqual([
      'scan',
      'zenith',
      'model-governance',
      'onboarding',
      'spatial-review',
    ]);
  });

  it('renders clean desktop top bar, 5-tab mobile bar, and non-bookable disclaimer', () => {
    mockStoreState.currentScreen = 'nav';
    const html = renderToStaticMarkup(
      <Layout>
        <div>Navigation Body</div>
      </Layout>,
    );

    expect(html).toContain('aria-label="Primary navigation"');
    expect(html).toContain('aria-label="Mobile navigation"');
    expect(html).toContain('aria-label="Open menu"');
    expect(html).toContain('aria-current="page"');
    expect(html).toContain('bg-[#06080D]');
    expect(html).toContain('estimated previews — NOT official bookable inventory');
    expect(html).toContain('Navigation Body');
  });

  it('hides Staff dropdown for fans and shows it for staff and admin roles', () => {
    mockStoreState.activeRole = 'user';
    const userHtml = renderToStaticMarkup(
      <Layout>
        <div>Fan Body</div>
      </Layout>,
    );
    expect(userHtml).toContain('Home');
    expect(userHtml).toContain('Explore 3D');
    expect(userHtml).toContain('Matches');
    expect(userHtml).toContain('Tickets');
    expect(userHtml).toContain('Navigate');
    expect(userHtml).not.toContain('aria-label="Staff"');

    mockStoreState.activeRole = 'staff';
    const staffHtml = renderToStaticMarkup(
      <Layout>
        <div>Staff Body</div>
      </Layout>,
    );
    expect(staffHtml).toContain('aria-label="Staff"');
  });

  it('enforces backendRole precedence over local activeRole for Staff visibility', () => {
    expect(getVisibleStaffItems('admin', 'FAN', 'authenticated')).toEqual([]);

    const responderIds = getVisibleStaffItems(
      'user',
      'INCIDENT_RESPONDER',
      'authenticated',
    ).map((item) => item.id);
    expect(responderIds).toEqual(['zenith']);

    const adminIds = getVisibleSidebarItems(
      'user',
      'COMMAND_ADMIN',
      'authenticated',
    ).map((item) => item.id);
    expect(adminIds).toEqual(
      expect.arrayContaining([
        'home',
        'venues',
        'events',
        'tickets',
        'nav',
        'profile',
        'support',
        'scan',
        'zenith',
        'model-governance',
        'onboarding',
        'spatial-review',
      ]),
    );
  });
});
