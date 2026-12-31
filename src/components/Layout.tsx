import { ReactNode, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  AlertOctagon,
  Box,
  Calendar,
  Compass,
  Database,
  Home as HomeIcon,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Menu,
  QrCode,
  Shield,
  Ticket as TicketIcon,
  UserCircle2,
  X,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@/shared/lib/utils';
import { useAppStore } from '@/shared/store/useAppStore';
import { DropdownMenu, ToastStack } from '@/shared/components/ui';
import type { BackendSyncStatus, BackendUserRole, UserRole } from '@/shared/types';
import GlobalAlert from './GlobalAlert';
import { StadiumXLogo } from './StadiumXLogo';

export type NavGroupId = 'discover' | 'account' | 'operations';

export interface NavItemConfig {
  id: string;
  label: string;
  shortLabel?: string;
  description?: string;
  icon: LucideIcon;
  activeScreens: readonly string[];
  group: NavGroupId;
  staffSection?: 'core' | 'data';
  roles?: readonly UserRole[];
  backendRoles?: readonly BackendUserRole[];
}

export const NAV_GROUP_LABELS: Readonly<Record<NavGroupId, string>> = {
  discover: 'Explore',
  account: 'Account',
  operations: 'Staff',
};

/**
 * Primary 5-item Fan Navigation shared identically across desktop floating capsule nav
 * and mobile bottom dock.
 */
export const FAN_NAV_ITEMS: readonly NavItemConfig[] = [
  {
    id: 'home',
    label: 'Home',
    shortLabel: 'Home',
    icon: HomeIcon,
    activeScreens: ['home'],
    group: 'discover',
  },
  {
    id: 'venues',
    label: 'Explore 3D',
    shortLabel: 'Explore 3D',
    icon: Box,
    activeScreens: ['venues', 'map'],
    group: 'discover',
  },
  {
    id: 'events',
    label: 'Matches',
    shortLabel: 'Matches',
    icon: Calendar,
    activeScreens: ['events', 'booking'],
    group: 'discover',
  },
  {
    id: 'tickets',
    label: 'Tickets',
    shortLabel: 'Tickets',
    icon: TicketIcon,
    activeScreens: ['tickets', 'matchday', 'fan-hub', 'live', 'canteen'],
    group: 'discover',
  },
  {
    id: 'nav',
    label: 'Navigate',
    shortLabel: 'Navigate',
    icon: Compass,
    activeScreens: ['nav'],
    group: 'discover',
  },
];

export const ACCOUNT_NAV_ITEMS: readonly NavItemConfig[] = [
  {
    id: 'profile',
    label: 'Profile',
    description: 'Account & session status',
    icon: UserCircle2,
    activeScreens: ['profile'],
    group: 'account',
  },
  {
    id: 'support',
    label: 'Help',
    description: 'Support & FAQs',
    icon: LifeBuoy,
    activeScreens: ['support'],
    group: 'account',
  },
];

/**
 * Role-protected Staff Navigation (rendered strictly for authorized roles).
 * Advanced Data Tools appear flat inside the Staff menu — no nested menus.
 */
export const STAFF_NAV_ITEMS: readonly NavItemConfig[] = [
  {
    id: 'scan',
    label: 'Gate Scanner',
    description: 'Verify ticket QR passes',
    icon: QrCode,
    activeScreens: ['scan'],
    group: 'operations',
    staffSection: 'core',
    roles: ['staff', 'admin'],
    backendRoles: ['COMMAND_ADMIN', 'STAFF'],
  },
  {
    id: 'zenith',
    label: 'Command Center',
    description: 'Operations & incidents',
    icon: LayoutDashboard,
    activeScreens: ['zenith'],
    group: 'operations',
    staffSection: 'core',
    roles: ['staff', 'admin'],
    backendRoles: ['COMMAND_ADMIN', 'STAFF', 'INCIDENT_RESPONDER'],
  },
  {
    id: 'model-governance',
    label: '3D Models',
    description: 'Advanced Data Tools',
    icon: Box,
    activeScreens: ['model-governance'],
    group: 'operations',
    staffSection: 'data',
    roles: ['staff', 'admin'],
    backendRoles: ['COMMAND_ADMIN', 'STAFF'],
  },
  {
    id: 'onboarding',
    label: 'Data Onboarding',
    description: 'Advanced Data Tools',
    icon: Database,
    activeScreens: ['onboarding'],
    group: 'operations',
    staffSection: 'data',
    roles: ['staff', 'admin'],
    backendRoles: ['COMMAND_ADMIN', 'STAFF'],
  },
  {
    id: 'spatial-review',
    label: 'Spatial Review',
    description: 'Advanced Data Tools',
    icon: Compass,
    activeScreens: ['spatial-review'],
    group: 'operations',
    staffSection: 'data',
    roles: ['staff', 'admin'],
    backendRoles: ['COMMAND_ADMIN', 'STAFF'],
  },
];

export const SIDEBAR_NAV_ITEMS: readonly NavItemConfig[] = [
  ...FAN_NAV_ITEMS,
  ...ACCOUNT_NAV_ITEMS,
  ...STAFF_NAV_ITEMS,
];

/**
 * Resolves visible shell items strictly respecting backendRole when synced,
 * while preserving fallback local role filtering for pre-sync sessions and unit tests.
 */
export function getVisibleSidebarItems(
  activeRole: UserRole,
  backendRole?: BackendUserRole | null,
  backendSyncStatus?: BackendSyncStatus,
): NavItemConfig[] {
  const isBackendSynced =
    backendSyncStatus === 'authenticated' && backendRole != null;

  return SIDEBAR_NAV_ITEMS.filter((item) => {
    if (!item.roles && !item.backendRoles) {
      return true;
    }
    if (isBackendSynced) {
      return Boolean(item.backendRoles?.includes(backendRole));
    }
    return Boolean(item.roles?.includes(activeRole));
  });
}

export function getVisibleStaffItems(
  activeRole: UserRole,
  backendRole?: BackendUserRole | null,
  backendSyncStatus?: BackendSyncStatus,
): NavItemConfig[] {
  return getVisibleSidebarItems(activeRole, backendRole, backendSyncStatus).filter(
    (item) => item.group === 'operations',
  );
}

const SCREEN_CONTEXT_META: Readonly<
  Record<string, { group: string; title: string }>
> = {
  home: { group: 'StadiumX', title: 'Home' },
  venues: { group: 'Explore 3D', title: 'Stadium Explorer' },
  nav: { group: 'Navigate', title: 'Indoor Wayfinding' },
  map: { group: 'Explore 3D', title: 'All Venues' },
  events: { group: 'Matches', title: 'Fixtures' },
  booking: { group: 'Matches', title: 'Seat Selection' },
  tickets: { group: 'Tickets', title: 'My Tickets' },
  matchday: { group: 'Tickets', title: 'Matchday Companion' },
  'fan-hub': { group: 'Tickets', title: 'Fan Hub' },
  canteen: { group: 'Tickets', title: 'Concourse Food' },
  live: { group: 'Tickets', title: 'Matchday Alerts' },
  support: { group: 'Account', title: 'Help' },
  profile: { group: 'Account', title: 'Profile' },
  zenith: { group: 'Staff', title: 'Command Center' },
  scan: { group: 'Staff', title: 'Gate Scanner' },
  'model-governance': { group: 'Staff', title: '3D Models' },
  onboarding: { group: 'Staff', title: 'Data Onboarding' },
  'spatial-review': { group: 'Staff', title: 'Spatial Review' },
};

interface LayoutProps {
  children: ReactNode;
  onLogout?: () => void;
}

export default function Layout({ children, onLogout }: LayoutProps) {
  const currentScreen = useAppStore((s) => s.currentScreen);
  const setCurrentScreen = useAppStore((s) => s.setCurrentScreen);
  const user = useAppStore((s) => s.user);
  const activeRole = useAppStore((s) => s.activeRole);
  const backendRole = useAppStore((s) => s.backendRole);
  const backendSyncStatus = useAppStore((s) => s.backendSyncStatus);
  const toasts = useAppStore((s) => s.toasts);
  const removeToast = useAppStore((s) => s.removeToast);
  const triggerSimulatedAlert = useAppStore((s) => s.triggerSimulatedAlert);

  const [menuOpen, setMenuOpen] = useState(false);

  // Sliding active pill measurement for desktop floating capsule nav
  const navTrackRef = useRef<HTMLDivElement | null>(null);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [pillStyle, setPillStyle] = useState<{ left: number; width: number; ready: boolean }>({
    left: 0,
    width: 0,
    ready: false,
  });

  const activeFanItem = useMemo(
    () => FAN_NAV_ITEMS.find((item) => item.activeScreens.includes(currentScreen)) ?? null,
    [currentScreen],
  );

  useLayoutEffect(() => {
    const updatePill = () => {
      if (!activeFanItem) {
        setPillStyle((prev) => ({ ...prev, ready: false }));
        return;
      }
      const btn = tabRefs.current[activeFanItem.id];
      const track = navTrackRef.current;
      if (!btn || !track) return;
      const trackRect = track.getBoundingClientRect();
      const btnRect = btn.getBoundingClientRect();
      setPillStyle({
        left: btnRect.left - trackRect.left,
        width: btnRect.width,
        ready: true,
      });
    };

    updatePill();
    window.addEventListener('resize', updatePill);
    return () => window.removeEventListener('resize', updatePill);
  }, [activeFanItem]);

  const staffItems = useMemo(
    () => getVisibleStaffItems(activeRole, backendRole, backendSyncStatus),
    [activeRole, backendRole, backendSyncStatus],
  );

  const staffCoreItems = useMemo(
    () => staffItems.filter((item) => item.staffSection === 'core'),
    [staffItems],
  );

  const staffDataItems = useMemo(
    () => staffItems.filter((item) => item.staffSection === 'data'),
    [staffItems],
  );

  const isStaffCapable = staffItems.length > 0;

  useEffect(() => {
    setMenuOpen(false);
  }, [currentScreen]);

  useEffect(() => {
    if (!menuOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [menuOpen]);

  const navigateToScreen = (screenId: string) => {
    setCurrentScreen(screenId);
    setMenuOpen(false);
  };

  const screenMeta = SCREEN_CONTEXT_META[currentScreen] ?? {
    group: 'StadiumX',
    title: currentScreen,
  };

  const accountDropdownItems = [
    ...ACCOUNT_NAV_ITEMS.map((item) => {
      const Icon = item.icon;
      return {
        id: item.id,
        label: item.label,
        description: item.description,
        icon: <Icon className="w-4 h-4 text-[#94A3B8]" aria-hidden="true" />,
        onSelect: () => navigateToScreen(item.id),
      };
    }),
    ...(isStaffCapable
      ? [
          {
            id: 'drill',
            label: 'Local Drill Preview',
            description: 'Simulated local alert overlay',
            icon: <AlertOctagon className="w-4 h-4 text-[#EF4444]" aria-hidden="true" />,
            onSelect: () => triggerSimulatedAlert(),
          },
        ]
      : []),
    ...(onLogout
      ? [
          {
            id: 'logout',
            label: 'Sign Out',
            icon: <LogOut className="w-4 h-4 text-[#FCA5A5]" aria-hidden="true" />,
            danger: true,
            onSelect: onLogout,
          },
        ]
      : []),
  ];

  const userInitial = (user?.displayName?.[0] || 'S').toUpperCase();
  const roleLabel = backendRole
    ? `BACKEND: ${backendRole}`
    : `LOCAL: ${activeRole.toUpperCase()}`;

  return (
    <div className="min-h-screen bg-[#06080D] text-[#F8FAFC] flex flex-col overflow-x-clip sx-floodlight-bg">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[70] focus:px-4 focus:py-2 focus:rounded-full focus:bg-[#10B981] focus:text-[#04130D] focus:font-semibold"
      >
        Skip to content
      </a>

      <GlobalAlert />

      {/* Broadcast Editorial Header with Floating Centered Capsule Nav */}
      <header className="sticky top-0 z-40 px-4 sm:px-6 lg:px-8 pt-3 pb-2 pointer-events-none">
        <div className="max-w-[1440px] mx-auto flex items-center justify-between gap-3">
          {/* Left: Compact Brand Capsule */}
          <button
            type="button"
            onClick={() => navigateToScreen('home')}
            className="pointer-events-auto inline-flex items-center gap-2 rounded-full border border-white/[0.10] bg-[#101622]/85 backdrop-blur-md px-3.5 py-2 shadow-lg hover:border-[#10B981]/40 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981] shrink-0 cursor-pointer"
            aria-label="StadiumX Home"
          >
            <StadiumXLogo variant="compact" size="xs" decorative />
          </button>

          {/* Center: Floating Centered Capsule Nav with Sliding Emerald Pill */}
          <nav
            aria-label="Primary navigation"
            className="pointer-events-auto hidden lg:flex items-center rounded-full border border-white/[0.12] bg-[#101622]/88 backdrop-blur-xl p-1.5 shadow-[0_14px_40px_-18px_rgba(0,0,0,0.9)]"
          >
            <div ref={navTrackRef} className="relative flex items-center gap-0.5">
              {/* Sliding active pill indicator */}
              {pillStyle.ready && (
                <span
                  aria-hidden="true"
                  className="sx-pill-glide pointer-events-none absolute top-0 bottom-0 left-0 rounded-full bg-[#10B981] shadow-[0_6px_20px_-6px_rgba(16,185,129,0.7)]"
                  style={{
                    width: `${pillStyle.width}px`,
                    transform: `translate3d(${pillStyle.left}px, 0, 0)`,
                  }}
                />
              )}

              {FAN_NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = item.activeScreens.includes(currentScreen);
                return (
                  <button
                    key={item.id}
                    ref={(el) => {
                      tabRefs.current[item.id] = el;
                    }}
                    type="button"
                    aria-current={isActive ? 'page' : undefined}
                    onClick={() => navigateToScreen(item.id)}
                    className={cn(
                      'relative z-10 inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-semibold tracking-tight transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981] cursor-pointer whitespace-nowrap',
                      isActive
                        ? pillStyle.ready
                          ? 'text-[#04130D]'
                          : 'bg-[#10B981] text-[#04130D]'
                        : 'text-[#94A3B8] hover:text-[#F8FAFC]',
                    )}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </nav>

          {/* Right: Role-Gated Staff Capsule + Compact Account Popover */}
          <div className="pointer-events-auto flex items-center gap-2 shrink-0">
            {staffItems.length > 0 && (
              <DropdownMenu
                triggerLabel="Staff"
                align="right"
                className="hidden lg:inline-block"
                triggerContent={
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#FCD34D]">
                    <Shield className="w-3.5 h-3.5 text-[#F59E0B]" aria-hidden="true" />
                    <span>Staff</span>
                  </span>
                }
                items={staffItems.map((item) => {
                  const Icon = item.icon;
                  return {
                    id: item.id,
                    label: item.label,
                    description: item.description,
                    icon: <Icon className="w-4 h-4 text-[#F59E0B]" aria-hidden="true" />,
                    onSelect: () => navigateToScreen(item.id),
                  };
                })}
              />
            )}

            <DropdownMenu
              triggerLabel="Account menu"
              align="right"
              className="hidden lg:inline-block"
              triggerContent={
                <span className="inline-flex items-center gap-2">
                  <span className="w-6 h-6 rounded-full bg-[#10B981]/20 border border-[#10B981]/40 text-[#6EE7B7] flex items-center justify-center text-[11px] font-bold">
                    {userInitial}
                  </span>
                  <span className="text-xs font-medium text-[#F8FAFC] max-w-24 truncate">
                    {user?.displayName || 'Account'}
                  </span>
                </span>
              }
              items={accountDropdownItems}
            />

            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              aria-label="Open menu"
              aria-expanded={menuOpen}
              className="lg:hidden w-10 h-10 rounded-full border border-white/[0.12] bg-[#101622]/90 backdrop-blur-md hover:bg-[#151D2E] flex items-center justify-center text-[#CBD5E1] hover:text-[#F8FAFC] transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]"
            >
              <Menu className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      {/* Compact Mobile Slide-Over Menu (Staff + Account only) */}
      {menuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex justify-end">
          <div
            className="absolute inset-0 bg-[#030508]/75 backdrop-blur-xs"
            onClick={() => setMenuOpen(false)}
            aria-hidden="true"
          />

          <aside
            aria-label="Staff and account menu"
            className="anim-drawer-in relative z-10 w-72 max-w-[85vw] h-full bg-[#101622] border-l border-white/[0.10] flex flex-col shadow-2xl"
          >
            <div className="h-16 px-4 border-b border-white/[0.08] flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-[#F8FAFC] truncate">
                {screenMeta.title}
              </span>
              <button
                type="button"
                onClick={() => setMenuOpen(false)}
                aria-label="Close menu"
                className="p-2 rounded-full text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/[0.06] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981] cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
              {staffItems.length > 0 && (
                <div className="space-y-1.5">
                  <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-[#F59E0B]">
                    {NAV_GROUP_LABELS.operations}
                  </p>
                  {staffCoreItems.map((item) => {
                    const Icon = item.icon;
                    const isActive = item.activeScreens.includes(currentScreen);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        aria-current={isActive ? 'page' : undefined}
                        onClick={() => navigateToScreen(item.id)}
                        className={cn(
                          'w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm transition-colors cursor-pointer',
                          isActive
                            ? 'bg-[#F59E0B]/15 text-[#FCD34D] font-medium'
                            : 'text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/[0.06]',
                        )}
                      >
                        <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}

                  {staffDataItems.length > 0 && (
                    <div className="pt-2 space-y-1">
                      <p className="px-3 text-[11px] font-medium uppercase tracking-wider text-[#64748B]">
                        Advanced Data Tools
                      </p>
                      {staffDataItems.map((item) => {
                        const Icon = item.icon;
                        const isActive = item.activeScreens.includes(currentScreen);
                        return (
                          <button
                            key={item.id}
                            type="button"
                            aria-current={isActive ? 'page' : undefined}
                            onClick={() => navigateToScreen(item.id)}
                            className={cn(
                              'w-full flex items-center gap-3 px-3 py-2 rounded-xl text-sm transition-colors cursor-pointer',
                              isActive
                                ? 'bg-[#F59E0B]/15 text-[#FCD34D] font-medium'
                                : 'text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/[0.06]',
                            )}
                          >
                            <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                            <span>{item.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              <div className="space-y-1.5">
                <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                  {NAV_GROUP_LABELS.account}
                </p>
                {ACCOUNT_NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const isActive = item.activeScreens.includes(currentScreen);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-current={isActive ? 'page' : undefined}
                      onClick={() => navigateToScreen(item.id)}
                      className={cn(
                        'w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm transition-colors cursor-pointer',
                        isActive
                          ? 'bg-[#10B981]/15 text-[#6EE7B7] font-medium'
                          : 'text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/[0.06]',
                      )}
                    >
                      <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="p-3 border-t border-white/[0.08] space-y-2">
              <div className="flex items-center gap-3 px-2 py-1.5">
                <span className="w-8 h-8 rounded-full bg-[#10B981]/20 border border-[#10B981]/40 text-[#6EE7B7] flex items-center justify-center text-xs font-bold shrink-0">
                  {userInitial}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-[#F8FAFC] truncate">
                    {user?.displayName || 'Supporter'}
                  </p>
                  <p className="text-[11px] font-mono text-[#64748B] truncate">
                    {roleLabel}
                  </p>
                </div>
              </div>

              {onLogout && (
                <button
                  type="button"
                  onClick={onLogout}
                  className="w-full flex items-center justify-center gap-2 py-2 rounded-full text-xs font-medium text-[#FCA5A5] bg-[#EF4444]/10 hover:bg-[#EF4444]/20 border border-[#EF4444]/25 transition-colors cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Sign Out</span>
                </button>
              )}
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Canvas */}
      <main id="main-content" className="flex-1 w-full pb-24 lg:pb-8">
        <div className="w-full max-w-[1440px] mx-auto">{children}</div>
      </main>

      {/* Slim Non-Bookable Footer Strip */}
      <footer className="hidden lg:block border-t border-white/[0.07] bg-[#06080D]/90 px-8 py-3">
        <div className="max-w-[1440px] mx-auto flex items-center justify-between gap-4 text-[11px] text-[#64748B]">
          <div className="flex items-center gap-2 text-[#94A3B8]">
            <StadiumXLogo variant="icon" size="xs" decorative />
            <span className="font-medium tracking-tight">StadiumX</span>
            <span className="text-white/15">•</span>
            <span className="font-mono text-[10px] uppercase tracking-wider text-[#64748B]">
              Cricket Digital Twin Platform
            </span>
          </div>
          <span className="text-[#FCD34D]/90">
            3D geometry and seat views are estimated previews — NOT official bookable inventory.
          </span>
        </div>
      </footer>

      {/* Floating 5-Tab Mobile Bottom Dock */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-3 inset-x-3 z-40 rounded-2xl border border-white/[0.12] bg-[#101622]/94 backdrop-blur-xl px-1.5 py-1.5 shadow-[0_18px_40px_-14px_rgba(0,0,0,0.95)] flex items-center justify-around"
      >
        {FAN_NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = item.activeScreens.includes(currentScreen);
          return (
            <button
              key={item.id}
              type="button"
              aria-current={isActive ? 'page' : undefined}
              onClick={() => navigateToScreen(item.id)}
              className={cn(
                'relative flex flex-col items-center justify-center gap-0.5 min-w-0 flex-1 py-1.5 rounded-xl transition-all duration-200 cursor-pointer',
                isActive
                  ? 'bg-[#10B981]/18 text-[#6EE7B7]'
                  : 'text-[#64748B] hover:text-[#F8FAFC]',
              )}
            >
              <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="text-[10px] font-semibold truncate max-w-full">
                {item.shortLabel ?? item.label}
              </span>
              {isActive && (
                <span
                  aria-hidden="true"
                  className="w-1 h-1 rounded-full bg-[#10B981] mt-0.5"
                />
              )}
            </button>
          );
        })}
      </nav>

      <ToastStack toasts={toasts} onDismiss={removeToast} />
    </div>
  );
}
