import { ReactNode, useEffect, useMemo, useState } from 'react';
import {
  AlertOctagon,
  Bell,
  Box,
  Building2,
  Calendar,
  ChevronRight,
  Compass,
  CreditCard,
  Database,
  Globe2,
  Home as HomeIcon,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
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
    shortLabel: 'Stadiums',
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
  events: { group: 'Matchday Companion', title: 'Cricket Matches & Seat Map' },
  booking: { group: 'Matchday Companion', title: 'Seat Selection & Preview' },
  tickets: { group: 'Matchday Companion', title: 'My Tickets & Gate Pass' },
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

const ROLE_DISPLAY_LABEL: Readonly<Record<BackendUserRole, string>> = {
  FAN: 'FAN',
  STAFF: 'STAFF',
  INCIDENT_RESPONDER: 'INCIDENT_RESPONDER',
  COMMAND_ADMIN: 'COMMAND_ADMIN',
};

interface LayoutProps {
  children: ReactNode;
  onLogout?: () => void;
}

export default function Layout({ children, onLogout }: LayoutProps) {
  const {
    currentScreen,
    setCurrentScreen,
    user,
    activeRole,
    backendRole,
    backendSyncStatus,
    toasts,
    removeToast,
    triggerSimulatedAlert,
  } = useAppStore();

  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);

  useEffect(() => {
    if (!isMobileMenuOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsMobileMenuOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isMobileMenuOpen]);

  const visibleNavItems = useMemo(
    () => getVisibleSidebarItems(activeRole, backendRole, backendSyncStatus),
    [activeRole, backendRole, backendSyncStatus],
  );

  const groupOrder: readonly NavGroupId[] = ['discover', 'matchday', 'operations'];

  const handleNavigate = (screen: string) => {
    setCurrentScreen(screen);
    setIsMobileMenuOpen(false);
  };

  const isBackendAuthenticated = backendSyncStatus === 'authenticated' && backendRole != null;
  const isStaffOrCommand = isBackendAuthenticated
    ? backendRole === 'STAFF' || backendRole === 'COMMAND_ADMIN'
    : activeRole === 'staff' || activeRole === 'admin';
  const canViewResponderControls =
    isStaffOrCommand || (isBackendAuthenticated && backendRole === 'INCIDENT_RESPONDER');

  const sessionBadgeLabel =
    isBackendAuthenticated && backendRole
      ? `BACKEND: ${ROLE_DISPLAY_LABEL[backendRole]}`
      : `ROLE: ${activeRole.toUpperCase()}`;

  const screenMeta = SCREEN_CONTEXT_META[currentScreen] ?? {
    group: 'StadiumX',
    title: 'Smart Stadium Ecosystem',
  };

  return (
    <div className="flex h-screen w-full bg-midnight sx-floodlight-bg overflow-hidden relative text-text-primary">
      {/* Subtle architectural stadium grid texture */}
      <div
        className="pointer-events-none fixed inset-0 sx-grid-backdrop opacity-40 z-0"
        aria-hidden="true"
      />

      {/* Global Security Alert System Overlay */}
      <GlobalAlert />

      {/* Toast Notification Overlay */}
      <ToastStack toasts={toasts} onDismiss={removeToast} />

      {/* Top Application Header */}
      <header
        className={cn(
          'fixed top-0 left-0 w-full z-40 flex justify-between items-center gap-3 px-4 sm:px-6 lg:px-8 h-16 bg-[#080D18]/88 backdrop-blur-xl border-b border-[rgba(130,144,168,0.16)] transition-[padding] duration-200',
          isSidebarCollapsed ? 'md:pl-24' : 'md:pl-[17.5rem]',
        )}
      >
        <div className="flex items-center gap-2.5 sm:gap-4 min-w-0">
          <button
            type="button"
            onClick={() => setIsMobileMenuOpen((open) => !open)}
            aria-label={isMobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={isMobileMenuOpen}
            className="md:hidden p-2 rounded-xl border border-[rgba(130,144,168,0.22)] bg-surface-primary text-text-primary hover:text-[#00D9FF] hover:border-[#00D9FF]/40 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00D9FF]"
          >
            {isMobileMenuOpen ? (
              <X className="w-5 h-5" aria-hidden="true" />
            ) : (
              <Menu className="w-5 h-5" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={() => handleNavigate('home')}
            aria-label="StadiumX Home"
            className="md:hidden flex items-center gap-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00D9FF] rounded-lg px-1"
          >
            <StadiumXLogo variant="compact" size="xs" decorative />
            <span className="sr-only">STADIUMX</span>
          </button>

          {/* Contextual Breadcrumb */}
          <div className="hidden sm:flex md:flex items-center gap-1.5 text-xs min-w-0 truncate">
            {currentScreen !== 'home' ? (
              <button
                type="button"
                onClick={() => handleNavigate('home')}
                className="text-text-secondary hover:text-[#00D9FF] transition-colors font-medium truncate focus:outline-none focus-visible:underline"
              >
                {screenMeta.group}
              </button>
            ) : (
              <span className="text-text-secondary font-medium truncate">
                {screenMeta.group}
              </span>
            )}
            <ChevronRight
              className="w-3.5 h-3.5 text-text-secondary/60 shrink-0"
              aria-hidden="true"
            />
            <span className="font-headline font-semibold text-text-primary truncate">
              {screenMeta.title}
            </span>
          </div>

          {/* Desktop Quick Jump Links */}
          <nav
            aria-label="Primary quick navigation"
            className="hidden xl:flex items-center gap-4 pl-4 ml-2 border-l border-[rgba(130,144,168,0.18)] font-headline tracking-tight font-semibold text-xs"
          >
            {TOP_BAR_NAV_ITEMS.map((item) => {
              const isActive = item.activeScreens.includes(currentScreen);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavigate(item.id)}
                  className={cn(
                    'transition-colors relative pb-1.5 pt-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00D9FF] rounded-sm cursor-pointer',
                    isActive
                      ? 'text-[#00D9FF] border-b-2 border-cyan-400'
                      : 'text-text-secondary hover:text-text-primary',
                  )}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Right Header Utilities */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <button
            type="button"
            onClick={() => handleNavigate('live')}
            aria-label="Open matchday alerts"
            className="p-2 rounded-xl border border-transparent hover:border-[rgba(130,144,168,0.24)] hover:bg-surface-secondary text-text-secondary hover:text-[#00D9FF] transition-colors relative focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00D9FF]"
          >
            <span
              className="w-2 h-2 rounded-full bg-[#00D9FF] absolute top-2 right-2"
              aria-hidden="true"
            />
            <Bell className="w-4 h-4 sm:w-5 sm:h-5" aria-hidden="true" />
          </button>

          {canViewResponderControls && (
            <button
              type="button"
              onClick={() => triggerSimulatedAlert()}
              title="Trigger Simulated Security Alert Demo"
              aria-label="Trigger Simulated Security Alert Demo"
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-[#FFB547]/35 bg-[#FFB547]/10 text-[#FFD796] hover:bg-[#FFB547]/20 transition-colors font-mono text-[11px] font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFB547]"
            >
              <AlertOctagon className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Alert Drill</span>
            </button>
          )}

          <DropdownMenu
            triggerLabel="Account menu"
            triggerContent={
              <span className="flex items-center gap-2.5 text-left">
                <span className="hidden sm:flex flex-col items-end leading-tight">
                  <span className="text-xs font-semibold text-text-primary max-w-28 truncate">
                    {user?.displayName || 'Supporter'}
                  </span>
                  <span className="text-[10px] font-mono text-[#00D9FF] tracking-wide">
                    {sessionBadgeLabel}
                  </span>
                </span>
                <span className="w-7 h-7 rounded-lg bg-surface-secondary border border-[rgba(130,144,168,0.26)] flex items-center justify-center text-[#00D9FF]">
                  <UserCircle2 className="w-4 h-4" aria-hidden="true" />
                </span>
              </span>
            }
            items={[
              {
                id: 'profile',
                label: 'Profile & Session',
                description: 'Identity & connected access level',
                icon: <UserCircle2 className="w-4 h-4 text-[#00D9FF]" aria-hidden="true" />,
                onSelect: () => handleNavigate('profile'),
              },
              {
                id: 'tickets',
                label: 'My Tickets & Passes',
                description: 'QR entry codes and stand routes',
                icon: <TicketIcon className="w-4 h-4 text-[#16C784]" aria-hidden="true" />,
                onSelect: () => handleNavigate('tickets'),
              },
              {
                id: 'support',
                label: 'Help & Support',
                description: 'Matchday assistance and feedback',
                icon: <LifeBuoy className="w-4 h-4 text-[#A78BFA]" aria-hidden="true" />,
                onSelect: () => handleNavigate('support'),
              },
              ...(onLogout
                ? [
                    {
                      id: 'logout',
                      label: 'Log Out',
                      description: 'Close current StadiumX session',
                      icon: <LogOut className="w-4 h-4" aria-hidden="true" />,
                      danger: true,
                      onSelect: onLogout,
                    },
                  ]
                : []),
            ]}
          />
        </div>
      </header>

      {/* Mobile Navigation Drawer */}
      {isMobileMenuOpen && (
        <div
          className="md:hidden fixed inset-x-0 top-16 bottom-0 z-50 bg-[#080D18]/96 backdrop-blur-2xl border-t border-[rgba(130,144,168,0.18)] overflow-y-auto shadow-2xl"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile menu"
        >
          <div className="px-5 py-4 border-b border-[rgba(130,144,168,0.16)] flex items-center justify-between gap-3 bg-surface-primary/60">
            <StadiumXLogo
              variant="compact"
              size="sm"
              subtitle="Beyond the Stadium. Into the Experience."
            />
          </div>

          <nav aria-label="Mobile navigation" className="flex flex-col py-3">
            {groupOrder.map((groupId) => {
              const items = visibleNavItems.filter((item) => item.group === groupId);
              if (items.length === 0) return null;
              return (
                <div key={groupId} className="py-1.5">
                  <div className="px-5 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-text-secondary">
                    {NAV_GROUP_LABELS[groupId]}
                  </div>
                  {items.map((item) => {
                    const Icon = item.icon;
                    const isActive = item.activeScreens.includes(currentScreen);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleNavigate(item.id)}
                        className={cn(
                          'w-full px-5 py-3 flex items-center gap-3 text-left text-sm font-medium transition-colors',
                          isActive
                            ? 'bg-[#00D9FF]/12 text-[#00D9FF] border-l-4 border-cyan-400'
                            : 'text-text-secondary hover:text-text-primary hover:bg-white/[0.04]',
                        )}
                      >
                        <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              );
            })}

            {onLogout && (
              <div className="px-5 py-4 mt-2 border-t border-[rgba(130,144,168,0.16)]">
                <button
                  type="button"
                  onClick={() => {
                    setIsMobileMenuOpen(false);
                    onLogout();
                  }}
                  className="w-full py-2.5 rounded-xl border border-[rgba(130,144,168,0.22)] bg-surface-primary text-text-primary hover:bg-surface-secondary flex items-center justify-center gap-2 text-sm font-medium"
                >
                  <LogOut className="w-4 h-4" aria-hidden="true" />
                  <span>Log Out</span>
                </button>
              </div>
            )}
          </nav>
        </div>
      )}

      {/* Desktop Sidebar Navigation Shell */}
      <aside
        className={cn(
          'hidden md:flex fixed left-0 top-0 h-screen flex-col bg-[#080D18]/95 backdrop-blur-2xl border-r border-[rgba(130,144,168,0.16)] z-40 transition-[width] duration-200',
          isSidebarCollapsed ? 'w-20' : 'w-64',
        )}
      >
        <div
          className={cn(
            'px-4 py-4 border-b border-[rgba(130,144,168,0.14)] flex items-center',
            isSidebarCollapsed ? 'justify-center flex-col gap-2' : 'justify-between gap-2',
          )}
        >
          <button
            type="button"
            onClick={() => handleNavigate('home')}
            aria-label="StadiumX Beyond the Stadium Home"
            className="text-left group focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00D9FF] rounded-xl p-1 flex flex-col items-start min-w-0"
          >
            {isSidebarCollapsed ? (
              <StadiumXLogo variant="icon" size="sm" decorative />
            ) : (
              <>
                <StadiumXLogo
                  variant="full"
                  size="sm"
                  showWordmark={false}
                  imageClassName="w-full max-w-[164px] h-auto transition-transform duration-200 group-hover:scale-[1.02]"
                />
                <span className="text-[10px] text-text-secondary font-mono tracking-wider mt-1.5 truncate max-w-full">
                  3D STADIUM DIGITAL TWIN
                </span>
              </>
            )}
            <span className="sr-only">STADIUMX</span>
          </button>

          <button
            type="button"
            onClick={() => setIsSidebarCollapsed((prev) => !prev)}
            aria-label={isSidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="p-1.5 rounded-lg text-text-secondary hover:text-text-primary hover:bg-white/[0.06] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00D9FF]"
          >
            {isSidebarCollapsed ? (
              <PanelLeftOpen className="w-4 h-4" aria-hidden="true" />
            ) : (
              <PanelLeftClose className="w-4 h-4" aria-hidden="true" />
            )}
          </button>
        </div>

        <nav
          aria-label="Sidebar navigation"
          className="flex-1 overflow-y-auto no-scrollbar flex flex-col py-3"
        >
          {groupOrder.map((groupId) => {
            const items = visibleNavItems.filter((item) => item.group === groupId);
            if (items.length === 0) return null;
            return (
              <div key={groupId} className="mb-3">
                {!isSidebarCollapsed && (
                  <div className="px-5 py-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-text-secondary/80">
                    {NAV_GROUP_LABELS[groupId]}
                  </div>
                )}
                {items.map((item) => {
                  const Icon = item.icon;
                  const isActive = item.activeScreens.includes(currentScreen);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleNavigate(item.id)}
                      title={isSidebarCollapsed ? item.label : undefined}
                      className={cn(
                        'w-full py-2.5 flex items-center gap-3 transition-colors duration-150 text-left text-sm font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#00D9FF] cursor-pointer',
                        isSidebarCollapsed ? 'justify-center px-2' : 'px-5',
                        isActive
                          ? 'bg-[#00D9FF]/10 text-[#00D9FF] border-r-4 border-cyan-400'
                          : 'text-text-secondary hover:text-text-primary hover:bg-white/[0.04]',
                      )}
                    >
                      <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                      {!isSidebarCollapsed && (
                        <span className="truncate">{item.label}</span>
                      )}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </nav>

        <div className="p-3.5 border-t border-[rgba(130,144,168,0.14)]">
          <button
            type="button"
            onClick={onLogout}
            title={isSidebarCollapsed ? 'Log Out' : undefined}
            className={cn(
              'w-full py-2.5 rounded-xl border border-[rgba(130,144,168,0.2)] bg-surface-primary hover:bg-surface-secondary text-text-secondary hover:text-text-primary flex items-center justify-center gap-2 text-xs font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00D9FF]',
              isSidebarCollapsed && 'px-2',
            )}
          >
            <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
            {!isSidebarCollapsed && <span>Log Out</span>}
          </button>
        </div>
      </aside>

      {/* Main Content Workspace */}
      <main
        className={cn(
          'flex-1 ml-0 h-full relative z-10 overflow-y-auto overflow-x-hidden pt-16 pb-20 md:pb-0 flex flex-col justify-between transition-[margin] duration-200',
          isSidebarCollapsed ? 'md:ml-20' : 'md:ml-64',
        )}
      >
        <div className="flex-1 w-full">{children}</div>

        <footer className="border-t border-[rgba(130,144,168,0.14)] bg-[#060A13]/85 px-4 sm:px-8 py-4 mt-10">
          <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3">
            <StadiumXLogo
              variant="compact"
              size="xs"
              subtitle="Beyond the Stadium. Into the Experience."
            />
            <span className="text-xs text-text-secondary">
              Cricket-First Interactive 3D Digital Twin &amp; Smart Stadium Ecosystem
            </span>
          </div>
        </footer>
      </main>

      {/* Mobile Touch Bottom Quick-Nav Bar */}
      <nav
        aria-label="Mobile quick actions"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-16 bg-[#080D18]/94 backdrop-blur-xl border-t border-[rgba(130,144,168,0.18)] grid grid-cols-4 px-2"
      >
        {MOBILE_BOTTOM_NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = item.activeScreens.includes(currentScreen);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavigate(item.id)}
              className={cn(
                'flex flex-col items-center justify-center gap-1 rounded-xl text-[11px] font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00D9FF]',
                isActive ? 'text-[#00D9FF]' : 'text-text-secondary hover:text-text-primary',
              )}
            >
              <Icon className="w-4 h-4" aria-hidden="true" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
