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
import { StadiumXLogo } from '@/components/StadiumXLogo';
import { StatusBadge } from '@/shared/components/ui';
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
      className="sx-surface rounded-3xl p-2 sm:p-2.5 flex flex-wrap items-center justify-between gap-2.5 border border-white/[0.08]"
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-text-secondary px-2">
          <StadiumXLogo variant="icon" size="xs" decorative />
          <span>Operations Suite:</span>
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
                'px-3.5 py-1.5 rounded-full font-mono text-xs font-semibold tracking-tight transition-colors inline-flex items-center gap-1.5 border cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]',
                isActive
                  ? 'border-[#10B981] bg-[#10B981] text-[#050608] shadow-[0_0_16px_rgba(16,185,129,0.3)]'
                  : 'border-white/[0.1] bg-surface-primary/80 text-text-secondary hover:text-text-primary hover:border-[#10B981]/45',
              )}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {selectedStadium && (
        <StatusBadge tone="info" dot className="font-mono text-[10px] shrink-0">
          {selectedStadium.code} • {selectedStadium.city}
        </StatusBadge>
      )}
    </nav>
  );
}
