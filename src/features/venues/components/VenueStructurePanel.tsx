import { lazy, Suspense, useState } from 'react';
import { Accessibility, Box, Compass, DoorOpen, Layers, LayoutGrid, Search, Utensils, X } from 'lucide-react';
import { DigitalTwinLoadingState } from '@/features/digital-twin/components/DigitalTwinLoadingState';
import type {
  DigitalTwinOverlayVisibility,
  DigitalTwinViewMode,
  Venue3DModelManifestDto,
} from '@/features/digital-twin/types/digitalTwin';
import {
  NavigationErrorAlert,
  NavigationSkeletonBlock,
  NavigationStatusBanner,
} from '@/features/navigation/components/NavigationStatus';
import { cn } from '@/shared/lib/utils';
import type { StadiumBookingReadinessDto } from '@/features/onboarding/types/onboarding';
import type {
  FacilityType,
  SeatingSectionDto,
  StadiumDto,
  StadiumFacilityDto,
  StadiumLevelDto,
  Venue3DReadinessMetadata,
  VenueCoordinateReferenceState,
  VenueFilteredCollection,
  VenueGateDto,
} from '@/shared/types/venue';
import { filterVenueItemsByLevel } from '../venueExplorerUtils';
import { VenueDataEmptyState, VenueProvenanceBadge } from './VenueProvenanceBadge';
import { VenueSpatialCanvas } from './VenueSpatialCanvas';

const LazyDigitalTwinViewer = lazy(
  () => import('@/features/digital-twin/components/DigitalTwinViewer'),
);

export type VenueStructureTab = 'levels' | 'gates' | 'sections' | 'facilities' | 'spatial';

const FACILITY_FILTER_OPTIONS: ReadonlyArray<{ value: string; label: string }> = [
  { value: '', label: 'All Facility Types' },
  { value: 'RESTROOM_MALE', label: 'Restroom (Male)' },
  { value: 'RESTROOM_FEMALE', label: 'Restroom (Female)' },
  { value: 'RESTROOM_UNISEX', label: 'Restroom (Unisex)' },
  { value: 'RESTROOM_ACCESSIBLE', label: 'Accessible Restroom' },
  { value: 'FOOD_BEVERAGE', label: 'Food & Beverage' },
  { value: 'DRINKING_WATER', label: 'Drinking Water' },
  { value: 'FIRST_AID', label: 'First Aid / Medical' },
  { value: 'MERCHANDISE', label: 'Merchandise' },
  { value: 'PARKING', label: 'Parking' },
  { value: 'SECURITY_BOOTH', label: 'Security Booth' },
  { value: 'PRAYER_ROOM', label: 'Prayer Room' },
  { value: 'HELP_DESK', label: 'Help Desk' },
];

export interface VenueStructurePanelProps {
  stadium: StadiumDto;
  levels: readonly StadiumLevelDto[];
  selectedLevelId: string | null;
  onSelectLevel: (levelId: string | null) => void;
  gatesSummary: VenueFilteredCollection<VenueGateDto> | null;
  sectionsSummary: VenueFilteredCollection<SeatingSectionDto> | null;
  facilitiesSummary: VenueFilteredCollection<StadiumFacilityDto> | null;
  coordinateReferenceState: VenueCoordinateReferenceState | null;
  selectedFacilityType: FacilityType | string;
  onSelectFacilityType: (facilityType: string) => void;
  activeTab?: VenueStructureTab;
  onChangeActiveTab?: (tab: VenueStructureTab) => void;
  readiness3D?: Venue3DReadinessMetadata | null;
  published3DModel?: Venue3DModelManifestDto | null;
  isManifestLoading?: boolean;
  manifestError?: unknown;
  onRetryManifest?: () => void;
  viewMode?: DigitalTwinViewMode;
  onChangeViewMode?: (mode: DigitalTwinViewMode) => void;
  overlayVisibility?: DigitalTwinOverlayVisibility;
  onChangeOverlayVisibility?: (next: DigitalTwinOverlayVisibility) => void;
  webglSupportedOverride?: boolean;
  highlightGateCode?: string | null;
  companionTicketId?: string | null;
  companionSeatLabel?: string | null;
  bookingReadiness?: StadiumBookingReadinessDto | null;
  isLoading: boolean;
  error: unknown;
}

export function VenueStructurePanel({
  stadium,
  levels,
  selectedLevelId,
  onSelectLevel,
  gatesSummary,
  sectionsSummary,
  facilitiesSummary,
  coordinateReferenceState,
  selectedFacilityType,
  onSelectFacilityType,
  activeTab: controlledActiveTab,
  onChangeActiveTab,
  readiness3D = null,
  published3DModel = null,
  isManifestLoading = false,
  manifestError = null,
  onRetryManifest,
  viewMode,
  onChangeViewMode,
  overlayVisibility,
  onChangeOverlayVisibility,
  webglSupportedOverride,
  highlightGateCode = null,
  companionTicketId = null,
  companionSeatLabel = null,
  bookingReadiness = null,
  isLoading,
  error,
}: VenueStructurePanelProps) {
  const [internalActiveTab, setInternalActiveTab] = useState<VenueStructureTab>('levels');
  const [internalViewMode, setInternalViewMode] = useState<DigitalTwinViewMode>('2d');
  const [gateSearchTerm, setGateSearchTerm] = useState('');
  const [selectedGateId, setSelectedGateId] = useState<string | null>(null);
  const [selectedFacilityId, setSelectedFacilityId] = useState<string | null>(null);

  const activeTab = controlledActiveTab ?? internalActiveTab;
  const setActiveTab = (tab: VenueStructureTab) => {
    if (onChangeActiveTab) {
      onChangeActiveTab(tab);
      return;
    }
    setInternalActiveTab(tab);
  };

  const effectiveViewMode = viewMode ?? internalViewMode;
  const handleChangeViewMode = (mode: DigitalTwinViewMode) => {
    if (onChangeViewMode) {
      onChangeViewMode(mode);
      return;
    }
    setInternalViewMode(mode);
  };

  const sortedLevels = [...levels].sort((a, b) => a.levelIndex - b.levelIndex);
  const verifiedGates = filterVenueItemsByLevel(
    gatesSummary?.items ?? [],
    selectedLevelId,
  );
  const filteredVerifiedGates = gateSearchTerm.trim()
    ? verifiedGates.filter(
        (g) =>
          g.name.toLowerCase().includes(gateSearchTerm.trim().toLowerCase()) ||
          g.gateCode.toLowerCase().includes(gateSearchTerm.trim().toLowerCase()) ||
          g.gateType.toLowerCase().includes(gateSearchTerm.trim().toLowerCase()),
      )
    : verifiedGates;
  const selectedGate =
    verifiedGates.find((g) => g.id === selectedGateId) ?? null;

  const verifiedSections = filterVenueItemsByLevel(
    sectionsSummary?.items ?? [],
    selectedLevelId,
  );
  const verifiedFacilities = filterVenueItemsByLevel(
    facilitiesSummary?.items ?? [],
    selectedLevelId,
  );
  const selectedFacility =
    verifiedFacilities.find((f) => f.id === selectedFacilityId) ?? null;

  const tabs: ReadonlyArray<{
    id: VenueStructureTab;
    label: string;
    count?: number;
    icon: typeof Layers;
  }> = [
    { id: 'levels', label: 'Levels', count: sortedLevels.length, icon: Layers },
    { id: 'gates', label: 'Gates', count: verifiedGates.length, icon: DoorOpen },
    { id: 'sections', label: 'Sections', count: verifiedSections.length, icon: LayoutGrid },
    { id: 'facilities', label: 'Facilities', count: verifiedFacilities.length, icon: Utensils },
    { id: 'spatial', label: 'Spatial Geometry', icon: Compass },
  ];

  return (
    <section
      aria-label="Venue structural explorer"
      className="sx-surface rounded-2xl p-6 space-y-5"
    >
      {/* Level Filter Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="font-headline font-semibold text-base text-text-primary">
            Stadium View &amp; Structure
          </h2>
          <p className="text-xs text-text-secondary">
            Switch between the interactive 3D Digital Twin and verified 2D structural layers
          </p>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-end gap-3">
          <div role="group" aria-label="Venue viewing mode" className="inline-flex rounded-full border border-white/[0.12] bg-surface-primary p-1">
            <button
              type="button"
              onClick={() => handleChangeViewMode('2d')}
              aria-pressed={effectiveViewMode === '2d'}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981] cursor-pointer',
                effectiveViewMode === '2d'
                  ? 'bg-[#10B981]/15 text-[#A7F3D0] border border-[#10B981]/45'
                  : 'text-text-secondary hover:text-text-primary border border-transparent',
              )}
            >
              <Compass className="w-3.5 h-3.5" aria-hidden="true" />
              <span>2D Spatial View</span>
            </button>
            <button
              type="button"
              onClick={() => handleChangeViewMode('3d')}
              aria-pressed={effectiveViewMode === '3d'}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981] cursor-pointer',
                effectiveViewMode === '3d'
                  ? 'bg-[#10B981]/15 text-[#A7F3D0] border border-[#10B981]/45'
                  : 'text-text-secondary hover:text-text-primary border border-transparent',
              )}
            >
              <Box className="w-3.5 h-3.5" aria-hidden="true" />
              <span>3D Digital Twin</span>
            </button>
          </div>

          <div className="w-full sm:w-64">
            <label
              htmlFor="venue-level-filter"
              className="block text-xs font-medium text-text-secondary mb-1"
            >
              Level Filter
            </label>
            <select
              id="venue-level-filter"
              aria-label="Filter venue structure by level"
              value={selectedLevelId ?? ''}
              onChange={(e) => onSelectLevel(e.target.value || null)}
              className="w-full rounded-xl bg-black/60 border border-white/15 px-3 py-2 text-xs font-mono text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]"
            >
              <option value="">All Levels ({sortedLevels.length})</option>
              {sortedLevels.map((lvl) => (
                <option key={lvl.id} value={lvl.id}>
                  L{lvl.levelIndex}: {lvl.name} ({lvl.elevationMeters}m)
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Accessible Tab Bar (2D Mode) */}
      {effectiveViewMode === '2d' && (
        <div
          role="tablist"
          aria-label="Venue explorer data categories"
          className="flex flex-wrap gap-2 border-b border-white/10 pb-3"
        >
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-controls={`venue-panel-${tab.id}`}
                id={`venue-tab-${tab.id}`}
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  'inline-flex items-center gap-2 rounded-full px-3.5 py-2 font-mono text-xs font-bold uppercase tracking-wider border transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]',
                  isActive
                    ? 'bg-[#10B981]/20 border-[#10B981]/60 text-[#A7F3D0]'
                    : 'bg-black/40 border-white/10 text-zinc-400 hover:text-white hover:border-white/25',
                )}
              >
                <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{tab.label}</span>
                {typeof tab.count === 'number' && (
                  <span className="rounded bg-black/50 px-1.5 py-0.5 text-[10px]">
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {isLoading && <NavigationSkeletonBlock rows={3} />}

      {!isLoading && error ? <NavigationErrorAlert error={error} /> : null}

      {!isLoading && !error && effectiveViewMode === '3d' && (
        <Suspense fallback={<DigitalTwinLoadingState label="Loading 3D Digital Twin module..." />}>
          <LazyDigitalTwinViewer
            stadium={stadium}
            levels={sortedLevels}
            selectedLevelId={selectedLevelId}
            onSelectLevel={onSelectLevel}
            gates={gatesSummary?.items ?? []}
            facilities={facilitiesSummary?.items ?? []}
            sections={sectionsSummary?.items ?? []}
            overlayVisibility={overlayVisibility}
            onChangeOverlayVisibility={onChangeOverlayVisibility}
            readiness3D={readiness3D}
            coordinateReferenceState={coordinateReferenceState}
            backendManifest={published3DModel}
            isManifestLoading={isManifestLoading}
            manifestError={manifestError}
            onRetryManifest={onRetryManifest}
            onSwitchTo2D={() => handleChangeViewMode('2d')}
            webglSupportedOverride={webglSupportedOverride}
            highlightGateCode={highlightGateCode}
            companionTicketId={companionTicketId}
            companionSeatLabel={companionSeatLabel}
            bookingReadiness={bookingReadiness}
          />
        </Suspense>
      )}

      {!isLoading && !error && effectiveViewMode === '2d' && (
        <div role="tabpanel" id={`venue-panel-${activeTab}`} aria-labelledby={`venue-tab-${activeTab}`}>
          {activeTab === 'levels' && (
            <div className="space-y-3">
              {sortedLevels.length === 0 ? (
                <VenueDataEmptyState
                  availability="empty"
                  entityLabel="Levels"
                  message="No structural levels were returned by the backend for this stadium."
                />
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {sortedLevels.map((lvl) => {
                    const isFocused = selectedLevelId === lvl.id;
                    return (
                      <button
                        key={lvl.id}
                        type="button"
                        onClick={() => onSelectLevel(isFocused ? null : lvl.id)}
                        aria-pressed={isFocused}
                        className={cn(
                          'text-left rounded-2xl border p-4 transition-all space-y-1.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]',
                          isFocused
                            ? 'bg-[#10B981]/15 border-[#10B981]/60'
                            : 'bg-black/40 border-white/10 hover:border-white/25',
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-xs font-bold text-[#6EE7B7]">
                            LEVEL {lvl.levelIndex}
                          </span>
                          <span className="font-mono text-[10px] uppercase px-2 py-0.5 rounded bg-white/10 text-zinc-200">
                            {lvl.elevationMeters}m Elevation
                          </span>
                        </div>
                        <p className="font-semibold text-sm text-white">{lvl.name}</p>
                        <div className="flex flex-wrap gap-2 text-[11px] font-mono text-zinc-400">
                          {lvl.levelType && <span>{lvl.levelType}</span>}
                          {lvl.status && <span>• {lvl.status}</span>}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {activeTab === 'gates' && (
            <div className="space-y-3">
              {verifiedGates.length > 0 && (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="relative w-full sm:w-72">
                    <Search
                      className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <label htmlFor="venue-gate-search" className="sr-only">
                      Filter verified gates
                    </label>
                    <input
                      id="venue-gate-search"
                      type="text"
                      value={gateSearchTerm}
                      onChange={(e) => setGateSearchTerm(e.target.value)}
                      placeholder="Filter gates by code or name..."
                      className="w-full rounded-xl bg-black/50 border border-white/15 pl-8 pr-3 py-2 text-xs font-mono text-white placeholder:text-zinc-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]"
                    />
                  </div>
                  {selectedGate && (
                    <button
                      type="button"
                      onClick={() => setSelectedGateId(null)}
                      className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-black/50 px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-wider text-zinc-300 hover:text-white w-fit"
                    >
                      <X className="w-3 h-3" aria-hidden="true" />
                      Clear Gate Highlight
                    </button>
                  )}
                </div>
              )}

              {selectedGate && (
                <div
                  data-testid="venue-selected-gate-card"
                  className="rounded-xl border border-emerald-400/40 bg-emerald-500/10 p-4 space-y-1.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-emerald-300">
                      SELECTED GATE: {selectedGate.gateCode} — {selectedGate.name}
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveTab('spatial')}
                      className="font-mono text-[10px] uppercase tracking-wider text-[#6EE7B7] hover:underline"
                    >
                      Inspect in Spatial View
                    </button>
                  </div>
                  <p className="font-mono text-[11px] text-zinc-300">
                    {selectedGate.gateType} • {selectedGate.turnstileCount} turnstiles • Status: {selectedGate.status}
                  </p>
                </div>
              )}

              {verifiedGates.length === 0 ? (
                <VenueDataEmptyState
                  availability={gatesSummary?.availability ?? 'empty'}
                  entityLabel="Gates"
                />
              ) : filteredVerifiedGates.length === 0 ? (
                <p className="font-mono text-xs text-zinc-400 py-2">
                  No verified gates match &quot;{gateSearchTerm}&quot;.
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {filteredVerifiedGates.map((gate) => {
                    const isSelected = selectedGateId === gate.id;
                    return (
                      <button
                        key={gate.id}
                        type="button"
                        onClick={() =>
                          setSelectedGateId(isSelected ? null : gate.id)
                        }
                        aria-pressed={isSelected}
                        className={cn(
                          'text-left rounded-2xl border p-4 space-y-2 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]',
                          isSelected
                            ? 'border-emerald-400/60 bg-emerald-500/10'
                            : 'border-white/10 bg-black/40 hover:border-white/25',
                        )}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <span className="font-mono text-xs font-bold text-[#6EE7B7]">
                              {gate.gateCode}
                            </span>
                            <h3 className="font-semibold text-sm text-white">{gate.name}</h3>
                          </div>
                          <VenueProvenanceBadge status={gate.provenanceStatus} compact />
                        </div>
                        <div className="flex flex-wrap gap-2 text-[11px] text-zinc-300 font-mono">
                          <span>{gate.gateType}</span>
                          <span>• {gate.turnstileCount} turnstiles</span>
                          <span>• {gate.status}</span>
                          {gate.isAccessible && (
                            <span className="inline-flex items-center gap-1 text-emerald-300">
                              <Accessibility className="w-3 h-3" aria-hidden="true" />
                              Step-free
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] font-mono text-zinc-400">
                          {gate.localX !== null && gate.localY !== null
                            ? `Local: (${gate.localX.toFixed(1)}m, ${gate.localY.toFixed(1)}m)`
                            : 'Local coordinates unavailable'}
                        </p>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {activeTab === 'sections' && (
            <div className="space-y-3">
              <NavigationStatusBanner
                tone="info"
                title="Section Polygon Contract Notice"
                message="SeatingSectionDto provides verified section codes, tiers, and capacities. Boundary polygon coordinates are not exposed by the current public API contract and are never inferred."
              />
              {verifiedSections.length === 0 ? (
                <VenueDataEmptyState
                  availability={sectionsSummary?.availability ?? 'empty'}
                  entityLabel="Seating Sections"
                />
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {verifiedSections.map((section) => (
                    <article
                      key={section.id}
                      className="rounded-xl border border-white/10 bg-black/40 p-4 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="font-mono text-xs font-bold text-[#6EE7B7]">
                            {section.sectionCode}
                          </span>
                          <h3 className="font-semibold text-sm text-white">{section.name}</h3>
                        </div>
                        <VenueProvenanceBadge status={section.provenanceStatus} compact />
                      </div>
                      <div className="flex flex-wrap gap-3 text-[11px] font-mono text-zinc-300">
                        <span>Tier: {section.tier}</span>
                        <span>Capacity: {section.capacity.toLocaleString()}</span>
                        <span>Status: {section.status}</span>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'facilities' && (
            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                <div className="w-full sm:w-72">
                  <label
                    htmlFor="venue-facility-type-filter"
                    className="block text-[10px] font-mono uppercase tracking-widest text-zinc-400 mb-1"
                  >
                    Facility Category
                  </label>
                  <select
                    id="venue-facility-type-filter"
                    aria-label="Filter facilities by category"
                    value={selectedFacilityType}
                    onChange={(e) => onSelectFacilityType(e.target.value)}
                    className="w-full rounded-xl bg-black/60 border border-white/15 px-3 py-2 text-xs font-mono text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]"
                  >
                    {FACILITY_FILTER_OPTIONS.map((opt) => (
                      <option key={opt.value || 'ALL'} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {selectedFacility && (
                <div
                  data-testid="venue-selected-facility-card"
                  className="rounded-xl border border-emerald-400/40 bg-emerald-500/10 p-4 space-y-1.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-emerald-300">
                      SELECTED FACILITY: {selectedFacility.name} ({selectedFacility.facilityType})
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedFacilityId(null)}
                      className="font-mono text-[10px] uppercase tracking-wider text-zinc-300 hover:text-white"
                    >
                      Clear Highlight
                    </button>
                  </div>
                  <p className="font-mono text-[11px] text-zinc-300">
                    Status: {selectedFacility.operatingStatus}
                    {selectedFacility.accessibilityAttributes
                      ? ` • ${selectedFacility.accessibilityAttributes}`
                      : ''}
                  </p>
                </div>
              )}

              {verifiedFacilities.length === 0 ? (
                <VenueDataEmptyState
                  availability={facilitiesSummary?.availability ?? 'empty'}
                  entityLabel="Facilities"
                />
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {verifiedFacilities.map((facility) => {
                    const isSelected = selectedFacilityId === facility.id;
                    return (
                      <button
                        key={facility.id}
                        type="button"
                        onClick={() =>
                          setSelectedFacilityId(isSelected ? null : facility.id)
                        }
                        aria-pressed={isSelected}
                        className={cn(
                          'text-left rounded-2xl border p-4 space-y-2 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]',
                          isSelected
                            ? 'border-emerald-400/60 bg-emerald-500/10'
                            : 'border-white/10 bg-black/40 hover:border-white/25',
                        )}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <span className="font-mono text-[11px] font-bold text-[#6EE7B7]">
                              {facility.facilityType}
                            </span>
                            <h3 className="font-semibold text-sm text-white">{facility.name}</h3>
                          </div>
                          <VenueProvenanceBadge status={facility.provenanceStatus} compact />
                        </div>
                        <p className="text-[11px] font-mono text-zinc-300">
                          Operating Status: {facility.operatingStatus}
                        </p>
                        <p className="text-[11px] font-mono text-zinc-400">
                          {facility.localX !== null && facility.localY !== null
                            ? `Local: (${facility.localX.toFixed(1)}m, ${facility.localY.toFixed(1)}m)`
                            : 'Coordinates unavailable'}
                        </p>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {activeTab === 'spatial' && (
            <VenueSpatialCanvas
              stadium={stadium}
              levels={sortedLevels}
              selectedLevelId={selectedLevelId}
              gates={gatesSummary?.items ?? []}
              facilities={facilitiesSummary?.items ?? []}
              coordinateReferenceState={coordinateReferenceState}
            />
          )}
        </div>
      )}
    </section>
  );
}
