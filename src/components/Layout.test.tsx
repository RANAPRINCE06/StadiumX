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
  SIDEBAR_NAV_ITEMS,
  getVisibleSidebarItems,
} from './Layout';

describe('Layout navigation integration', () => {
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

  it('includes a single Navigation item without duplicating existing screen ids', () => {
    const ids = SIDEBAR_NAV_ITEMS.map((item) => item.id);
    expect(ids.filter((id) => id === 'nav')).toHaveLength(1);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toEqual(
      expect.arrayContaining([
        'zenith',
        'events',
        'scan',
        'tickets',
        'map',
        'venues',
        'nav',
        'canteen',
        'live',
      ]),
    );
  });

  it('preserves existing role visibility rules across user, staff, and admin', () => {
    const userIds = getVisibleSidebarItems('user').map((item) => item.id);
    expect(userIds).toContain('nav');
    expect(userIds).toContain('venues');
    expect(userIds).not.toContain('zenith');
    expect(userIds).not.toContain('scan');
    expect(userIds).not.toContain('model-governance');

    const staffIds = getVisibleSidebarItems('staff').map((item) => item.id);
    expect(staffIds).toContain('nav');
    expect(staffIds).toContain('zenith');
    expect(staffIds).toContain('scan');
    expect(staffIds).toContain('model-governance');

    const adminIds = getVisibleSidebarItems('admin').map((item) => item.id);
    expect(adminIds).toContain('nav');
    expect(adminIds).toContain('zenith');
    expect(adminIds).toContain('scan');
    expect(adminIds).toContain('model-governance');
  });

  it('highlights Navigation in desktop header and sidebar when currentScreen is nav', () => {
    mockStoreState.currentScreen = 'nav';

    const html = renderToStaticMarkup(
      <Layout>
        <div>Navigation Body</div>
      </Layout>,
    );

    expect(html).toContain('aria-label="Sidebar navigation"');
    expect(html).toContain('aria-label="Open navigation menu"');
    expect(html).toContain('border-r-4 border-cyan-400">');
    expect(html).toContain('border-b-2 border-cyan-400">Navigation</button>');
    expect(html).toContain('Navigation Body');
  });

  it('preserves role-restricted sidebar rendering across user and staff roles', () => {
    mockStoreState.activeRole = 'user';
    mockStoreState.currentScreen = 'events';

    const userHtml = renderToStaticMarkup(
      <Layout>
        <div>Events Body</div>
      </Layout>,
    );

    expect(userHtml).toContain('Navigation');
    expect(userHtml).toContain('Venue Explorer');
    expect(userHtml).toContain('Events &amp; Seats');
    expect(userHtml).not.toContain('Command Center');
    expect(userHtml).not.toContain('Gate Scanner');

    mockStoreState.activeRole = 'staff';
    const staffHtml = renderToStaticMarkup(
      <Layout>
        <div>Staff Body</div>
      </Layout>,
    );

    expect(staffHtml).toContain('Command Center');
    expect(staffHtml).toContain('Gate Scanner');
    expect(staffHtml).toContain('Navigation');
  });

  it('enforces backendRole precedence over local activeRole for FAN and INCIDENT_RESPONDER', () => {
    const fanForcedIds = getVisibleSidebarItems('admin', 'FAN', 'authenticated').map(
      (item) => item.id,
    );
    expect(fanForcedIds).not.toContain('zenith');
    expect(fanForcedIds).not.toContain('scan');
    expect(fanForcedIds).not.toContain('model-governance');

    const responderIds = getVisibleSidebarItems(
      'user',
      'INCIDENT_RESPONDER',
      'authenticated',
    ).map((item) => item.id);
    expect(responderIds).toContain('zenith');
    expect(responderIds).not.toContain('model-governance');
    expect(responderIds).not.toContain('onboarding');
  });
});
