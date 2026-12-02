import { Accessibility, Footprints, Lock, ShieldCheck, Siren } from 'lucide-react';
import { cn } from '@/shared/lib/utils';
import type { TravelMode } from '@/shared/types/navigation';
import { BackendAuthSnapshot, canUsePrivilegedTravelMode } from '../navigationUtils';

interface TravelModeOption {
  mode: TravelMode;
  label: string;
  description: string;
  privileged: boolean;
}

const TRAVEL_MODE_OPTIONS: readonly TravelModeOption[] = [
  {
    mode: 'WALK',
    label: 'Standard Walk',
    description: 'Shortest concourse, stair, and escalator walkways',
    privileged: false,
  },
  {
    mode: 'WHEELCHAIR',
    label: 'Step-Free / Wheelchair',
    description: 'Enforces accessible elevators and ramps; avoids stairs',
    privileged: false,
  },
  {
    mode: 'STAFF_ONLY',
    label: 'Staff Service Corridors',
    description: 'Includes restricted operational and back-of-house corridors',
    privileged: true,
  },
  {
    mode: 'EMERGENCY',
    label: 'Emergency Evacuation',
    description: 'Permits emergency egress corridors for authorized responders',
    privileged: true,
  },
];

function getModeIcon(mode: TravelMode) {
  switch (mode) {
    case 'WALK':
      return Footprints;
    case 'WHEELCHAIR':
      return Accessibility;
    case 'STAFF_ONLY':
      return ShieldCheck;
    case 'EMERGENCY':
      return Siren;
  }
}

export interface TravelModeSelectorProps {
  selectedMode: TravelMode;
  onSelectMode: (mode: TravelMode) => void;
  auth: BackendAuthSnapshot;
}

export function TravelModeSelector({
  selectedMode,
  onSelectMode,
  auth,
}: TravelModeSelectorProps) {
  return (
    <section className="glass-panel rounded-2xl p-5 border border-white/10 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="font-headline font-bold text-sm uppercase tracking-wider text-white">
            3. Travel Mode
          </h2>
          <p className="text-[11px] font-mono text-zinc-400">
            Accessibility & corridor policy enforced by Spring Boot
          </p>
        </div>
        <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-400 bg-black/50 border border-white/10 px-2.5 py-1 rounded-full">
          {auth.backendSyncStatus === 'authenticated' && auth.backendRole
            ? `Backend: ${auth.backendRole}`
            : 'Public Mode'}
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5" role="radiogroup" aria-label="Travel Mode">
        {TRAVEL_MODE_OPTIONS.map((option) => {
          const allowed = canUsePrivilegedTravelMode(option.mode, auth);
          const selected = selectedMode === option.mode;
          const Icon = getModeIcon(option.mode);

          return (
            <button
              key={option.mode}
              type="button"
              role="radio"
              aria-checked={selected}
              disabled={!allowed}
              onClick={() => {
                if (allowed) {
                  onSelectMode(option.mode);
                }
              }}
              className={cn(
                'text-left rounded-xl border p-3.5 transition-all flex items-start gap-3',
                !allowed &&
                  'opacity-45 cursor-not-allowed bg-black/30 border-white/5',
                allowed &&
                  selected &&
                  'bg-cyan-500/15 border-cyan-400/60 shadow-[0_0_20px_rgba(0,210,255,0.12)]',
                allowed &&
                  !selected &&
                  'bg-black/40 border-white/10 hover:border-white/25 hover:bg-white/5',
              )}
            >
              <div
                className={cn(
                  'w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border',
                  selected
                    ? 'bg-cyan-500/20 border-cyan-400/40 text-cyan-300'
                    : 'bg-white/5 border-white/10 text-zinc-400',
                )}
              >
                <Icon className="w-4 h-4" />
              </div>

              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center justify-between gap-1.5">
                  <span className="text-xs font-bold uppercase tracking-wide text-white">
                    {option.label}
                  </span>
                  {option.privileged && (
                    <span className="inline-flex items-center gap-1 text-[9px] font-mono uppercase px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-300 border border-amber-500/25 shrink-0">
                      {!allowed && <Lock className="w-2.5 h-2.5" />}
                      Operator
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-zinc-400 leading-snug">
                  {option.description}
                </p>
                {!allowed && (
                  <p className="text-[10px] font-mono text-amber-300/80">
                    Requires STAFF, INCIDENT_RESPONDER, or COMMAND_ADMIN backend role
                  </p>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
