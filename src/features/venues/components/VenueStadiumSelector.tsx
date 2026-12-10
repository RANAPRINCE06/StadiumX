import { useMemo, useState } from 'react';
import { Building2, MapPin, Search, Users } from 'lucide-react';
import {
  NavigationErrorAlert,
  NavigationSkeletonBlock,
  NavigationStatusBanner,
} from '@/features/navigation/components/NavigationStatus';
import { cn } from '@/shared/lib/utils';
import type { StadiumDto } from '@/shared/types/venue';

export interface VenueStadiumSelectorProps {
  stadiums: readonly StadiumDto[];
  selectedStadiumId: string | null;
  onSelectStadium: (stadiumId: string) => void;
  isLoading: boolean;
  error: unknown;
}

export function VenueStadiumSelector({
  stadiums,
  selectedStadiumId,
  onSelectStadium,
  isLoading,
  error,
}: VenueStadiumSelectorProps) {
  const [searchTerm, setSearchTerm] = useState('');

  const filteredStadiums = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return stadiums;
    return stadiums.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.code.toLowerCase().includes(q) ||
        s.city.toLowerCase().includes(q),
    );
  }, [stadiums, searchTerm]);

  return (
    <section
      aria-label="Stadium venue selector"
      className="sx-surface rounded-2xl p-5 space-y-4"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
            <Building2 className="w-4 h-4" aria-hidden="true" />
          </div>
          <div>
            <h2 className="font-headline font-bold text-sm uppercase tracking-wider text-white">
              Registered Stadiums
            </h2>
            <p className="text-[11px] font-mono text-zinc-400">
              Spring Boot public spatial catalog
            </p>
          </div>
        </div>
        {stadiums.length > 0 && (
          <span className="text-[10px] font-mono uppercase tracking-widest text-cyan-300 bg-cyan-500/10 border border-cyan-500/25 px-2.5 py-1 rounded-full">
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
          message="No active stadiums were returned by the backend spatial catalog. Verify API connectivity before exploring venue data."
        />
      )}

      {!isLoading && !error && stadiums.length > 0 && (
        <div className="space-y-3">
          {stadiums.length > 1 && (
            <div className="relative">
              <Search
                className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <label htmlFor="venue-stadium-search" className="sr-only">
                Filter registered stadiums
              </label>
              <input
                id="venue-stadium-search"
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Filter by code or city..."
                className="w-full rounded-xl bg-black/50 border border-white/15 pl-8 pr-3 py-2 text-xs font-mono text-white placeholder:text-zinc-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
              />
            </div>
          )}

          <div>
            <label
              htmlFor="venue-explorer-stadium-select"
              className="block text-[10px] font-mono uppercase tracking-widest text-zinc-400 mb-1.5"
            >
              Active Venue
            </label>
            <select
              id="venue-explorer-stadium-select"
              aria-label="Select stadium venue for Venue Explorer"
              value={selectedStadiumId ?? ''}
              onChange={(event) => onSelectStadium(event.target.value)}
              className="w-full rounded-xl bg-black/60 border border-white/15 px-3.5 py-2.5 text-sm text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 focus:border-cyan-400 transition-colors"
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

          {filteredStadiums.length === 0 ? (
            <p className="font-mono text-[11px] text-zinc-400 py-1">
              No registered stadium matches &quot;{searchTerm}&quot;.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-2">
              {filteredStadiums.map((stadium) => {
                const isSelected = stadium.id === selectedStadiumId;
                return (
                  <button
                    key={stadium.id}
                    type="button"
                    onClick={() => onSelectStadium(stadium.id)}
                    aria-pressed={isSelected}
                    className={cn(
                      'w-full text-left rounded-xl border p-3.5 transition-all flex items-start justify-between gap-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400',
                      isSelected
                        ? 'bg-cyan-500/15 border-cyan-400/60 shadow-[0_0_20px_rgba(0,210,255,0.12)]'
                        : 'bg-black/40 border-white/10 hover:border-white/25 hover:bg-white/5',
                    )}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-sm text-white truncate">
                          {stadium.name}
                        </span>
                        <span className="font-mono text-[10px] uppercase tracking-wider px-2 py-0.5 rounded bg-white/10 text-cyan-300">
                          {stadium.code}
                        </span>
                        {stadium.status && (
                          <span className="font-mono text-[10px] uppercase tracking-wider px-2 py-0.5 rounded bg-white/5 text-zinc-300 border border-white/10">
                            {stadium.status}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-zinc-400">
                        <span className="flex items-center gap-1">
                          <MapPin className="w-3 h-3 text-cyan-400" aria-hidden="true" />
                          {stadium.city}
                          {stadium.country ? `, ${stadium.country}` : ''}
                        </span>
                        {stadium.totalCapacity > 0 && (
                          <span className="flex items-center gap-1 font-mono">
                            <Users className="w-3 h-3 text-zinc-400" aria-hidden="true" />
                            {stadium.totalCapacity.toLocaleString()}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
