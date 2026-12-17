import { Building2, MapPin, Users } from 'lucide-react';
import { cn } from '@/shared/lib/utils';
import type { StadiumDto } from '@/shared/types/navigation';
import { NavigationErrorAlert, NavigationSkeletonBlock, NavigationStatusBanner } from './NavigationStatus';

export interface StadiumSelectorProps {
  stadiums: StadiumDto[];
  selectedStadiumId: string | null;
  onSelectStadium: (stadiumId: string) => void;
  isLoading: boolean;
  error: unknown;
}

export function StadiumSelector({
  stadiums,
  selectedStadiumId,
  onSelectStadium,
  isLoading,
  error,
}: StadiumSelectorProps) {
  return (
    <section className="sx-surface rounded-2xl p-5 border border-[rgba(130,144,168,0.2)] space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-[#10B981]/10 border border-[#10B981]/30 flex items-center justify-center text-[#34D399]">
            <Building2 className="w-4 h-4" />
          </div>
          <div>
            <h2 className="font-headline font-bold text-sm uppercase tracking-wider text-white">
              1. Stadium Venue
            </h2>
            <p className="text-[11px] font-mono text-zinc-400">
              Select a registered venue from Spring Boot spatial catalog
            </p>
          </div>
        </div>
        {stadiums.length > 0 && (
          <span className="text-[10px] font-mono uppercase tracking-widest text-[#34D399] bg-[#10B981]/10 border border-[#10B981]/20 px-2.5 py-1 rounded-full">
            {stadiums.length} {stadiums.length === 1 ? 'Venue' : 'Venues'}
          </span>
        )}
      </div>

      {isLoading && <NavigationSkeletonBlock rows={2} />}

      {!isLoading && error ? <NavigationErrorAlert error={error} /> : null}

      {!isLoading && !error && stadiums.length === 0 && (
        <NavigationStatusBanner
          tone="warning"
          title="No Stadiums Registered"
          message="The backend returned no active stadium venues. Verify Spring Boot API connectivity and Flyway seed migrations."
        />
      )}

      {!isLoading && !error && stadiums.length > 0 && (
        <div className="space-y-3">
          <div>
            <label
              htmlFor="stadium-select"
              className="block text-[10px] font-mono uppercase tracking-widest text-zinc-400 mb-1.5"
            >
              Active Venue
            </label>
            <select
              id="stadium-select"
              aria-label="Select stadium venue"
              value={selectedStadiumId ?? ''}
              onChange={(e) => onSelectStadium(e.target.value)}
              className="w-full rounded-xl bg-black/60 border border-white/15 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#10B981] transition-colors"
            >
              <option value="" disabled>
                Choose a stadium...
              </option>
              {stadiums.map((stadium) => (
                <option key={stadium.id} value={stadium.id}>
                  {stadium.name} ({stadium.code}) — {stadium.city}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 gap-2">
            {stadiums.map((stadium) => {
              const isSelected = stadium.id === selectedStadiumId;
              return (
                <button
                  key={stadium.id}
                  type="button"
                  onClick={() => onSelectStadium(stadium.id)}
                  className={cn(
                    'w-full text-left rounded-xl border p-3.5 transition-all flex items-start justify-between gap-3',
                    isSelected
                      ? 'bg-[#10B981]/15 border-[#10B981]/60 shadow-[0_0_20px_rgba(16,185,129,0.14)]'
                      : 'bg-black/40 border-white/10 hover:border-white/25 hover:bg-white/5',
                  )}
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-sm text-white truncate">
                        {stadium.name}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-white/10 text-[10px] font-mono uppercase text-[#6EE7B7]">
                        {stadium.code}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-zinc-400 font-mono">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3 h-3 text-[#34D399]/70" />
                        {stadium.city}
                        {stadium.country ? `, ${stadium.country}` : ''}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Users className="w-3 h-3 text-[#34D399]/70" />
                        {stadium.totalCapacity.toLocaleString()} cap
                      </span>
                    </div>
                  </div>
                  {stadium.status && (
                    <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-300 border border-emerald-500/20 shrink-0">
                      {stadium.status}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
