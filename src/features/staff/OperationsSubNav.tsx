import {
  Box,
  Building2,
  Compass,
  Database,
  LayoutDashboard,
  QrCode,
  Radio,
  UserCircle2,
} from 'lucide-react';
import { cn } from '@/shared/lib/utils';
import { useAppStore } from '@/shared/store/useAppStore';
import type { StadiumDto } from '@/shared/types/venue';

export type OperationsScreenId =
  | 'zenith'
  | 'scan'
  | 'model-governance'
  | 'onboarding'
  | 'spatial-review'
  | 'live'
  | 'venues'
  | 'profile';

interface OperationsSubNavProps {
  activeScreen: OperationsScreenId;
  selectedStadium?: StadiumDto | null;
  onNavigate?: (screen: string) => void;
}

const OPERATIONS_LINKS: ReadonlyArray<{
  id: OperationsScreenId;
  label: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: 'zenith', label: 'Command Center', icon: LayoutDashboard },
  { id: 'scan', label: 'Gate Scanner', icon: QrCode },
  { id: 'model-governance', label: '3D Model Governance', icon: Box },
  { id: 'onboarding', label: 'Data Onboarding', icon: Database },
  { id: 'spatial-review', label: 'Spatial Review', icon: Compass },
  { id: 'live', label: 'Live Alerts', icon: Radio },
  { id: 'venues', label: 'Venue Explorer', icon: Building2 },
  { id: 'profile', label: 'Profile & Session', icon: UserCircle2 },
];

export function OperationsSubNav({
  activeScreen,
  selectedStadium,
  onNavigate,
}: OperationsSubNavProps) {
  const setCurrentScreen = useAppStore((state) => state.setCurrentScreen);
  const setVenueExplorerContext = useAppStore((state) => state.setVenueExplorerContext);
  const setNavigationContext = useAppStore((state) => state.setNavigationContext);

  const handleSwitch = (target: OperationsScreenId) => {
    if (selectedStadium) {
      setVenueExplorerContext({
        stadiumId: selectedStadium.id,
        stadiumCode: selectedStadium.code,
        sourceScreen: 'direct',
      });
      setNavigationContext({
        stadiumId: selectedStadium.id,
        stadiumCode: selectedStadium.code,
        sourceScreen: 'venues',
      });
    }

    if (onNavigate) {
      onNavigate(target);
    } else {
      setCurrentScreen(target);
    }
  };

  return (
    <nav
      aria-label="Staff operations workspaces"
      className="sx-surface rounded-2xl p-2.5 flex flex-wrap items-center gap-2 border border-white/10"
    >
      <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-zinc-400 px-2.5">
        Operations Suite:
      </span>
      {OPERATIONS_LINKS.map((item) => {
        const Icon = item.icon;
        const isActive = item.id === activeScreen;
        return (
          <button
            key={item.id}
            type="button"
            aria-current={isActive ? 'page' : undefined}
            onClick={() => handleSwitch(item.id)}
            className={cn(
              'px-3 py-1.5 rounded-xl font-mono text-xs font-bold uppercase tracking-wider transition-colors inline-flex items-center gap-1.5 border',
              isActive
                ? 'border-cyan-300 bg-cyan-400 text-black'
                : 'border-white/10 bg-white/5 text-zinc-300 hover:text-white hover:border-cyan-400/35',
            )}
          >
            <Icon className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{item.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
