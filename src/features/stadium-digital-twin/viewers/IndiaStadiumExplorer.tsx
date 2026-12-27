import { lazy, memo, Suspense, useMemo, useState } from 'react';
import {
  Box,
  Compass,
  Filter,
  MapPin,
  Search,
  ShieldCheck,
} from 'lucide-react';
import {
  get3DReadyStadiums,
  getUniqueStatesAndUTs,
  INDIA_STADIUM_REGISTRY,
} from '../registry/indiaStadiumRegistry';
import {
  DEFAULT_INDIA_STADIUM_FILTER,
  filterIndiaStadiums,
  projectIndiaLatLng,
  type IndiaStadiumFilterState,
} from '../registry/indiaStadiumFilters';
import type {
  IndiaStadiumRegistryEntry,
  StadiumClassification,
} from '../registry/stadiumRegistryTypes';
import { Button, StatusBadge, SurfaceCard } from '@/shared/components/ui';
import { cn } from '@/shared/lib/utils';

const LazyMultiStadiumViewer = lazy(() => import('./MultiStadiumDigitalTwinViewer'));

// Simplified schematic India outline polygon projected cleanly in the 420×480 SVG box
const INDIA_OUTLINE_LAT_LNG: readonly [number, number][] = [
  [35.5, 74.0], [34.2, 77.8], [32.2, 78.9], [30.4, 79.8], [28.7, 81.0],
  [27.5, 84.5], [27.0, 88.2], [28.2, 92.2], [27.8, 96.0], [25.6, 94.6],
  [23.2, 93.0], [22.2, 91.5], [22.0, 89.0], [21.0, 86.8], [18.5, 84.2],
  [16.0, 81.2], [13.1, 80.3], [10.0, 79.8], [8.1, 77.5], [9.8, 76.2],
  [12.9, 74.8], [15.5, 73.7], [18.9, 72.8], [21.2, 72.6], [20.7, 70.4],
  [22.4, 69.0], [23.8, 68.5], [24.6, 70.5], [27.0, 70.0], [29.8, 73.8],
  [32.4, 74.4], [34.2, 73.7],
];

const CLASSIFICATION_LABEL: Readonly<Record<StadiumClassification, string>> = {
  ACTIVE_INTERNATIONAL: 'International',
  ACTIVE_DOMESTIC: 'Domestic',
  HISTORICAL: 'Historical',
  UNDER_CONSTRUCTION: 'Under Construction',
  UNVERIFIED: 'Unverified',
};

export interface IndiaStadiumExplorerProps {
  onClose?: () => void;
}

function IndiaStadiumExplorerComponent({ onClose }: IndiaStadiumExplorerProps) {
  const [filter, setFilter] = useState<IndiaStadiumFilterState>(DEFAULT_INDIA_STADIUM_FILTER);
  const [selectedId, setSelectedId] = useState<string>('ind-nms-ahm');
  const [active3DStadium, setActive3DStadium] = useState<IndiaStadiumRegistryEntry | null>(null);

  const states = useMemo(() => getUniqueStatesAndUTs(), []);
  const readyCount = useMemo(() => get3DReadyStadiums().length, []);
  const filtered = useMemo(
    () => filterIndiaStadiums(INDIA_STADIUM_REGISTRY, filter),
    [filter],
  );

  const selectedStadium =
    filtered.find((s) => s.id === selectedId) ??
    INDIA_STADIUM_REGISTRY.find((s) => s.id === selectedId) ??
    filtered[0] ??
    null;

  const outlinePath = useMemo(() => {
    return INDIA_OUTLINE_LAT_LNG.map(([lat, lng], idx) => {
      const { x, y } = projectIndiaLatLng(lat, lng);
      return `${idx === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
    }).join(' ') + ' Z';
  }, []);

  if (active3DStadium) {
    return (
      <Suspense
        fallback={
          <div className="h-[520px] rounded-2xl border border-white/10 bg-[#05080F] flex items-center justify-center text-xs text-text-secondary">
            Loading {active3DStadium.officialName} 3D Digital Twin...
          </div>
        }
      >
        <LazyMultiStadiumViewer
          stadium={active3DStadium}
          onBackToExplorer={() => setActive3DStadium(null)}
        />
      </Suspense>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <SurfaceCard tone="elevated" padding="md" className="border-[#10B981]/30 space-y-3">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge tone="success" icon={<ShieldCheck className="w-3 h-3" aria-hidden="true" />}>
                {readyCount} Venues 3D_READY
              </StatusBadge>
              <StatusBadge tone="info">
                {INDIA_STADIUM_REGISTRY.length} Indian Venues Cataloged
              </StatusBadge>
              <StatusBadge tone="neutral">{states.length} States / UTs</StatusBadge>
            </div>
            <h2 className="font-headline text-xl font-bold text-white">
              India Cricket Stadium Digital Twin Atlas
            </h2>
            <p className="text-xs text-text-secondary max-w-3xl">
              Explore researched cricket stadiums across India with real geographic coordinates, sourced capacities, and provenance disclosures. Only venues with dedicated reconstructed architecture are marked <strong className="font-mono text-[#A7F3D0]">3D_READY</strong>.
            </p>
          </div>
          {onClose && (
            <Button variant="secondary" size="sm" onClick={onClose}>
              Back to Venue Catalog
            </Button>
          )}
        </div>

        {/* Search & Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-2">
          <label className="relative flex items-center">
            <Search className="w-3.5 h-3.5 text-text-secondary absolute left-3" aria-hidden="true" />
            <input
              type="text"
              value={filter.query}
              onChange={(e) => setFilter((f) => ({ ...f, query: e.target.value }))}
              placeholder="Search stadium, city, or code..."
              aria-label="Search Indian cricket stadiums"
              className="w-full rounded-xl border border-white/10 bg-[#0A101B] pl-9 pr-3 py-2 text-xs text-white placeholder:text-text-secondary focus:outline-none focus:border-[#10B981]/50"
            />
          </label>

          <select
            value={filter.stateOrUT}
            onChange={(e) => setFilter((f) => ({ ...f, stateOrUT: e.target.value }))}
            aria-label="Filter by state or union territory"
            className="rounded-xl border border-white/10 bg-[#0A101B] px-3 py-2 text-xs text-white focus:outline-none focus:border-[#10B981]/50"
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
            aria-label="Filter by venue classification"
            className="rounded-xl border border-white/10 bg-[#0A101B] px-3 py-2 text-xs text-white focus:outline-none focus:border-[#10B981]/50"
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
              'inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition cursor-pointer',
              filter.modelStatus === '3D_READY'
                ? 'bg-[#10B981]/20 border-[#10B981]/50 text-[#A7F3D0]'
                : 'bg-[#0A101B] border-white/10 text-text-secondary hover:text-white',
            )}
          >
            <Filter className="w-3.5 h-3.5" aria-hidden="true" />
            {filter.modelStatus === '3D_READY' ? 'Showing 3D_READY Only' : 'Show 3D_READY Only'}
          </button>
        </div>
      </SurfaceCard>

      {/* Interactive India Map + Selected Venue Spotlight */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <SurfaceCard tone="default" padding="md" className="lg:col-span-5 flex flex-col items-center space-y-2">
          <div className="w-full flex items-center justify-between text-xs">
            <span className="font-headline font-semibold text-white flex items-center gap-1.5">
              <Compass className="w-4 h-4 text-[#10B981]" aria-hidden="true" />
              Interactive India Venue Map
            </span>
            <span className="text-[11px] text-text-secondary">
              {filtered.length} shown
            </span>
          </div>

          <svg
            viewBox="0 0 420 480"
            role="img"
            aria-label="Interactive map of Indian cricket stadiums"
            className="w-full max-w-[380px] rounded-xl border border-white/[0.06] bg-[#060B14]"
          >
            {/* Subtle schematic India landmass */}
            <path
              d={outlinePath}
              fill="#0E1B2B"
              stroke="#1E3A5F"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            {filtered.map((entry) => {
              const { x, y } = projectIndiaLatLng(
                entry.coordinates.value.lat,
                entry.coordinates.value.lng,
              );
              const isReady = entry.modelStatus === '3D_READY';
              const isSelected = selectedStadium?.id === entry.id;
              return (
                <g
                  key={entry.id}
                  transform={`translate(${x}, ${y})`}
                  onClick={() => setSelectedId(entry.id)}
                  style={{ cursor: 'pointer' }}
                >
                  {isReady && (
                    <circle
                      r={isSelected ? 12 : 9}
                      fill="#10B981"
                      fillOpacity={0.22}
                    />
                  )}
                  <circle
                    r={isSelected ? 6 : isReady ? 4.8 : 3.2}
                    fill={isReady ? '#10B981' : isSelected ? '#38BDF8' : '#64748B'}
                    stroke={isSelected ? '#FFFFFF' : '#060B14'}
                    strokeWidth={isSelected ? 1.8 : 0.9}
                  />
                  <title>{`${entry.officialName} (${entry.city}, ${entry.stateOrUT}) — ${entry.modelStatus}`}</title>
                </g>
              );
            })}
          </svg>

          <div className="flex flex-wrap items-center justify-center gap-4 text-[10px] text-text-secondary">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#10B981]" />
              3D_READY ({readyCount})
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#64748B]" />
              RESEARCHED_ONLY ({INDIA_STADIUM_REGISTRY.length - readyCount})
            </span>
          </div>
        </SurfaceCard>

        {/* Stadium Cards & Selected Spotlight */}
        <div className="lg:col-span-7 space-y-4">
          {selectedStadium && (
            <SurfaceCard tone="elevated" padding="md" className="border-[#38BDF8]/30 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge
                      tone={selectedStadium.modelStatus === '3D_READY' ? 'success' : 'neutral'}
                    >
                      {selectedStadium.modelStatus}
                    </StatusBadge>
                    <StatusBadge tone="info">
                      {CLASSIFICATION_LABEL[selectedStadium.classification]}
                    </StatusBadge>
                    <span className="font-mono text-[10px] text-text-secondary">
                      {selectedStadium.code}
                    </span>
                  </div>
                  <h3 className="font-headline text-base font-bold text-white">
                    {selectedStadium.officialName}
                  </h3>
                  <p className="text-xs text-text-secondary flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-[#38BDF8]" aria-hidden="true" />
                    {selectedStadium.city}, {selectedStadium.stateOrUT} •{' '}
                    {selectedStadium.operatorOrAssociation}
                  </p>
                </div>

                {selectedStadium.modelStatus === '3D_READY' ? (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => setActive3DStadium(selectedStadium)}
                    leftIcon={<Box className="w-4 h-4" aria-hidden="true" />}
                  >
                    Open 3D Digital Twin
                  </Button>
                ) : (
                  <Button variant="secondary" size="sm" disabled>
                    3D Twin Pending
                  </Button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
                <div className="rounded-lg bg-white/[0.04] p-2.5">
                  <div className="text-text-secondary">Capacity</div>
                  <div className="font-mono font-bold text-white">
                    {selectedStadium.capacity.value !== null
                      ? selectedStadium.capacity.value.toLocaleString('en-US')
                      : 'Unavailable'}
                  </div>
                  <div className="text-[10px] text-text-secondary truncate" title={selectedStadium.capacity.source}>
                    {selectedStadium.capacity.confidence}
                  </div>
                </div>
                <div className="rounded-lg bg-white/[0.04] p-2.5">
                  <div className="text-text-secondary">Boundary (Sq / Str)</div>
                  <div className="font-mono font-bold text-white">
                    {selectedStadium.boundaryDimensions.squareMeters &&
                    selectedStadium.boundaryDimensions.straightMeters
                      ? `${selectedStadium.boundaryDimensions.squareMeters}m / ${selectedStadium.boundaryDimensions.straightMeters}m`
                      : 'Unavailable'}
                  </div>
                  <div className="text-[10px] text-text-secondary">
                    {selectedStadium.boundaryDimensions.confidence}
                  </div>
                </div>
                <div className="rounded-lg bg-white/[0.04] p-2.5">
                  <div className="text-text-secondary">Tiers / Roof</div>
                  <div className="font-semibold text-white">
                    {selectedStadium.tiersCount ? `${selectedStadium.tiersCount}-Tier` : 'Unknown'}
                  </div>
                  <div className="text-[10px] text-text-secondary truncate" title={selectedStadium.roofStructure}>
                    {selectedStadium.roofStructure}
                  </div>
                </div>
              </div>
            </SurfaceCard>
          )}

          {/* Filtered Stadium List */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[370px] overflow-y-auto pr-1">
            {filtered.map((entry) => {
              const isSelected = selectedStadium?.id === entry.id;
              const isReady = entry.modelStatus === '3D_READY';
              return (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => setSelectedId(entry.id)}
                  className={cn(
                    'text-left rounded-xl border p-3 transition cursor-pointer space-y-1',
                    isSelected
                      ? 'border-[#38BDF8]/55 bg-[#38BDF8]/10'
                      : 'border-white/10 bg-white/[0.03] hover:bg-white/[0.06]',
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-xs text-white truncate">
                      {entry.officialName}
                    </span>
                    <span
                      className={cn(
                        'shrink-0 rounded-full px-2 py-0.5 font-mono text-[9px] font-semibold',
                        isReady
                          ? 'bg-[#10B981]/20 text-[#A7F3D0]'
                          : 'bg-white/10 text-text-secondary',
                      )}
                    >
                      {isReady ? '3D_READY' : 'RESEARCHED'}
                    </span>
                  </div>
                  <div className="text-[11px] text-text-secondary">
                    {entry.city}, {entry.stateOrUT}
                  </div>
                  <div className="text-[10px] text-text-secondary flex items-center justify-between">
                    <span>{CLASSIFICATION_LABEL[entry.classification]}</span>
                    <span className="font-mono">
                      {entry.capacity.value !== null
                        ? `${entry.capacity.value.toLocaleString('en-US')} cap`
                        : 'Cap N/A'}
                    </span>
                  </div>
                </button>
              );
            })}
            {filtered.length === 0 && (
              <div className="col-span-2 rounded-xl border border-white/10 p-6 text-center text-xs text-text-secondary">
                No stadiums match your current filter.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export const IndiaStadiumExplorer = memo(IndiaStadiumExplorerComponent);
export default IndiaStadiumExplorer;
