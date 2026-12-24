import { ReactNode, useEffect, useMemo, useState } from 'react';
import {
  AlertOctagon,
  Bell,
  Box,
  Building2,
  Calendar,
  Compass,
  CreditCard,
  Database,
  Globe2,
  Home as HomeIcon,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Menu,
  QrCode,
  ShieldAlert,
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

export type NavGroupId = 'discover' | 'matchday' | 'operations';

export interface NavItemConfig {
  id: string;
  label: string;
  shortLabel?: string;
  icon: LucideIcon;
  activeScreens: readonly string[];
  group: NavGroupId;
  roles?: readonly UserRole[];
  backendRoles?: readonly BackendUserRole[];
}

export const NAV_GROUP_LABELS: Readonly<Record<NavGroupId, string>> = {
  discover: 'Venue & Twin',
  matchday: 'Matchday Companion',
  operations: 'Operations & Governance',
};

export const SIDEBAR_NAV_ITEMS: readonly NavItemConfig[] = [
  {
    id: 'home',
    label: 'Smart Home',
    shortLabel: 'Home',
    icon: HomeIcon,
    activeScreens: ['home'],
    group: 'discover',
  },
  {
    id: 'venues',
    label: 'Venue Explorer',
    shortLabel: '3D Twin',
    icon: Building2,
    activeScreens: ['venues'],
    group: 'discover',
  },
  {
    id: 'nav',
    label: 'Navigation',
    shortLabel: 'Route',
    icon: Compass,
    activeScreens: ['nav'],
    group: 'discover',
  },
  {
    id: 'map',
    label: 'Stadium Directory',
    shortLabel: 'Directory',
    icon: Globe2,
    activeScreens: ['map'],
    group: 'discover',
  },
  {
    id: 'events',
    label: 'Events & Seats',
    shortLabel: 'Matches',
    icon: Calendar,
    activeScreens: ['events', 'booking'],
    group: 'matchday',
  },
  {
    id: 'tickets',
    label: 'My Tickets',
    shortLabel: 'Tickets',
    icon: TicketIcon,
    activeScreens: ['tickets'],
    group: 'matchday',
  },
  {
    id: 'matchday',
    label: 'Matchday Hub',
    shortLabel: 'Matchday',
    icon: LayoutDashboard,
    activeScreens: ['matchday'],
    group: 'matchday',
  },
  {
    id: 'fan-hub',
    label: 'Fan Hub',
    shortLabel: 'Fan Hub',
    icon: Bell,
    activeScreens: ['fan-hub'],
    group: 'matchday',
  },
  {
    id: 'canteen',
    label: 'Digital Canteen',
    shortLabel: 'Food',
    icon: CreditCard,
    activeScreens: ['canteen'],
    group: 'matchday',
  },
  {
    id: 'live',
    label: 'Matchday Alerts',
    shortLabel: 'Alerts',
    icon: ShieldAlert,
    activeScreens: ['live'],
    group: 'matchday',
  },
  {
    id: 'support',
    label: 'Help & Support',
    shortLabel: 'Help',
    icon: LifeBuoy,
    activeScreens: ['support'],
    group: 'matchday',
  },
  {
    id: 'profile',
    label: 'Profile & Session',
    shortLabel: 'Profile',
    icon: UserCircle2,
    activeScreens: ['profile'],
    group: 'matchday',
  },
  {
    id: 'zenith',
    label: 'Command Center',
    shortLabel: 'Command',
    icon: LayoutDashboard,
    activeScreens: ['zenith'],
    group: 'operations',
    roles: ['admin', 'staff'],
    backendRoles: ['COMMAND_ADMIN', 'STAFF', 'INCIDENT_RESPONDER'],
  },
  {
    id: 'scan',
    label: 'Gate Scanner',
    shortLabel: 'Scanner',
    icon: QrCode,
    activeScreens: ['scan'],
    group: 'operations',
    roles: ['staff', 'admin'],
    backendRoles: ['COMMAND_ADMIN', 'STAFF'],
  },
  {
    id: 'model-governance',
    label: '3D Model Governance',
    shortLabel: 'Models',
    icon: Box,
    activeScreens: ['model-governance'],
    group: 'operations',
    roles: ['staff', 'admin'],
    backendRoles: ['COMMAND_ADMIN', 'STAFF'],
  },
  {
    id: 'onboarding',
    label: 'Data Onboarding',
    shortLabel: 'Onboarding',
    icon: Database,
    activeScreens: ['onboarding'],
    group: 'operations',
    roles: ['staff', 'admin'],
    backendRoles: ['COMMAND_ADMIN', 'STAFF'],
  },
  {
    id: 'spatial-review',
    label: 'Spatial Review',
    shortLabel: 'Review',
    icon: Compass,
    activeScreens: ['spatial-review'],
    group: 'operations',
    roles: ['staff', 'admin'],
    backendRoles: ['COMMAND_ADMIN', 'STAFF'],
  },
];

/**
 * Resolves visible navigation entries strictly respecting backend role when synced,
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

const TOP_BAR_NAV_ITEMS: ReadonlyArray<{
  id: string;
  label: string;
  activeScreens: readonly string[];
}> = [
  { id: 'home', label: 'Home', activeScreens: ['home'] },
  { id: 'venues', label: '3D Twin', activeScreens: ['venues'] },
  { id: 'nav', label: 'Navigation', activeScreens: ['nav'] },
  { id: 'map', label: 'Directory', activeScreens: ['map'] },
  { id: 'events', label: 'Matches', activeScreens: ['events', 'booking'] },
  { id: 'tickets', label: 'Tickets', activeScreens: ['tickets'] },
];

const MOBILE_BOTTOM_NAV_ITEMS: ReadonlyArray<{
  id: string;
  label: string;
  icon: LucideIcon;
  activeScreens: readonly string[];
}> = [
  { id: 'home', label: 'Home', icon: HomeIcon, activeScreens: ['home'] },
  { id: 'venues', label: '3D Twin', icon: Box, activeScreens: ['venues'] },
  { id: 'nav', label: 'Wayfind', icon: Compass, activeScreens: ['nav'] },
  { id: 'tickets', label: 'Tickets', icon: TicketIcon, activeScreens: ['tickets'] },
];

const SCREEN_CONTEXT_META: Readonly<
  Record<string, { group: string; title: string }>
> = {
  home: { group: 'StadiumX', title: '3D Stadium Experience' },
  venues: { group: 'Venue & Twin', title: 'Interactive Venue Explorer' },
  nav: { group: 'Venue & Twin', title: 'Indoor Stadium Wayfinding' },
  map: { group: 'Venue & Twin', title: 'Stadium Directory' },
  events: { group: 'Matchday Companion', title: 'Match Center & Fixtures' },
  booking: { group: 'Matchday Companion', title: 'Seat Selection & Checkout' },
  tickets: { group: 'Matchday Companion', title: 'My Tickets & Gate Pass' },
  matchday: { group: 'Matchday Companion', title: 'Matchday Operating Hub' },
  canteen: { group: 'Matchday Companion', title: 'Digital Canteen' },
  live: { group: 'Matchday Companion', title: 'Matchday Alerts' },
  support: { group: 'Matchday Companion', title: 'Help & Support' },
  profile: { group: 'Account', title: 'Profile & Session' },
  zenith: { group: 'Operations', title: 'Command Center' },
  scan: { group: 'Operations', title: 'Gate QR Scanner' },
  scheduler: { group: 'Operations', title: 'Event Scheduler' },
  'model-governance': { group: 'Operations', title: '3D Model Governance' },
  onboarding: { group: 'Operations', title: 'Stadium Data Onboarding' },
  'spatial-review': { group: 'Operations', title: 'Spatial Quality Review' },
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

  const [drawerOpen, setDrawerOpen] = useState(false);

  const visibleNavItems = useMemo(
    () => getVisibleSidebarItems(activeRole, backendRole, backendSyncStatus),
    [activeRole, backendRole, backendSyncStatus],
  );

  const operationsItems = useMemo(
    () => visibleNavItems.filter((item) => item.group === 'operations'),
    [visibleNavItems],
  );

  const isStaffCapable = operationsItems.length > 0;

  useEffect(() => {
    setDrawerOpen(false);
  }, [currentScreen]);

  useEffect(() => {
    if (!drawerOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setDrawerOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [drawerOpen]);

  const navigateToScreen = (screenId: string) => {
    setCurrentScreen(screenId);
    setDrawerOpen(false);
  };

  const screenMeta = SCREEN_CONTEXT_META[currentScreen] ?? {
    group: 'StadiumX',
    title: currentScreen,
  };

  const quickUtilityItems = [
    {
      id: 'canteen',
      label: 'Digital Canteen',
      description: 'Order concourse refreshments',
      icon: <CreditCard className="w-4 h-4 text-[#F59E0B]" aria-hidden="true" />,
      onSelect: () => navigateToScreen('canteen'),
    },
    {
      id: 'live',
      label: 'Matchday Alerts',
      description: 'Venue advisories & live feed',
      icon: <Bell className="w-4 h-4 text-[#34D399]" aria-hidden="true" />,
      onSelect: () => navigateToScreen('live'),
    },
    {
      id: 'support',
      label: 'Help & Support',
      description: 'Supporter helpdesk',
      icon: <LifeBuoy className="w-4 h-4 text-text-secondary" aria-hidden="true" />,
      onSelect: () => navigateToScreen('support'),
    },
    {
      id: 'profile',
      label: 'Profile & Session',
      description: 'Identity & role status',
      icon: <UserCircle2 className="w-4 h-4 text-[#34D399]" aria-hidden="true" />,
      onSelect: () => navigateToScreen('profile'),
    },
    ...(isStaffCapable
      ? [
          {
            id: 'drill',
            label: 'Trigger Local Drill Preview',
            description: 'Non-live local alert drill overlay',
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

  const groupedNav = useMemo(() => {
    const groups: NavGroupId[] = ['discover', 'matchday', 'operations'];
    return groups
      .map((groupId) => ({
        id: groupId,
        label: NAV_GROUP_LABELS[groupId],
        items: visibleNavItems.filter((item) => item.group === groupId),
      }))
      .filter((group) => group.items.length > 0);
  }, [visibleNavItems]);

  const userInitial = (user?.displayName?.[0] || 'S').toUpperCase();

  return (
    <div className="min-h-screen bg-[#050608] text-text-primary flex flex-col relative overflow-x-clip">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[70] focus:px-4 focus:py-2 focus:rounded-full focus:bg-[#10B981] focus:text-[#03140D] focus:font-semibold"
      >
        Skip to content
      </a>

      <GlobalAlert />

      {/* Top Architectural Studio Command Bar (Subtle Small Brand Mark Only) */}
      <header className="sticky top-0 z-40 h-16 bg-[#050608]/88 backdrop-blur-2xl border-b border-white/[0.08] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label="Open navigation menu"
            aria-expanded={drawerOpen}
            className="w-9 h-9 rounded-full bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.1] flex items-center justify-center text-text-secondary hover:text-text-primary transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981] cursor-pointer"
          >
            <Menu className="w-4 h-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => navigateToScreen('home')}
            className="inline-flex items-center gap-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981] rounded-lg px-1 cursor-pointer"
            aria-label="StadiumX Home"
          >
            <StadiumXLogo variant="compact" size="xs" decorative />
          </button>

          <span className="hidden xl:inline-flex items-center gap-2 pl-3 ml-1 border-l border-white/[0.1] text-xs text-text-secondary truncate">
            <span className="font-mono uppercase tracking-wider text-[10px] text-[#34D399]">
              {screenMeta.group}
            </span>
            <span aria-hidden="true" className="text-white/20">/</span>
            <span className="font-medium text-text-primary truncate">{screenMeta.title}</span>
          </span>
        </div>

        {/* Center Segmented Experience Rail */}
        <nav
          aria-label="Primary navigation"
          className="hidden lg:flex items-center gap-1 rounded-full bg-[#0C0F16] border border-white/[0.08] p-1"
        >
          {TOP_BAR_NAV_ITEMS.map((item) => {
            const isActive = item.activeScreens.includes(currentScreen);
            return (
              <button
                key={item.id}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                onClick={() => navigateToScreen(item.id)}
                className={cn(
                  'px-3.5 py-1.5 rounded-full text-xs font-medium transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981] cursor-pointer',
                  isActive
                    ? 'bg-[#10B981]/18 text-[#6EE7B7] border border-[#10B981]/40 shadow-sm'
                    : 'text-text-secondary hover:text-text-primary hover:bg-white/[0.05] border border-transparent',
                )}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Right Controls: Operations Menu (Role-Gated) + Profile Menu */}
        <div className="flex items-center gap-2 shrink-0">
          {operationsItems.length > 0 && (
            <DropdownMenu
              triggerLabel="Operations"
              align="right"
              className="hidden sm:inline-block"
              triggerContent={
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#FCD34D]">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#F59E0B]" aria-hidden="true" />
                  <span>Operations</span>
                </span>
              }
              items={operationsItems.map((op) => {
                const Icon = op.icon;
                return {
                  id: op.id,
                  label: op.label,
                  icon: <Icon className="w-4 h-4 text-[#F59E0B]" aria-hidden="true" />,
                  onSelect: () => navigateToScreen(op.id),
                };
              })}
            />
          )}

          <DropdownMenu
            triggerLabel="Account and utility menu"
            align="right"
            triggerContent={
              <span className="inline-flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-[#10B981]/20 border border-[#10B981]/40 text-[#6EE7B7] flex items-center justify-center font-headline text-[11px] font-bold">
                  {userInitial}
                </span>
                <span className="hidden sm:inline text-xs font-medium text-text-primary max-w-28 truncate">
                  {user?.displayName || 'Supporter'}
                </span>
              </span>
            }
            items={quickUtilityItems}
          />
        </div>
      </header>

      {/* Slide-Over Full Directory Drawer (Keyboard + Role-Aware Access to Every Screen) */}
      <div
        className={cn(
          'fixed inset-0 z-50 transition-opacity duration-200',
          drawerOpen
            ? 'opacity-100 pointer-events-auto'
            : 'opacity-0 pointer-events-none',
        )}
      >
        <div
          className="absolute inset-0 bg-[#030406]/80 backdrop-blur-md"
          onClick={() => setDrawerOpen(false)}
          aria-hidden="true"
        />

        <aside
          aria-label="Sidebar navigation"
          className={cn(
            'relative z-10 w-80 max-w-[86vw] h-full bg-[#090B10] border-r border-white/[0.1] flex flex-col transition-transform duration-200 shadow-2xl',
            drawerOpen ? 'translate-x-0' : '-translate-x-full',
          )}
        >
          <div className="h-16 px-5 border-b border-white/[0.08] flex items-center justify-between gap-3">
            <StadiumXLogo variant="compact" size="xs" subtitle="Smart Stadium Ecosystem" />
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              aria-label="Close navigation menu"
              className="p-2 rounded-full text-text-secondary hover:text-text-primary hover:bg-white/[0.08] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981] cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto px-4 py-5 space-y-6">
            {groupedNav.map((group) => (
              <div key={group.id} className="space-y-1.5">
                <p className="px-3 font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-text-secondary/80">
                  {group.label}
                </p>
                <div className="space-y-1">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const isActive = item.activeScreens.includes(currentScreen);
                    const isOps = item.group === 'operations';
                    return (
                      <button
                        key={item.id}
                        type="button"
                        aria-current={isActive ? 'page' : undefined}
                        onClick={() => navigateToScreen(item.id)}
                        className={cn(
                          'w-full flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-sm transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981] cursor-pointer',
                          isActive
                            ? isOps
                              ? 'bg-[#F59E0B]/15 text-[#FDE68A] border border-[#F59E0B]/40 font-semibold'
                              : 'bg-[#10B981]/16 text-[#6EE7B7] border border-[#10B981]/40 font-semibold'
                            : 'text-text-secondary hover:text-text-primary hover:bg-white/[0.05] border border-transparent',
                        )}
                      >
                        <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          <div className="p-4 border-t border-white/[0.08] bg-[#06070A] space-y-2.5">
            <button
              type="button"
              onClick={() => navigateToScreen('profile')}
              className="w-full flex items-center gap-3 p-2.5 rounded-2xl bg-[#11151E] border border-white/[0.08] hover:border-[#10B981]/40 transition-colors text-left cursor-pointer"
            >
              <span className="w-9 h-9 rounded-full bg-[#10B981]/18 border border-[#10B981]/40 text-[#6EE7B7] flex items-center justify-center font-headline font-bold text-xs shrink-0">
                {userInitial}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-xs font-semibold text-text-primary truncate">
                  {user?.displayName || 'Supporter'}
                </span>
                <span className="block font-mono text-[10px] uppercase tracking-wider text-text-secondary truncate">
                  {backendRole ? `BACKEND: ${backendRole}` : `LOCAL: ${activeRole.toUpperCase()}`}
                </span>
              </span>
            </button>

            {onLogout && (
              <button
                type="button"
                onClick={onLogout}
                className="w-full flex items-center justify-center gap-2 py-2 rounded-full text-xs font-medium text-[#FDA4AF] bg-[#F43F5E]/10 hover:bg-[#F43F5E]/20 border border-[#F43F5E]/25 transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Sign Out</span>
              </button>
            )}
          </div>
        </aside>
      </div>

      {/* Main Fluid Architectural Content Canvas */}
      <main
        id="main-content"
        className="flex-1 w-full pb-24 lg:pb-12 sx-floodlight-bg"
      >
        <div className="w-full max-w-[1440px] mx-auto sx-animate-enter">
          {children}
        </div>
      </main>

      {/* Whisper-Thin Editorial Footer */}
      <footer className="hidden lg:block border-t border-white/[0.06] bg-[#050608] px-8 py-4">
        <div className="max-w-[1440px] mx-auto flex items-center justify-between gap-4 text-[11px] text-text-secondary">
          <div className="flex items-center gap-2">
            <StadiumXLogo variant="icon" size="xs" decorative />
            <span>StadiumX Digital Twin &amp; Smart Venue Ecosystem</span>
          </div>
          <span className="font-mono text-text-secondary/75">
            Reference 3D Geometry Clearly Separated From Official Seat Inventory
          </span>
        </div>
      </footer>

      {/* Floating Capsule Mobile Bottom Bar */}
      <nav
        aria-label="Mobile quick navigation"
        className="lg:hidden fixed bottom-3 inset-x-3 z-40 h-15 rounded-full bg-[#0C0F16]/95 backdrop-blur-2xl border border-white/[0.12] px-2 flex items-center justify-around shadow-2xl"
      >
        {MOBILE_BOTTOM_NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = item.activeScreens.includes(currentScreen);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigateToScreen(item.id)}
              className={cn(
                'flex flex-col items-center justify-center gap-0.5 px-3 py-1.5 rounded-full transition-all cursor-pointer',
                isActive ? 'text-[#34D399]' : 'text-text-secondary hover:text-text-primary',
              )}
            >
              <Icon className="w-4 h-4" aria-hidden="true" />
              <span className="text-[10px] font-medium">{item.label}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          aria-label="Open all screens menu"
          className="flex flex-col items-center justify-center gap-0.5 px-3 py-1.5 rounded-full text-text-secondary hover:text-text-primary cursor-pointer"
        >
          <Menu className="w-4 h-4" aria-hidden="true" />
          <span className="text-[10px] font-medium">More</span>
        </button>
      </nav>

      <ToastStack toasts={toasts} onDismiss={removeToast} />
    </div>
  );
}
