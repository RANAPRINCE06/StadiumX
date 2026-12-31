import { lazy, memo, Suspense, useEffect, useMemo, useState } from 'react';
import {
  Box,
  ChevronRight,
  Construction,
  Layers,
  MapPin,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  get3DReadyStadiums,
  getUniqueStatesAndUTs,
  INDIA_STADIUM_REGISTRY,
} from '../registry/indiaStadiumRegistry';
import {
  DEFAULT_INDIA_STADIUM_FILTER,
  filterIndiaStadiums,
  type IndiaStadiumFilterState,
} from '../registry/indiaStadiumFilters';
import type {
  IndiaStadiumRegistryEntry,
  StadiumClassification,
} from '../registry/stadiumRegistryTypes';
import { Button, StatusBadge, SurfaceCard } from '@/shared/components/ui';
import { cn } from '@/shared/lib/utils';

const LazyMultiStadiumViewer = lazy(() => import('./MultiStadiumDigitalTwinViewer'));

const CLASSIFICATION_LABEL: Readonly<Record<StadiumClassification, string>> = {
  ACTIVE_INTERNATIONAL: 'International',
  ACTIVE_DOMESTIC: 'Domestic',
  HISTORICAL: 'Historical',
  UNDER_CONSTRUCTION: 'Under Construction',
  UNVERIFIED: 'Unverified',
};

export interface IndiaStadiumExplorerProps {
  onClose?: () => void;
  initialStadiumId?: string | null;
}

/**
 * Immersive 3D Stadium Explorer (mapless hero architecture).
 *
 * - Lands directly on a live, full-width 3D cricket stadium occupying ~75–85% of the viewport.
 * - Zero geographical map, zero map outline, zero map markers.
 * - Provides a compact horizontal carousel for all 5 3D_READY venues plus a
 *   collapsible searchable drawer covering all 43 registry entries.
 * - RESEARCHED_ONLY venues never render fake generic geometry; they show a
 *   clear "3D MODEL UNDER DEVELOPMENT" stage with sourced research metadata.
 */
function IndiaStadiumExplorerComponent({
  onClose,
  initialStadiumId,
}: IndiaStadiumExplorerProps) {
  const readyVenues = useMemo(() => get3DReadyStadiums(), []);
  const states = useMemo(() => getUniqueStatesAndUTs(), []);

  const [selectedVenueId, setSelectedVenueId] = useState<string>(
    initialStadiumId || readyVenues[0]?.id || 'ind-nms-ahm',
  );
  const [last3DVenueId, setLast3DVenueId] = useState<string>(
    initialStadiumId || readyVenues[0]?.id || 'ind-nms-ahm',
  );

  useEffect(() => {
    if (!initialStadiumId) return;
    const match = INDIA_STADIUM_REGISTRY.find((s) => s.id === initialStadiumId);
    if (!match) return;
    setSelectedVenueId(match.id);
    if (match.modelStatus === '3D_READY') {
      setLast3DVenueId(match.id);
    }
  }, [initialStadiumId]);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [filter, setFilter] = useState<IndiaStadiumFilterState>(DEFAULT_INDIA_STADIUM_FILTER);

  const selectedVenue = useMemo<IndiaStadiumRegistryEntry>(
    () =>
      INDIA_STADIUM_REGISTRY.find((s) => s.id === selectedVenueId) ??
      readyVenues[0] ??
      INDIA_STADIUM_REGISTRY[0],
    [readyVenues, selectedVenueId],
  );

  const filteredRegistry = useMemo(
    () => filterIndiaStadiums(INDIA_STADIUM_REGISTRY, filter),
    [filter],
  );

  const handleSelectVenue = (entry: IndiaStadiumRegistryEntry) => {
    setSelectedVenueId(entry.id);
    if (entry.modelStatus === '3D_READY') {
      setLast3DVenueId(entry.id);
    }
    setIsDrawerOpen(false);
  };

  const handleReturnToLast3D = () => {
    setSelectedVenueId(last3DVenueId);
  };

  return (
    <div
      className="relative space-y-3"
      data-testid="india-stadium-atlas"
    >
      {/* Compact Cinematic Top Bar */}
      <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between rounded-2xl border border-white/10 bg-[#070C16]/90 px-4 py-2.5 backdrop-blur-md">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[#10B981]/15 border border-[#10B981]/35 text-[#34D399]">
              <Box className="w-4 h-4" aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-headline text-sm font-bold text-white leading-tight">
                India 3D Stadium Explorer
              </h2>
              <p className="text-[11px] text-text-secondary leading-tight">
                {readyVenues.length} interactive 3D stadiums • {INDIA_STADIUM_REGISTRY.length} venues cataloged
              </p>
            </div>
          </div>

          <StatusBadge
            tone="success"
            icon={<ShieldCheck className="w-3 h-3" aria-hidden="true" />}
          >
            3D_READY ({readyVenues.length})
          </StatusBadge>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant={isDrawerOpen ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setIsDrawerOpen((open) => !open)}
            leftIcon={<Layers className="w-3.5 h-3.5" aria-hidden="true" />}
            data-testid="toggle-all-venues-drawer"
          >
            {isDrawerOpen ? 'Close Directory' : `All ${INDIA_STADIUM_REGISTRY.length} Venues`}
          </Button>
          {onClose && (
            <Button
              variant="ghost"
              size="sm"
              onClick={onClose}
              leftIcon={<X className="w-3.5 h-3.5" aria-hidden="true" />}
            >
              Exit 3D Explorer
            </Button>
          )}
        </div>
      </div>

      {/* Compact Horizontal 3D-Ready Stadium Carousel */}
      <div
        className="flex gap-2 overflow-x-auto pb-1"
        role="tablist"
        aria-label="3D ready cricket stadiums"
      >
        {readyVenues.map((venue) => {
          const isActive = selectedVenue.id === venue.id;
          return (
            <button
              key={venue.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              data-testid={`hero-stadium-tab-${venue.code}`}
              onClick={() => handleSelectVenue(venue)}
              className={cn(
                'shrink-0 min-w-[205px] rounded-xl border px-3.5 py-2 text-left transition cursor-pointer space-y-0.5',
                isActive
                  ? 'border-[#10B981]/60 bg-[#10B981]/15 shadow-[0_0_24px_rgba(16,185,129,0.16)]'
                  : 'border-white/10 bg-[#0A111D]/85 hover:bg-white/[0.06] hover:border-white/25',
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-xs text-white truncate">
                  {venue.officialName}
                </span>
                <span
                  className={cn(
                    'h-2 w-2 rounded-full shrink-0',
                    isActive ? 'bg-[#34D399]' : 'bg-[#10B981]/50',
                  )}
                />
              </div>
              <div className="flex items-center justify-between gap-2 text-[10px] text-text-secondary">
                <span className="truncate">{venue.city}</span>
                <span className="font-mono text-[#BAE6FD]">
                  {venue.capacity.value !== null
                    ? venue.capacity.value.toLocaleString('en-US')
                    : 'N/A'}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Collapsible Searchable Directory Drawer (All 43 Venues — ZERO map) */}
      {isDrawerOpen && (
        <SurfaceCard
          tone="elevated"
          padding="md"
          data-testid="all-venues-drawer"
          className="border-[#38BDF8]/35 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-headline text-sm font-bold text-white">
                Complete India Stadium Registry ({filteredRegistry.length} of {INDIA_STADIUM_REGISTRY.length})
              </h3>
              <p className="text-[11px] text-text-secondary">
                {readyVenues.length} venues <strong className="font-mono text-[#A7F3D0]">3D_READY</strong> •{' '}
                {INDIA_STADIUM_REGISTRY.length - readyVenues.length} venues{' '}
                <strong className="font-mono text-[#FDE68A]">RESEARCHED_ONLY</strong> (3D model under development)
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsDrawerOpen(false)}
              className="text-xs text-text-secondary hover:text-white cursor-pointer"
            >
              Hide
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            <label className="relative flex items-center">
              <Search className="w-3.5 h-3.5 text-text-secondary absolute left-3" aria-hidden="true" />
              <input
                type="text"
                value={filter.query}
                onChange={(e) => setFilter((f) => ({ ...f, query: e.target.value }))}
                placeholder="Search name, city, state, code..."
                aria-label="Search stadium registry"
                className="w-full rounded-xl border border-white/10 bg-[#070B14] pl-9 pr-3 py-1.5 text-xs text-white placeholder:text-text-secondary focus:outline-none focus:border-[#10B981]/50"
              />
            </label>

            <select
              value={filter.stateOrUT}
              onChange={(e) => setFilter((f) => ({ ...f, stateOrUT: e.target.value }))}
              aria-label="Filter by state or union territory"
              className="rounded-xl border border-white/10 bg-[#070B14] px-3 py-1.5 text-xs text-white focus:outline-none focus:border-[#10B981]/50"
            >
              <option value="ALL">All States & UTs ({states.length})</option>
              {states.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>

            <select
              value={filter.classification}
              onChange={(e) =>
                setFilter((f) => ({
                  ...f,
                  classification: e.target.value as IndiaStadiumFilterState['classification'],
                }))
              }
              aria-label="Filter by classification"
              className="rounded-xl border border-white/10 bg-[#070B14] px-3 py-1.5 text-xs text-white focus:outline-none focus:border-[#10B981]/50"
            >
              <option value="ALL">All Classifications</option>
              <option value="ACTIVE_INTERNATIONAL">Active International</option>
              <option value="ACTIVE_DOMESTIC">Active Domestic / First-Class</option>
              <option value="HISTORICAL">Historical</option>
            </select>

            <button
              type="button"
              onClick={() =>
                setFilter((f) => ({
                  ...f,
                  modelStatus: f.modelStatus === '3D_READY' ? 'ALL' : '3D_READY',
                }))
              }
              className={cn(
                'rounded-xl border px-3 py-1.5 text-xs font-medium cursor-pointer transition',
                filter.modelStatus === '3D_READY'
                  ? 'bg-[#10B981]/20 border-[#10B981]/50 text-[#A7F3D0]'
                  : 'bg-[#070B14] border-white/10 text-text-secondary hover:text-white',
              )}
            >
              {filter.modelStatus === '3D_READY' ? 'Showing 3D_READY Only' : 'Show 3D_READY Only'}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-[300px] overflow-y-auto pr-1">
            {filteredRegistry.map((entry) => {
              const isReady = entry.modelStatus === '3D_READY';
              const isSelected = selectedVenue.id === entry.id;
              return (
                <button
                  key={entry.id}
                  type="button"
                  data-testid={`stadium-card-${entry.code}`}
                  onClick={() => handleSelectVenue(entry)}
                  className={cn(
                    'flex items-center justify-between gap-2 text-left rounded-xl border px-3 py-2 transition cursor-pointer',
                    isSelected
                      ? 'border-[#38BDF8]/55 bg-[#38BDF8]/12'
                      : 'border-white/10 bg-white/[0.03] hover:bg-white/[0.06]',
                  )}
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-xs text-white truncate">
                      {entry.officialName}
                    </div>
                    <div className="text-[10px] text-text-secondary truncate">
                      {entry.city}, {entry.stateOrUT} • {CLASSIFICATION_LABEL[entry.classification]}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span
                      className={cn(
                        'rounded-full px-2 py-0.5 font-mono text-[9px] font-semibold',
                        isReady
                          ? 'bg-[#10B981]/20 text-[#A7F3D0]'
                          : 'bg-[#F59E0B]/15 text-[#FDE68A]',
                      )}
                    >
                      {isReady ? '3D_READY' : 'IN DEV'}
                    </span>
                    <ChevronRight className="w-3.5 h-3.5 text-text-secondary" aria-hidden="true" />
                  </div>
                </button>
              );
            })}
            {filteredRegistry.length === 0 && (
              <div className="col-span-full py-6 text-center text-xs text-text-secondary">
                No venues match your current filter.
              </div>
            )}
          </div>
        </SurfaceCard>
      )}

      {/* Primary Hero 3D Stage (~75–85% of viewport) OR Honest Under-Development Metadata Stage */}
      {selectedVenue.modelStatus === '3D_READY' ? (
        <Suspense
          fallback={
            <div className="h-[72vh] min-h-[560px] w-full rounded-2xl border border-white/10 bg-[#05080F] flex items-center justify-center text-xs text-text-secondary">
              Loading {selectedVenue.officialName} 3D Digital Twin...
            </div>
          }
        >
          <LazyMultiStadiumViewer stadium={selectedVenue} />
        </Suspense>
      ) : (
        <SurfaceCard
          tone="elevated"
          padding="md"
          data-testid="venue-under-development-stage"
          className="border-[#F59E0B]/35 bg-[#070B14] min-h-[520px] flex flex-col items-center justify-center text-center space-y-5 px-6"
        >
          <div className="inline-flex items-center gap-2 rounded-full border border-[#F59E0B]/40 bg-[#F59E0B]/12 px-4 py-1.5 font-mono text-[11px] font-bold tracking-wider text-[#FDE68A]">
            <Construction className="w-4 h-4" aria-hidden="true" />
            3D MODEL UNDER DEVELOPMENT
          </div>

          <div className="space-y-2 max-w-2xl">
            <h3 className="font-headline text-2xl font-bold text-white">
              {selectedVenue.officialName}
            </h3>
            <p className="text-sm text-text-secondary flex items-center justify-center gap-1.5">
              <MapPin className="w-4 h-4 text-[#38BDF8]" aria-hidden="true" />
              {selectedVenue.city}, {selectedVenue.stateOrUT} • {selectedVenue.operatorOrAssociation}
            </p>
            <p className="text-xs text-text-secondary leading-relaxed">
              This venue is cataloged as <strong className="font-mono text-white">RESEARCHED_ONLY</strong>. StadiumX does not substitute generic placeholder stadium models — its dedicated architectural 3D Digital Twin will be reconstructed from verified venue references in an upcoming milestone.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 w-full max-w-2xl text-left text-xs">
            <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
              <div className="text-[10px] text-text-secondary uppercase tracking-wider">Capacity</div>
              <div className="font-mono font-bold text-white mt-0.5">
                {selectedVenue.capacity.value !== null
                  ? selectedVenue.capacity.value.toLocaleString('en-US')
                  : 'Unavailable'}
              </div>
              <div className="text-[10px] text-text-secondary mt-0.5 truncate" title={selectedVenue.capacity.source}>
                {selectedVenue.capacity.confidence}
              </div>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
              <div className="text-[10px] text-text-secondary uppercase tracking-wider">Classification</div>
              <div className="font-semibold text-white mt-0.5">
                {CLASSIFICATION_LABEL[selectedVenue.classification]}
              </div>
              <div className="text-[10px] font-mono text-text-secondary mt-0.5">{selectedVenue.code}</div>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
              <div className="text-[10px] text-text-secondary uppercase tracking-wider">Tiers & Roof</div>
              <div className="font-semibold text-white mt-0.5">
                {selectedVenue.tiersCount ? `${selectedVenue.tiersCount}-Tier` : 'Unknown'}
              </div>
              <div className="text-[10px] text-text-secondary mt-0.5 truncate" title={selectedVenue.roofStructure}>
                {selectedVenue.roofStructure}
              </div>
            </div>
          </div>

          <Button
            variant="primary"
            size="sm"
            onClick={handleReturnToLast3D}
            leftIcon={<Box className="w-4 h-4" aria-hidden="true" />}
          >
            Return to Active 3D Stadium
          </Button>
        </SurfaceCard>
      )}
    </div>
  );
}

export const IndiaStadiumExplorer = memo(IndiaStadiumExplorerComponent);
export default IndiaStadiumExplorer;
