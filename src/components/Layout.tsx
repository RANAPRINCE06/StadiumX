import { ReactNode, useEffect, useMemo, useState } from 'react';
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
 * Primary 5-item Fan Navigation shared identically across desktop top bar
 * and mobile bottom navigation bar.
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
        icon: <Icon className="w-4 h-4 text-text-secondary" aria-hidden="true" />,
        onSelect: () => navigateToScreen(item.id),
      };
    }),
    ...(isStaffCapable
      ? [
          {
            id: 'drill',
            label: 'Local Drill Preview',
            description: 'Simulated local alert overlay',
            icon: <AlertOctagon className="w-4 h-4 text-[#F43F5E]" aria-hidden="true" />,
            onSelect: () => triggerSimulatedAlert(),
          },
        ]
      : []),
    ...(onLogout
      ? [
          {
            id: 'logout',
            label: 'Sign Out',
            icon: <LogOut className="w-4 h-4 text-[#FDA4AF]" aria-hidden="true" />,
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
    <div className="min-h-screen bg-[#0B0F17] text-text-primary flex flex-col overflow-x-clip">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[70] focus:px-4 focus:py-2 focus:rounded-lg focus:bg-[#10B981] focus:text-[#03140D] focus:font-semibold"
      >
        Skip to content
      </a>

      <GlobalAlert />

      {/* Clean Solid Desktop & Mobile Header (#0B0F17, thin border, no heavy glassmorphism) */}
      <header className="sticky top-0 z-40 h-16 bg-[#0B0F17] border-b border-white/10 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
        {/* Left: Compact brand mark + wordmark */}
        <button
          type="button"
          onClick={() => navigateToScreen('home')}
          className="inline-flex items-center gap-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981] rounded-lg px-1 shrink-0 cursor-pointer"
          aria-label="StadiumX Home"
        >
          <StadiumXLogo variant="compact" size="xs" decorative />
        </button>

        {/* Center: 5 Fan Navigation items (desktop) */}
        <nav
          aria-label="Primary navigation"
          className="hidden lg:flex items-center gap-1"
        >
          {FAN_NAV_ITEMS.map((item) => {
            const isActive = item.activeScreens.includes(currentScreen);
            return (
              <button
                key={item.id}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                onClick={() => navigateToScreen(item.id)}
                className={cn(
                  'px-3.5 py-2 rounded-lg text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981] cursor-pointer',
                  isActive
                    ? 'bg-[#10B981]/15 text-[#6EE7B7]'
                    : 'text-text-secondary hover:text-text-primary hover:bg-white/[0.06]',
                )}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Right: Role-gated Staff dropdown + Account menu (desktop) / Compact Menu icon (mobile) */}
        <div className="flex items-center gap-2 shrink-0">
          {staffItems.length > 0 && (
            <DropdownMenu
              triggerLabel="Staff"
              align="right"
              className="hidden lg:inline-block"
              triggerContent={
                <span className="inline-flex items-center gap-1.5 text-sm font-medium text-[#FCD34D]">
                  <Shield className="w-4 h-4 text-[#F59E0B]" aria-hidden="true" />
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
                <span className="w-6 h-6 rounded-full bg-[#10B981]/20 text-[#6EE7B7] flex items-center justify-center text-xs font-bold">
                  {userInitial}
                </span>
                <span className="text-sm font-medium text-text-primary max-w-28 truncate">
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
            className="lg:hidden w-9 h-9 rounded-lg border border-white/10 bg-[#111827] hover:bg-[#1A2333] flex items-center justify-center text-text-secondary hover:text-text-primary transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981] cursor-pointer"
          >
            <Menu className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* Compact Mobile Slide-Over Menu (Staff + Account only — no 17-item sidebar) */}
      {menuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex justify-end">
          <div
            className="absolute inset-0 bg-black/70"
            onClick={() => setMenuOpen(false)}
            aria-hidden="true"
          />

          <aside
            aria-label="Staff and account menu"
            className="relative z-10 w-72 max-w-[85vw] h-full bg-[#0B0F17] border-l border-white/10 flex flex-col"
          >
            <div className="h-16 px-4 border-b border-white/10 flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-text-primary truncate">
                {screenMeta.title}
              </span>
              <button
                type="button"
                onClick={() => setMenuOpen(false)}
                aria-label="Close menu"
                className="p-2 rounded-lg text-text-secondary hover:text-text-primary hover:bg-white/[0.06] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981] cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
              {staffItems.length > 0 && (
                <div className="space-y-1.5">
                  <p className="px-3 text-xs font-semibold uppercase tracking-wider text-[#FCD34D]">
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
                          'w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors cursor-pointer',
                          isActive
                            ? 'bg-[#F59E0B]/15 text-[#FDE68A] font-medium'
                            : 'text-text-secondary hover:text-text-primary hover:bg-white/[0.06]',
                        )}
                      >
                        <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}

                  {staffDataItems.length > 0 && (
                    <div className="pt-2 space-y-1">
                      <p className="px-3 text-[11px] font-medium uppercase tracking-wider text-text-secondary">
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
                              'w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-colors cursor-pointer',
                              isActive
                                ? 'bg-[#F59E0B]/15 text-[#FDE68A] font-medium'
                                : 'text-text-secondary hover:text-text-primary hover:bg-white/[0.06]',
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
                <p className="px-3 text-xs font-semibold uppercase tracking-wider text-text-secondary">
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
                        'w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors cursor-pointer',
                        isActive
                          ? 'bg-[#10B981]/15 text-[#6EE7B7] font-medium'
                          : 'text-text-secondary hover:text-text-primary hover:bg-white/[0.06]',
                      )}
                    >
                      <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="p-3 border-t border-white/10 space-y-2">
              <div className="flex items-center gap-3 px-2 py-1.5">
                <span className="w-8 h-8 rounded-full bg-[#10B981]/20 text-[#6EE7B7] flex items-center justify-center text-xs font-bold shrink-0">
                  {userInitial}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-text-primary truncate">
                    {user?.displayName || 'Supporter'}
                  </p>
                  <p className="text-[11px] font-mono text-text-secondary truncate">
                    {roleLabel}
                  </p>
                </div>
              </div>

              {onLogout && (
                <button
                  type="button"
                  onClick={onLogout}
                  className="w-full flex items-center justify-center gap-2 py-2 rounded-lg text-xs font-medium text-[#FDA4AF] bg-[#F43F5E]/10 hover:bg-[#F43F5E]/20 border border-[#F43F5E]/25 transition-colors cursor-pointer"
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
      <main id="main-content" className="flex-1 w-full pb-20 lg:pb-10">
        <div className="w-full max-w-[1440px] mx-auto">
          {children}
        </div>
      </main>

      {/* Clean Footer preserving non-bookable estimated disclaimer */}
      <footer className="hidden lg:block border-t border-white/10 bg-[#0B0F17] px-8 py-4">
        <div className="max-w-[1440px] mx-auto flex items-center justify-between gap-4 text-xs text-text-secondary">
          <div className="flex items-center gap-2">
            <StadiumXLogo variant="icon" size="xs" decorative />
            <span>StadiumX</span>
          </div>
          <span>
            3D geometry and seat views are estimated previews — NOT official bookable inventory.
          </span>
        </div>
      </footer>

      {/* Clean 5-Tab Mobile Bottom Bar matching Fan Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 h-16 bg-[#0B0F17] border-t border-white/10 px-1 flex items-center justify-around"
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
                'flex flex-col items-center justify-center gap-1 min-w-0 flex-1 py-1.5 rounded-lg transition-colors cursor-pointer',
                isActive ? 'text-[#34D399]' : 'text-text-secondary hover:text-text-primary',
              )}
            >
              <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="text-[11px] font-medium truncate max-w-full">
                {item.shortLabel ?? item.label}
              </span>
            </button>
          );
        })}
      </nav>

      <ToastStack toasts={toasts} onDismiss={removeToast} />
    </div>
  );
}
