import { ReactNode, useEffect, useState } from 'react';
import { cn } from '@/shared/lib/utils';
import { useAppStore } from '@/shared/store/useAppStore';
import type { UserRole } from '@/shared/types';
import {
  Bell,
  Box,
  Building2,
  Database,
  Home as HomeIcon,
  LifeBuoy,
  Settings,
  LayoutDashboard,
  Radio,
  Compass,
  CreditCard,
  ShieldAlert,
  AlertOctagon,
  LogOut,
  Menu,
  X,
  QrCode,
  Calendar,
  Ticket as TicketIcon,
  UserCircle2,
  type LucideIcon,
} from 'lucide-react';
import GlobalAlert from './GlobalAlert';
import { StadiumXLogo } from './StadiumXLogo';

export type NavGroupId = 'discover' | 'matchday' | 'operations';

export interface NavItemConfig {
  id: string;
  label: string;
  icon: LucideIcon;
  activeScreens: readonly string[];
  group: NavGroupId;
  roles?: readonly UserRole[];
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
    icon: HomeIcon,
    activeScreens: ['home'],
    group: 'discover',
  },
  {
    id: 'map',
    label: 'Venue Health',
    icon: Radio,
    activeScreens: ['map'],
    group: 'discover',
  },
  {
    id: 'venues',
    label: 'Venue Explorer',
    icon: Building2,
    activeScreens: ['venues'],
    group: 'discover',
  },
  {
    id: 'nav',
    label: 'Navigation',
    icon: Compass,
    activeScreens: ['nav'],
    group: 'discover',
  },
  {
    id: 'events',
    label: 'Events & Seats',
    icon: Calendar,
    activeScreens: ['events', 'booking'],
    group: 'matchday',
  },
  {
    id: 'tickets',
    label: 'My Tickets',
    icon: TicketIcon,
    activeScreens: ['tickets'],
    group: 'matchday',
  },
  {
    id: 'canteen',
    label: 'Digital Canteen',
    icon: CreditCard,
    activeScreens: ['canteen'],
    group: 'matchday',
  },
  {
    id: 'live',
    label: 'Telemetry',
    icon: ShieldAlert,
    activeScreens: ['live'],
    group: 'matchday',
  },
  {
    id: 'support',
    label: 'Help & Support',
    icon: LifeBuoy,
    activeScreens: ['support'],
    group: 'matchday',
  },
  {
    id: 'profile',
    label: 'Profile & Session',
    icon: UserCircle2,
    activeScreens: ['profile'],
    group: 'matchday',
  },
  {
    id: 'zenith',
    label: 'Command Center',
    icon: LayoutDashboard,
    activeScreens: ['zenith'],
    group: 'operations',
    roles: ['admin', 'staff'],
  },
  {
    id: 'scan',
    label: 'Gate Scanner',
    icon: QrCode,
    activeScreens: ['scan'],
    group: 'operations',
    roles: ['staff', 'admin'],
  },
  {
    id: 'model-governance',
    label: '3D Model Governance',
    icon: Box,
    activeScreens: ['model-governance'],
    group: 'operations',
    roles: ['staff', 'admin'],
  },
  {
    id: 'onboarding',
    label: 'Data Onboarding',
    icon: Database,
    activeScreens: ['onboarding'],
    group: 'operations',
    roles: ['staff', 'admin'],
  },
  {
    id: 'spatial-review',
    label: 'Spatial Review',
    icon: Compass,
    activeScreens: ['spatial-review'],
    group: 'operations',
    roles: ['staff', 'admin'],
  },
];

export function getVisibleSidebarItems(activeRole: UserRole): NavItemConfig[] {
  return SIDEBAR_NAV_ITEMS.filter(
    (item) => !item.roles || item.roles.includes(activeRole),
  );
}

const TOP_BAR_NAV_ITEMS: ReadonlyArray<{
  id: string;
  label: string;
  activeScreens: readonly string[];
}> = [
  { id: 'home', label: 'Home', activeScreens: ['home'] },
  { id: 'events', label: 'Events', activeScreens: ['events', 'booking'] },
  { id: 'map', label: 'Venues', activeScreens: ['map'] },
  { id: 'venues', label: 'Explorer', activeScreens: ['venues'] },
  { id: 'nav', label: 'Navigation', activeScreens: ['nav'] },
  { id: 'canteen', label: 'Digital Canteen', activeScreens: ['canteen'] },
  { id: 'tickets', label: 'My Tickets', activeScreens: ['tickets'] },
];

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

  const visibleNavItems = getVisibleSidebarItems(activeRole);
  const groupOrder: readonly NavGroupId[] = ['discover', 'matchday', 'operations'];

  const handleNavigate = (screen: string) => {
    setCurrentScreen(screen);
    setIsMobileMenuOpen(false);
  };

  const sessionBadgeLabel =
    backendSyncStatus === 'authenticated' && backendRole
      ? `BACKEND: ${backendRole}`
      : `ROLE: ${activeRole.toUpperCase()}`;

  return (
    <div className="flex h-screen w-full bg-[#06090f] sx-floodlight-bg overflow-hidden relative text-on-surface">
      {/* Subtle architectural stadium grid texture */}
      <div className="pointer-events-none fixed inset-0 sx-grid-backdrop opacity-50 z-0" aria-hidden="true" />

      {/* Global Security Alert System Overlay */}
      <GlobalAlert />

      {/* Toast Notification Overlay */}
      <div
        aria-live="polite"
        className="fixed top-20 right-4 sm:right-6 z-50 flex flex-col gap-2 max-w-sm pointer-events-none"
      >
        {toasts.map((toast) => (
          <button
            key={toast.id}
            type="button"
            onClick={() => removeToast(toast.id)}
            className={cn(
              'text-left p-4 rounded-2xl border backdrop-blur-xl shadow-2xl pointer-events-auto cursor-pointer transition-all',
              toast.type === 'error'
                ? 'bg-red-950/90 border-red-500/50 text-red-300'
                : toast.type === 'success'
                  ? 'bg-cyan-950/90 border-cyan-400/50 text-cyan-200'
                  : toast.type === 'warning'
                    ? 'bg-amber-950/90 border-amber-400/50 text-amber-200'
                    : 'bg-zinc-900/95 border-white/15 text-white',
            )}
          >
            <h4 className="font-mono font-bold text-xs uppercase tracking-wider">{toast.title}</h4>
            <p className="text-xs font-body text-zinc-300 mt-1">{toast.message}</p>
          </button>
        ))}
      </div>

      {/* Top Navigation Bar */}
      <header className="fixed top-0 left-0 w-full z-50 flex justify-between items-center px-4 sm:px-8 py-3.5 bg-[#080c14]/80 backdrop-blur-2xl shadow-[0_4px_24px_rgba(0,0,0,0.45)] border-b border-white/10 md:pl-72">
        <div className="flex items-center gap-3 md:gap-8">
          <button
            type="button"
            onClick={() => setIsMobileMenuOpen((open) => !open)}
            aria-label={isMobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={isMobileMenuOpen}
            className="md:hidden p-2 rounded-xl border border-white/10 bg-white/5 text-zinc-200 hover:text-cyan-400 hover:border-cyan-500/40 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
          >
            {isMobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>

          <button
            type="button"
            onClick={() => handleNavigate('home')}
            aria-label="StadiumX Home"
            className="md:hidden flex items-center gap-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 rounded-lg px-1"
          >
            <StadiumXLogo variant="compact" size="xs" decorative />
            <span className="sr-only">STADIUMX</span>
          </button>

          <nav
            aria-label="Primary quick navigation"
            className="hidden lg:flex items-center gap-5 font-headline tracking-tight font-bold uppercase text-xs"
          >
            {TOP_BAR_NAV_ITEMS.map((item) => {
              const isActive = item.activeScreens.includes(currentScreen);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavigate(item.id)}
                  className={cn(
                    'hover:text-white transition-colors relative pb-1.5 pt-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 rounded-sm',
                    isActive
                      ? 'text-cyan-400 border-b-2 border-cyan-400'
                      : 'text-zinc-400',
                  )}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-3 sm:gap-5">
          <div className="flex gap-2.5 sm:gap-3.5 text-zinc-400 items-center">
            <button
              type="button"
              onClick={() => handleNavigate('live')}
              aria-label="Open telemetry and alerts"
              className="p-2 rounded-lg border border-transparent hover:border-white/10 hover:bg-white/5 hover:text-cyan-400 transition-colors relative focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
            >
              <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-red-500 rounded-full animate-pulse" aria-hidden="true" />
              <Bell className="w-4 h-4 sm:w-5 sm:h-5" />
            </button>

            {(activeRole === 'admin' || activeRole === 'staff') && (
              <button
                type="button"
                onClick={() => triggerSimulatedAlert()}
                title="Trigger Simulated Security Alert Demo"
                aria-label="Trigger Simulated Security Alert Demo"
                className="hidden md:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-red-500/30 bg-red-500/10 text-red-300 hover:bg-red-500/20 hover:text-red-200 transition-colors font-mono text-[10px] uppercase tracking-wider focus:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
              >
                <AlertOctagon className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Demo Alert</span>
              </button>
            )}

            <button
              type="button"
              onClick={() =>
                handleNavigate(
                  activeRole === 'admin' || activeRole === 'staff' ? 'zenith' : 'support',
                )
              }
              aria-label={
                activeRole === 'admin' || activeRole === 'staff'
                  ? 'Open Command Center'
                  : 'Open Support'
              }
              className="hidden md:flex p-2 rounded-lg border border-transparent hover:border-white/10 hover:bg-white/5 hover:text-cyan-400 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
            >
              <Settings className="w-4 h-4 sm:w-5 sm:h-5" />
            </button>
          </div>

          <div className="flex items-center gap-3 pl-3 sm:pl-5 border-l border-white/10">
            <button
              type="button"
              onClick={() => handleNavigate('profile')}
              aria-label="Open Profile & Session Diagnostics"
              className="flex items-center gap-2.5 rounded-xl px-2 py-1 border border-transparent hover:border-cyan-400/30 hover:bg-white/5 transition-colors text-right focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
            >
              <div className="hidden sm:flex flex-col items-end">
                <span className="text-xs font-bold text-white uppercase tracking-wider">
                  {user?.displayName || 'USER 01'}
                </span>
                <span className="text-[10px] text-cyan-400 uppercase tracking-widest font-mono font-bold">
                  {sessionBadgeLabel}
                </span>
              </div>
              <span className="w-8 h-8 rounded-lg border border-white/15 bg-white/5 flex items-center justify-center text-cyan-300">
                <UserCircle2 className="w-4 h-4" aria-hidden="true" />
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Navigation Drawer */}
      {isMobileMenuOpen && (
        <div className="md:hidden fixed inset-x-0 top-[64px] bottom-0 z-40 bg-[#070b12]/95 backdrop-blur-2xl border-t border-white/10 overflow-y-auto shadow-2xl">
          <div className="px-6 py-4 border-b border-white/10 bg-[#080c14]/80 flex items-center justify-between">
            <StadiumXLogo
              variant="compact"
              size="sm"
              subtitle="SMART STADIUM ENGINE"
            />
          </div>
          <nav
            aria-label="Mobile navigation"
            className="flex flex-col py-3 font-headline text-xs font-semibold tracking-widest uppercase"
          >
            {groupOrder.map((groupId) => {
              const items = visibleNavItems.filter((item) => item.group === groupId);
              if (items.length === 0) return null;
              return (
                <div key={groupId} className="py-1.5">
                  <div className="px-6 py-1.5 text-[10px] font-mono font-bold tracking-[0.18em] text-zinc-500">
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
                          'w-full px-6 py-3 flex items-center gap-3.5 transition-all duration-200 text-left',
                          isActive
                            ? 'bg-cyan-500/15 text-cyan-300 border-l-4 border-cyan-400'
                            : 'text-zinc-400 hover:text-white hover:bg-white/5',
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

            <div className="px-6 py-4 mt-2 border-t border-white/10">
              <button
                type="button"
                onClick={() => {
                  setIsMobileMenuOpen(false);
                  onLogout?.();
                }}
                className="w-full py-2.5 rounded-xl border border-white/15 bg-white/5 text-zinc-300 hover:text-white flex items-center justify-center gap-2.5 font-mono text-xs uppercase tracking-wider"
              >
                <LogOut className="w-4 h-4" aria-hidden="true" />
                <span>Log Out</span>
              </button>
            </div>
          </nav>
        </div>
      )}

      {/* Desktop Sidebar Navigation Shell */}
      <aside className="hidden md:flex fixed left-0 top-0 h-screen flex-col pt-4 pb-6 bg-[#080c14]/92 backdrop-blur-2xl w-64 border-r border-white/10 shadow-[10px_0_30px_rgba(0,0,0,0.45)] z-40">
        <div className="px-5 py-4 border-b border-white/5">
          <button
            type="button"
            onClick={() => handleNavigate('home')}
            aria-label="StadiumX Smart Stadium Engine Home"
            className="w-full text-left group focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 rounded-xl p-1.5 flex flex-col items-start gap-1.5"
          >
            <StadiumXLogo
              variant="full"
              size="md"
              showWordmark={false}
              imageClassName="w-full max-w-[186px] h-auto transition-transform duration-300 group-hover:scale-[1.02]"
            />
            <span className="sr-only">STADIUMX</span>
            <div className="text-[10px] text-zinc-400 font-mono font-bold tracking-[0.2em] uppercase pl-0.5">
              SMART STADIUM ENGINE
            </div>
          </button>
        </div>

        <nav
          aria-label="Sidebar navigation"
          className="flex-1 overflow-y-auto no-scrollbar flex flex-col py-3 font-headline text-xs font-semibold tracking-wider uppercase"
        >
          {groupOrder.map((groupId) => {
            const items = visibleNavItems.filter((item) => item.group === groupId);
            if (items.length === 0) return null;
            return (
              <div key={groupId} className="mb-3">
                <div className="px-6 py-1.5 text-[10px] font-mono font-bold tracking-[0.18em] text-zinc-500">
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
                        'w-full px-6 py-3 flex items-center gap-3.5 transition-all duration-200 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-cyan-400',
                        isActive
                          ? 'bg-cyan-500/12 text-cyan-400 border-r-4 border-cyan-400'
                          : 'text-zinc-400 hover:text-white hover:bg-white/[0.03]',
                      )}
                    >
                      <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            );
          })}
        </nav>

        <div className="px-5 pt-4 border-t border-white/10">
          <button
            type="button"
            onClick={onLogout}
            className="w-full py-2.5 rounded-xl border border-white/10 bg-white/[0.02] hover:bg-white/10 text-zinc-300 hover:text-white flex items-center justify-center gap-2.5 font-mono text-xs uppercase tracking-wider transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
            <span>Log Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content Workspace */}
      <main className="flex-1 ml-0 md:ml-64 h-full relative z-10 overflow-y-auto overflow-x-hidden pt-[68px] flex flex-col justify-between">
        <div className="flex-1">{children}</div>
        <footer className="border-t border-white/10 bg-[#06090f]/75 px-4 sm:px-8 py-4 mt-8">
          <div className="max-w-[1440px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-3">
            <StadiumXLogo variant="compact" size="xs" subtitle="Smart Stadium Ecosystem" />
            <span className="font-mono text-[10px] uppercase tracking-widest text-zinc-500">
              Provenance-Aware Venue &amp; 3D Digital Twin Platform
            </span>
          </div>
        </footer>
      </main>
    </div>
  );
}
