import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Box,
  Building2,
  ChevronDown,
  ChevronUp,
  Compass,
  FlaskConical,
  Info,
  List,
  ShieldCheck,
} from 'lucide-react';
import { Badge, Button as UiButton, Card, Drawer } from '@/components/ui';
import { INDIA_STADIUM_REGISTRY } from '@/features/stadium-digital-twin/registry/indiaStadiumRegistry';
import { useNavigationGraphNodes } from '@/features/navigation/hooks/useNavigationData';
import { DigitalTwinLoadingState } from '@/features/digital-twin/components/DigitalTwinLoadingState';
import {
  NMS_ESTIMATED_REFERENCE_MANIFEST,
  createNmsEstimatedReferenceStadiumDescriptor,
} from '@/features/digital-twin/models/nmsEstimatedReference';
import { NavigationStatusBanner } from '@/features/navigation/components/NavigationStatus';
import { VenueOverviewCard } from '@/features/venues/components/VenueOverviewCard';
import { VenueProvenanceBadge } from '@/features/venues/components/VenueProvenanceBadge';
import { usePublishedDigitalTwinManifest } from '@/features/digital-twin/hooks/useDigitalTwinManifest';
import { usePublicBookingReadiness } from '@/features/onboarding/hooks/useOnboardingData';
import { useAnalyticsDashboard } from '@/features/analytics/hooks/useAnalyticsData';
import {
  buildCrowdOverlayZonesFromOverview,
  buildIntelligenceMarkers,
} from '@/features/analytics/utils/overlayMappers';
import { useOperationsOverview } from '@/features/operations/hooks/useOperationsData';
import { isOperationsAuthorized } from '@/features/staff/operationsUtils';
import { useFanGroups, useStadiumFacilities } from '@/features/fan/hooks/useFanExperience';
import type {
  FanOverlayFacilityPin,
  FanOverlayMeetingPointPin,
} from '@/features/nms-architect-twin/components/FanOverlayLayer';
import {
  DEFAULT_DIGITAL_TWIN_OVERLAY_VISIBILITY,
  type DigitalTwinOverlayVisibility,
  type DigitalTwinViewMode,
} from '@/features/digital-twin/types/digitalTwin';
import { VenueStadiumSelector } from '@/features/venues/components/VenueStadiumSelector';
import {
  VenueStructurePanel,
  type VenueStructureTab,
} from '@/features/venues/components/VenueStructurePanel';
import {
  usePublicSpatialMappings,
  useVenueExplorerData,
  useVenueStadiums,
} from '@/features/venues/hooks/useVenueExplorer';
import {
  resolveExplorerNavigationEligibility,
  resolveVenueExplorerContextStadium,
} from '@/features/venues/venueExplorerUtils';
import { Button, PageHeader, StatusBadge, SurfaceCard } from '@/shared/components/ui';
import { useAppStore } from '@/shared/store/useAppStore';
import { cn } from '@/shared/lib/utils';

const LazyDigitalTwinViewer = lazy(
  () => import('@/features/digital-twin/components/DigitalTwinViewer'),
);
const LazyNmsArchitectTwinViewer = lazy(
  () => import('@/features/nms-architect-twin/components/NmsArchitectTwinViewer'),
);
const LazyNmsV3DigitalTwinViewer = lazy(
  () => import('@/features/nms-architect-twin-v3/components/NmsV3DigitalTwinViewer'),
);
const LazyIndiaStadiumExplorer = lazy(
  () => import('@/features/stadium-digital-twin/viewers/IndiaStadiumExplorer'),
);

export default function VenueExplorer() {
  const backendRole = useAppStore((state) => state.backendRole);
  const backendSyncStatus = useAppStore((state) => state.backendSyncStatus);
  const venueExplorerContext = useAppStore((state) => state.venueExplorerContext);
  const clearVenueExplorerContext = useAppStore(
    (state) => state.clearVenueExplorerContext,
  );
  const setNavigationContext = useAppStore((state) => state.setNavigationContext);
  const setCurrentScreen = useAppStore((state) => state.setCurrentScreen);

  const auth = { backendRole, backendSyncStatus };

  const [selectedStadiumId, setSelectedStadiumId] = useState<string | null>(null);
  const [selectedLevelId, setSelectedLevelId] = useState<string | null>(null);
  const [selectedFacilityType, setSelectedFacilityType] = useState<string>('');
  const [viewMode, setViewMode] = useState<DigitalTwinViewMode>('2d');
  const [activeStructureTab, setActiveStructureTab] =
    useState<VenueStructureTab>('levels');
  const [overlayVisibility, setOverlayVisibility] =
    useState<DigitalTwinOverlayVisibility>(DEFAULT_DIGITAL_TWIN_OVERLAY_VISIBILITY);
  const [contextWarning, setContextWarning] = useState<string | null>(null);
  const [contextSource, setContextSource] = useState<string | null>(null);
  const [highlightGateCode, setHighlightGateCode] = useState<string | null>(null);
  const [highlightSectionCode, setHighlightSectionCode] = useState<string | null>(null);
  const [highlightSeatCode, setHighlightSeatCode] = useState<string | null>(null);
  const [targetSeatLocalCoords, setTargetSeatLocalCoords] = useState<{
    x: number;
    y: number;
    z?: number | null;
  } | null>(null);
  const [companionTicketId, setCompanionTicketId] = useState<string | null>(null);
  const [companionSeatLabel, setCompanionSeatLabel] = useState<string | null>(null);
  const [isStandaloneReferenceOpen, setIsStandaloneReferenceOpen] = useState(false);
  const [isArchitectTwinOpen, setIsArchitectTwinOpen] = useState(false);
  const [isV3TwinOpen, setIsV3TwinOpen] = useState(false);
  const [isIndiaAtlasOpen, setIsIndiaAtlasOpen] = useState(false);
  const [selectedAtlasVenueId, setSelectedAtlasVenueId] = useState<string | null>(null);
  const [isModelInfoOpen, setIsModelInfoOpen] = useState(false);
  const [isVenueDrawerOpen, setIsVenueDrawerOpen] = useState(false);
  const [isTopBarCollapsed, setIsTopBarCollapsed] = useState(false);
  const [venueSearch, setVenueSearch] = useState('');
  const [defaultShowCrowdOverlay, setDefaultShowCrowdOverlay] = useState(false);
  const [defaultShowFanOverlay, setDefaultShowFanOverlay] = useState(false);

  const ready3DVenues = useMemo(
    () => INDIA_STADIUM_REGISTRY.filter((v) => v.modelStatus === '3D_READY'),
    [],
  );

  const filteredDrawerVenues = useMemo(() => {
    const q = venueSearch.trim().toLowerCase();
    const sorted = [...INDIA_STADIUM_REGISTRY].sort((a, b) =>
      a.modelStatus === b.modelStatus
        ? a.officialName.localeCompare(b.officialName)
        : a.modelStatus === '3D_READY'
          ? -1
          : 1,
    );
    if (!q) return sorted;
    return sorted.filter(
      (v) =>
        v.officialName.toLowerCase().includes(q) ||
        v.city.toLowerCase().includes(q) ||
        v.stateOrUT.toLowerCase().includes(q),
    );
  }, [venueSearch]);

  const referenceNmsStadium = useMemo(
    () => createNmsEstimatedReferenceStadiumDescriptor(),
    [],
  );

  const stadiumsQuery = useVenueStadiums();
  const stadiums = stadiumsQuery.data ?? [];
  const effectiveStadiumId = selectedStadiumId ?? (stadiums[0]?.id ?? null);

  useEffect(() => {
    if (!venueExplorerContext || stadiumsQuery.isLoading) {
      return;
    }

    const { stadium, warning } = resolveVenueExplorerContextStadium(
      venueExplorerContext,
      stadiums,
    );
    setContextSource(venueExplorerContext.sourceScreen ?? null);
    setContextWarning(warning);
    setHighlightGateCode(venueExplorerContext.highlightGateCode ?? null);
    setHighlightSectionCode(venueExplorerContext.highlightSectionCode ?? null);
    setHighlightSeatCode(venueExplorerContext.highlightSeatCode ?? null);
    setTargetSeatLocalCoords(venueExplorerContext.targetSeatLocalCoords ?? null);
    setCompanionTicketId(venueExplorerContext.companionTicketId ?? null);
    setCompanionSeatLabel(venueExplorerContext.companionSeatLabel ?? null);

    if (stadium) {
      setSelectedStadiumId(stadium.id);
      setSelectedLevelId(venueExplorerContext.initialLevelId ?? null);
      setSelectedFacilityType(venueExplorerContext.initialFacilityType ?? '');
      if (
        venueExplorerContext.preferArchitectTwin &&
        venueExplorerContext.initialViewMode === '3d'
      ) {
        setIsIndiaAtlasOpen(false);
        setIsStandaloneReferenceOpen(false);
        setIsArchitectTwinOpen(true);
        setDefaultShowCrowdOverlay(Boolean(venueExplorerContext.initialShowCrowdOverlay));
        setDefaultShowFanOverlay(Boolean(venueExplorerContext.initialShowFanOverlay));
      }
    } else if (
      venueExplorerContext.stadiumCode === 'NMS-AHM' &&
      venueExplorerContext.initialViewMode === '3d'
    ) {
      setIsIndiaAtlasOpen(false);
      if (venueExplorerContext.preferArchitectTwin) {
        setIsStandaloneReferenceOpen(false);
        setIsArchitectTwinOpen(true);
      } else {
        setIsArchitectTwinOpen(false);
        setIsStandaloneReferenceOpen(true);
      }
    } else if (
      venueExplorerContext.stadiumCode &&
      venueExplorerContext.initialViewMode === '3d'
    ) {
      const registryMatch = INDIA_STADIUM_REGISTRY.find(
        (v) =>
          v.code.toUpperCase() === venueExplorerContext.stadiumCode!.toUpperCase() &&
          v.modelStatus === '3D_READY',
      );
      if (registryMatch) {
        setIsStandaloneReferenceOpen(false);
        setIsArchitectTwinOpen(false);
        setIsV3TwinOpen(false);
        setSelectedAtlasVenueId(registryMatch.id);
        setIsIndiaAtlasOpen(true);
      }
    }
    if (venueExplorerContext.initialViewMode) {
      setViewMode(venueExplorerContext.initialViewMode);
    }
    if (venueExplorerContext.initialStructureTab) {
      setActiveStructureTab(venueExplorerContext.initialStructureTab);
    }

    clearVenueExplorerContext();
  }, [
    venueExplorerContext,
    stadiumsQuery.isLoading,
    stadiums,
    clearVenueExplorerContext,
  ]);

  const handleSelectStadium = (stadiumId: string) => {
    setSelectedStadiumId(stadiumId);
    setSelectedLevelId(null);
    setSelectedFacilityType('');
    setIsStandaloneReferenceOpen(false);
    setContextWarning(null);
    setContextSource(null);
    setHighlightGateCode(null);
    setCompanionTicketId(null);
    setCompanionSeatLabel(null);
  };

  const explorerData = useVenueExplorerData(effectiveStadiumId, {
    facilityType: selectedFacilityType || undefined,
    includeUnverified: false,
  });

  const verifiedNodesQuery = useNavigationGraphNodes(effectiveStadiumId, {
    includeUnverified: false,
  });

  const publishedModelQuery = usePublishedDigitalTwinManifest(effectiveStadiumId);
  const bookingReadinessQuery = usePublicBookingReadiness(effectiveStadiumId);
  const publicSpatialMappingsQuery = usePublicSpatialMappings(effectiveStadiumId);

  const canLoadOperationalOverlays = Boolean(
    isArchitectTwinOpen && effectiveStadiumId && isOperationsAuthorized(auth),
  );
  const opsOverlayQuery = useOperationsOverview(effectiveStadiumId, canLoadOperationalOverlays);
  const intelOverlayQuery = useAnalyticsDashboard(
    effectiveStadiumId,
    {},
    canLoadOperationalOverlays,
  );
  const crowdOverlayZones = useMemo(
    () => (canLoadOperationalOverlays ? buildCrowdOverlayZonesFromOverview(opsOverlayQuery.data) : []),
    [canLoadOperationalOverlays, opsOverlayQuery.data],
  );
  const intelligenceMarkers = useMemo(
    () =>
      canLoadOperationalOverlays
        ? buildIntelligenceMarkers(intelOverlayQuery.data, opsOverlayQuery.data)
        : [],
    [canLoadOperationalOverlays, intelOverlayQuery.data, opsOverlayQuery.data],
  );

  const canLoadFanOverlays = Boolean(
    isArchitectTwinOpen && effectiveStadiumId && backendSyncStatus === 'authenticated',
  );
  const fanGroupsOverlayQuery = useFanGroups(effectiveStadiumId, canLoadFanOverlays);
  const fanFacilitiesOverlayQuery = useStadiumFacilities(
    effectiveStadiumId,
    { category: 'ALL', query: '', accessibleOnly: false },
    canLoadFanOverlays,
  );
  const fanOverlayFacilities = useMemo<FanOverlayFacilityPin[]>(() => {
    if (!canLoadFanOverlays) return [];
    return (fanFacilitiesOverlayQuery.data ?? [])
      .filter(
        (f) =>
          f.coordinatesAvailable &&
          typeof f.localX === 'number' &&
          Number.isFinite(f.localX) &&
          typeof f.localY === 'number' &&
          Number.isFinite(f.localY),
      )
      .map((f) => ({
        id: f.id,
        name: f.name,
        category: f.category,
        position: [f.localX!, f.localZ ?? 4, -f.localY!],
        accessible: f.accessible,
        dataOrigin: f.dataOrigin,
      }));
  }, [canLoadFanOverlays, fanFacilitiesOverlayQuery.data]);

  const fanOverlayMeetingPoints = useMemo<FanOverlayMeetingPointPin[]>(() => {
    if (!canLoadFanOverlays) return [];
    return (fanGroupsOverlayQuery.data ?? [])
      .filter(
        (g) =>
          g.meetingPoint &&
          typeof g.meetingPoint.localX === 'number' &&
          Number.isFinite(g.meetingPoint.localX) &&
          typeof g.meetingPoint.localY === 'number' &&
          Number.isFinite(g.meetingPoint.localY) &&
          typeof g.meetingPoint.localZ === 'number' &&
          Number.isFinite(g.meetingPoint.localZ),
      )
      .map((g) => ({
        id: g.id,
        label: g.meetingPoint!.label,
        groupName: g.name,
        position: [g.meetingPoint!.localX!, g.meetingPoint!.localY!, g.meetingPoint!.localZ!],
        dataOrigin: g.meetingPoint!.provenanceStatus,
      }));
  }, [canLoadFanOverlays, fanGroupsOverlayQuery.data]);

  const activeStadium =
    explorerData.stadium ??
    stadiums.find((s) => s.id === effectiveStadiumId) ??
    null;

  const navEligibility = resolveExplorerNavigationEligibility({
    stadium: activeStadium,
    verifiedNodes: verifiedNodesQuery.data ?? [],
    isNodesLoading: verifiedNodesQuery.isLoading,
    auth,
  });

  const handleOpenNavigation = (includeUnverified: boolean) => {
    if (!activeStadium) {
      return;
    }
    setNavigationContext({
      stadiumId: activeStadium.id,
      stadiumCode: activeStadium.code,
      includeUnverified,
      sourceScreen: 'venues',
    });
    setCurrentScreen('nav');
  };

  const is3DStageDominant =
    viewMode === '3d' ||
    isStandaloneReferenceOpen ||
    isArchitectTwinOpen ||
    isV3TwinOpen ||
    isIndiaAtlasOpen;

  return (
    <div className="relative w-full min-h-[calc(100dvh-5rem)] px-2 sm:px-4 pt-1 pb-6 space-y-2.5 bg-[#06080D]">
      {/* Collapsible Floating Top Stadium Bar */}
      {isTopBarCollapsed ? (
        <div className="sx-reveal sticky top-[4.5rem] z-30 flex items-center justify-between gap-2 px-1">
          <div className="inline-flex items-center gap-2 rounded-full border border-white/[0.12] bg-[#101622]/90 backdrop-blur-xl px-3 py-1.5 shadow-xl">
            <span className="h-2 w-2 rounded-full bg-[#10B981]" aria-hidden="true" />
            <span className="text-xs font-semibold text-[#F8FAFC]">Explore 3D</span>
            <Badge tone="amber">ESTIMATED — NON-BOOKABLE</Badge>
            <button
              type="button"
              onClick={() => setIsTopBarCollapsed(false)}
              aria-expanded={false}
              className="inline-flex items-center gap-1 rounded-full bg-[#151D2E] hover:bg-[#1D2840] border border-white/[0.10] px-2.5 py-0.5 text-[11px] font-medium text-[#6EE7B7] cursor-pointer transition-colors"
            >
              <span>Show Bar</span>
              <ChevronDown className="w-3 h-3" aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : (
      <div className="sx-reveal sticky top-[4.5rem] z-30 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/[0.10] bg-[#101622]/90 backdrop-blur-xl px-3 py-2 shadow-xl">
        <div className="flex items-center gap-2 min-w-0">
          <h1 className="text-sm font-bold text-[#F8FAFC] whitespace-nowrap px-1">
            Explore 3D
          </h1>
          <div className="hidden xl:flex items-center gap-1 overflow-x-auto no-scrollbar">
            {ready3DVenues.map((venue) => {
              const isNms = venue.code === 'NMS-AHM';
              const isSelected = isNms
                ? isArchitectTwinOpen || isV3TwinOpen || isStandaloneReferenceOpen
                : isIndiaAtlasOpen && selectedAtlasVenueId === venue.id;
              return (
                <button
                  key={venue.id}
                  type="button"
                  onClick={() => {
                    setContextWarning(null);
                    if (isNms) {
                      setIsIndiaAtlasOpen(false);
                      setIsStandaloneReferenceOpen(false);
                      setIsV3TwinOpen(false);
                      setIsArchitectTwinOpen(true);
                    } else {
                      setIsStandaloneReferenceOpen(false);
                      setIsArchitectTwinOpen(false);
                      setIsV3TwinOpen(false);
                      setSelectedAtlasVenueId(venue.id);
                      setIsIndiaAtlasOpen(true);
                    }
                  }}
                  className={cn(
                    'shrink-0 px-3 py-1 rounded-full text-xs font-medium transition-all duration-150 cursor-pointer whitespace-nowrap',
                    isSelected
                      ? 'bg-[#10B981] text-[#04130D] font-semibold shadow-[0_6px_16px_-6px_rgba(16,185,129,0.65)]'
                      : 'text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/[0.06]',
                  )}
                >
                  {venue.officialName}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Badge tone="amber" icon={<Info className="w-3 h-3" aria-hidden="true" />}>
            <span className="hidden sm:inline">Estimated 3D model / seat preview — NOT official bookable inventory</span>
            <span className="sm:hidden">Estimated — Non-Bookable</span>
          </Badge>

          <UiButton
            variant="secondary"
            size="sm"
            onClick={() => setIsVenueDrawerOpen(true)}
            leftIcon={<List className="w-3.5 h-3.5" aria-hidden="true" />}
          >
            All Venues ({INDIA_STADIUM_REGISTRY.length})
          </UiButton>

          <UiButton
            variant={isModelInfoOpen ? 'primary' : 'secondary'}
            size="sm"
            aria-expanded={isModelInfoOpen}
            onClick={() => setIsModelInfoOpen((open) => !open)}
            leftIcon={<Info className="w-3.5 h-3.5" aria-hidden="true" />}
          >
            Model Info
          </UiButton>

          {navEligibility.canOpenPublicNavigation && (
            <UiButton
              variant="secondary"
              size="sm"
              onClick={() => handleOpenNavigation(false)}
              leftIcon={<Compass className="w-3.5 h-3.5 text-[#34D399]" aria-hidden="true" />}
            >
              {navEligibility.primaryActionLabel}
            </UiButton>
          )}

          {navEligibility.canOpenOperatorSimulation && (
            <UiButton
              variant="ghost"
              size="sm"
              onClick={() => handleOpenNavigation(true)}
              leftIcon={<FlaskConical className="w-3.5 h-3.5 text-[#F59E0B]" aria-hidden="true" />}
            >
              Simulate
            </UiButton>
          )}

          <button
            type="button"
            onClick={() => setIsTopBarCollapsed(true)}
            aria-label="Collapse stadium bar"
            aria-expanded={true}
            className="inline-flex items-center justify-center h-8 w-8 rounded-full border border-white/[0.10] bg-[#151D2E] text-[#94A3B8] hover:text-[#F8FAFC] hover:border-[#10B981]/40 transition-colors cursor-pointer"
          >
            <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
      )}

      {/* Responsive Mobile/Tablet Stadium Switcher Strip */}
      {!isTopBarCollapsed && (
      <div className="flex xl:hidden items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        {ready3DVenues.map((venue) => {
          const isNms = venue.code === 'NMS-AHM';
          const isSelected = isNms
            ? isArchitectTwinOpen || isV3TwinOpen || isStandaloneReferenceOpen
            : isIndiaAtlasOpen && selectedAtlasVenueId === venue.id;
          return (
            <button
              key={venue.id}
              type="button"
              onClick={() => {
                setContextWarning(null);
                if (isNms) {
                  setIsIndiaAtlasOpen(false);
                  setIsStandaloneReferenceOpen(false);
                  setIsV3TwinOpen(false);
                  setIsArchitectTwinOpen(true);
                } else {
                  setIsStandaloneReferenceOpen(false);
                  setIsArchitectTwinOpen(false);
                  setIsV3TwinOpen(false);
                  setSelectedAtlasVenueId(venue.id);
                  setIsIndiaAtlasOpen(true);
                }
              }}
              className={cn(
                'shrink-0 px-3 py-1.5 rounded-full border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap',
                isSelected
                  ? 'bg-[#10B981] border-[#34D399]/60 text-[#04130D] font-semibold'
                  : 'bg-[#101622] border-white/[0.08] text-[#94A3B8] hover:text-[#F8FAFC]',
              )}
            >
              {venue.officialName} · {venue.city}
            </button>
          );
        })}
      </div>
      )}

      {/* Searchable 43-Venue Drawer (Desktop right drawer / Mobile bottom sheet) */}
      <Drawer
        open={isVenueDrawerOpen}
        onClose={() => setIsVenueDrawerOpen(false)}
        title={`Venues (${filteredDrawerVenues.length})`}
        subtitle="11 interactive 3D stadiums · 43 researched venues"
        ariaLabel="Searchable stadium list"
      >
        <div className="space-y-3">
          <input
            type="search"
            value={venueSearch}
            onChange={(e) => setVenueSearch(e.target.value)}
            placeholder="Search stadium, city, or state..."
            aria-label="Search stadiums"
            className="w-full rounded-xl bg-[#06080D] border border-white/[0.10] px-3.5 py-2 text-xs text-[#F8FAFC] placeholder:text-[#64748B] focus:outline-none focus:border-[#10B981]/60"
          />
          <div className="space-y-1.5">
            {filteredDrawerVenues.map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => {
                  setIsVenueDrawerOpen(false);
                  if (v.code === 'NMS-AHM') {
                    setIsIndiaAtlasOpen(false);
                    setIsStandaloneReferenceOpen(false);
                    setIsV3TwinOpen(false);
                    setIsArchitectTwinOpen(true);
                  } else if (v.modelStatus === '3D_READY') {
                    setIsStandaloneReferenceOpen(false);
                    setIsArchitectTwinOpen(false);
                    setIsV3TwinOpen(false);
                    setSelectedAtlasVenueId(v.id);
                    setIsIndiaAtlasOpen(true);
                  } else {
                    const match = stadiums.find((s) => s.code === v.code);
                    if (match) handleSelectStadium(match.id);
                  }
                }}
                className="anim-card-hover w-full text-left px-3 py-2.5 rounded-xl border border-white/[0.08] bg-[#151D2E]/80 cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[#F8FAFC] truncate">
                    {v.officialName}
                  </span>
                  {v.modelStatus === '3D_READY' && <Badge tone="emerald">3D</Badge>}
                </div>
                <p className="text-[11px] text-[#94A3B8] mt-0.5 flex items-center justify-between gap-2">
                  <span className="truncate">{v.city}, {v.stateOrUT}</span>
                  <span className="font-mono tabular-nums text-[#64748B]">
                    {v.capacity.value ? v.capacity.value.toLocaleString('en-US') : '—'}
                  </span>
                </p>
              </button>
            ))}
          </div>
        </div>
      </Drawer>

      {contextWarning && (
        <NavigationStatusBanner
          tone="warning"
          title="Venue Context Notice"
          message={contextWarning}
        />
      )}

      {stadiumsQuery.error && (
        <NavigationStatusBanner
          tone="warning"
          title="Backend API Unreachable"
          message={`${stadiumsQuery.error instanceof Error ? stadiumsQuery.error.message : 'Live venue catalog is offline.'} — Estimated 3D reference models remain available.`}
        />
      )}

      {/* Dominant ~80% Viewport Stage; Model Info & Version Selector tucked behind toggle */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {isModelInfoOpen && !isIndiaAtlasOpen && (
        <div
          className={cn(
            'space-y-4',
            is3DStageDominant ? 'lg:col-span-12 order-2 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 space-y-0' : 'lg:col-span-4',
          )}
        >
          <VenueStadiumSelector
            stadiums={stadiums}
            selectedStadiumId={effectiveStadiumId}
            onSelectStadium={handleSelectStadium}
            isLoading={stadiumsQuery.isLoading}
            error={stadiumsQuery.error}
          />

          {/* Independent Reference-Only Entry (strictly separate from verified Spring Boot catalog) */}
          <SurfaceCard
            tone="default"
            padding="md"
            aria-label="Approximate Visual Reference 3D Model"
            data-testid="nms-standalone-reference-card"
            className="border-[#F59E0B]/40 bg-[#F59E0B]/[0.06] space-y-3"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-1">
                <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-[#FDE68A] block">
                  APPROXIMATE VISUAL REFERENCE MODEL — ESTIMATED
                </span>
                <h2 className="font-headline font-bold text-base text-text-primary">
                  {NMS_ESTIMATED_REFERENCE_MANIFEST.stadiumName}
                </h2>
                <p className="font-mono text-xs text-text-secondary">
                  {NMS_ESTIMATED_REFERENCE_MANIFEST.stadiumCode} • Ahmedabad, India
                </p>
              </div>
              <VenueProvenanceBadge status="ESTIMATED" compact />
            </div>

            <p className="text-xs text-text-secondary leading-relaxed">
              Independent visual preview reconstructed from public architectural &amp; photographic references. Kept separate from the{' '}
              <span className="font-mono text-text-primary">VERIFIED / PUBLISHED</span>{' '}
              spatial catalog; does not provide surveyed seats, gates, facilities, or indoor routing coordinates.
            </p>

            {isStandaloneReferenceOpen ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#FFB547]/35 bg-[#FFB547]/12 px-3 py-2">
                <span className="font-mono text-xs text-[#FFD796]">
                  Reference 3D Preview Open
                </span>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setIsStandaloneReferenceOpen(false)}
                >
                  Close Preview
                </Button>
              </div>
            ) : (
              <Button
                variant="primary"
                size="sm"
                fullWidth
                onClick={() => {
                  setIsArchitectTwinOpen(false);
                  setIsV3TwinOpen(false);
                  setIsStandaloneReferenceOpen(true);
                  setContextWarning(null);
                }}
                leftIcon={<Box className="w-4 h-4" aria-hidden="true" />}
              >
                Launch Reference 3D Model (ESTIMATED)
              </Button>
            )}

            <div className="pt-2 border-t border-white/[0.08]">
              {isArchitectTwinOpen ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#10B981]/35 bg-[#10B981]/12 px-3 py-2">
                  <span className="font-mono text-xs text-[#A7F3D0]">
                    Architectural 3D Twin v2 Open
                  </span>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setIsArchitectTwinOpen(false)}
                  >
                    Close Twin
                  </Button>
                </div>
              ) : (
                <Button
                  variant="secondary"
                  size="sm"
                  fullWidth
                  onClick={() => {
                    setIsStandaloneReferenceOpen(false);
                    setIsV3TwinOpen(false);
                    setIsArchitectTwinOpen(true);
                    setContextWarning(null);
                  }}
                  leftIcon={<Building2 className="w-4 h-4 text-[#34D399]" aria-hidden="true" />}
                >
                  Open Architectural 3D Twin (v2 High-Detail)
                </Button>
              )}
            </div>

            <div className="pt-2 border-t border-white/[0.08]">
              {isV3TwinOpen ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#10B981]/35 bg-[#10B981]/12 px-3 py-2">
                  <span className="font-mono text-xs text-[#6EE7B7]">
                    Reference-Based 3D Twin v3 Open
                  </span>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setIsV3TwinOpen(false)}
                  >
                    Close v3
                  </Button>
                </div>
              ) : (
                <Button
                  variant="secondary"
                  size="sm"
                  fullWidth
                  onClick={() => {
                    setIsStandaloneReferenceOpen(false);
                    setIsArchitectTwinOpen(false);
                    setIsV3TwinOpen(true);
                    setContextWarning(null);
                  }}
                  leftIcon={<ShieldCheck className="w-4 h-4 text-[#10B981]" aria-hidden="true" />}
                >
                  Open Reference-Based 3D Twin (v3 Accurate)
                </Button>
              )}
            </div>
          </SurfaceCard>

          {activeStadium && (
            <SurfaceCard
              tone="default"
              padding="sm"
              className={cn(
                'space-y-2.5',
                navEligibility.canOpenPublicNavigation
                  ? 'border-[#10B981]/35'
                  : '',
              )}
            >
              <h2 className="font-headline text-sm font-semibold text-text-primary flex items-center gap-1.5">
                <Compass className="w-4 h-4 text-[#34D399]" aria-hidden="true" />
                Indoor Navigation Readiness
              </h2>
              <p className="text-xs text-text-secondary leading-relaxed">
                {navEligibility.helperMessage}
              </p>
              {backendSyncStatus === 'authenticated' &&
                (backendRole === 'STAFF' || backendRole === 'COMMAND_ADMIN') && (
                  <div className="space-y-2 pt-1">
                    <p className="text-[11px] font-mono text-[#FFD796]">
                      Operator Note ({backendRole}): Public structural endpoints only serve VERIFIED/PUBLISHED geometry.
                    </p>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setCurrentScreen('model-governance')}
                    >
                      Open 3D Model Governance
                    </Button>
                  </div>
                )}
            </SurfaceCard>
          )}
        </div>
        )}

        <div
          className={cn(
            'space-y-4 min-h-[82vh]',
            isModelInfoOpen && !isIndiaAtlasOpen && !is3DStageDominant
              ? 'lg:col-span-8'
              : 'lg:col-span-12 order-1',
          )}
        >
          {isIndiaAtlasOpen ? (
            <Suspense
              fallback={
                <DigitalTwinLoadingState label="Loading India Cricket Stadium Digital Twin Atlas..." />
              }
            >
              <LazyIndiaStadiumExplorer
                initialStadiumId={selectedAtlasVenueId}
                onClose={() => setIsIndiaAtlasOpen(false)}
              />
            </Suspense>
          ) : isV3TwinOpen ? (
            <Suspense
              fallback={
                <DigitalTwinLoadingState label="Initializing Narendra Modi Stadium Reference-Based 3D Twin (v3)..." />
              }
            >
              <LazyNmsV3DigitalTwinViewer
                crowdOverlayZones={crowdOverlayZones}
                intelligenceMarkers={intelligenceMarkers}
                defaultShowCrowdOverlay={defaultShowCrowdOverlay}
                fanOverlayFacilities={fanOverlayFacilities}
                fanOverlayMeetingPoints={fanOverlayMeetingPoints}
                defaultShowFanOverlay={defaultShowFanOverlay}
                onClose={() => {
                  setIsV3TwinOpen(false);
                  setDefaultShowCrowdOverlay(false);
                  setDefaultShowFanOverlay(false);
                }}
                onSwitchToV2={() => {
                  setIsV3TwinOpen(false);
                  setIsArchitectTwinOpen(true);
                }}
                onSwitchToLegacyV1={() => {
                  setIsV3TwinOpen(false);
                  setIsStandaloneReferenceOpen(true);
                }}
              />
            </Suspense>
          ) : isArchitectTwinOpen ? (
            <Suspense
              fallback={
                <DigitalTwinLoadingState label="Initializing Narendra Modi Stadium Architectural 3D Twin (v2)..." />
              }
            >
              <LazyNmsArchitectTwinViewer
                stadiumId={activeStadium?.id ?? null}
                spatialMappings={publicSpatialMappingsQuery.data ?? null}
                initialGateCode={highlightGateCode}
                initialSectionCode={highlightSectionCode}
                highlightedSeatCode={highlightSeatCode ?? companionSeatLabel}
                highlightedSeatCoords={
                  targetSeatLocalCoords
                    ? [
                        targetSeatLocalCoords.x,
                        targetSeatLocalCoords.z ?? 12,
                        -targetSeatLocalCoords.y,
                      ]
                    : null
                }
                crowdOverlayZones={crowdOverlayZones}
                intelligenceMarkers={intelligenceMarkers}
                defaultShowCrowdOverlay={defaultShowCrowdOverlay}
                fanOverlayFacilities={fanOverlayFacilities}
                fanOverlayMeetingPoints={fanOverlayMeetingPoints}
                defaultShowFanOverlay={defaultShowFanOverlay}
                onClose={() => {
                  setIsArchitectTwinOpen(false);
                  setDefaultShowCrowdOverlay(false);
                  setDefaultShowFanOverlay(false);
                }}
                onSwitchToLegacyReference={() => {
                  setIsArchitectTwinOpen(false);
                  setIsStandaloneReferenceOpen(true);
                }}
              />
            </Suspense>
          ) : isStandaloneReferenceOpen ? (
            <SurfaceCard
              tone="elevated"
              padding="md"
              className="border-[#FFB547]/40 space-y-4"
            >
              <div className="flex items-start gap-2.5 rounded-xl border border-[#FFB547]/35 bg-[#FFB547]/10 px-4 py-3 text-xs text-[#FFE8C2]">
                <AlertTriangle className="w-4 h-4 text-[#FFB547] shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  Viewing standalone{' '}
                  <strong className="font-mono">ESTIMATED</strong>{' '}
                  approximate visual reference ({NMS_ESTIMATED_REFERENCE_MANIFEST.stadiumCode}). Backend registered catalog remains completely independent.
                </span>
              </div>

              <Suspense
                fallback={
                  <DigitalTwinLoadingState
                    label={`Loading ${NMS_ESTIMATED_REFERENCE_MANIFEST.stadiumName} Reference 3D Model...`}
                  />
                }
              >
                <LazyDigitalTwinViewer
                  stadium={referenceNmsStadium}
                  levels={[]}
                  selectedLevelId={null}
                  gates={[]}
                  facilities={[]}
                  sections={[]}
                  readiness3D={null}
                  coordinateReferenceState={null}
                  initialReferencePreviewActive={true}
                  highlightGateCode={highlightGateCode}
                  companionTicketId={companionTicketId}
                  companionSeatLabel={companionSeatLabel}
                  onExitReferencePreview={() => setIsStandaloneReferenceOpen(false)}
                  onSwitchTo2D={() => setIsStandaloneReferenceOpen(false)}
                  bookingReadiness={bookingReadinessQuery.data ?? null}
                />
              </Suspense>
            </SurfaceCard>
          ) : !activeStadium ? (
            <SurfaceCard tone="default" padding="md" className="bg-[#131926] border-white/10 space-y-4">
              <NavigationStatusBanner
                tone="info"
                title="Select a Stadium to Begin"
                message="Pick any of the 5 3D stadiums above, open All Venues, or launch the approximate visual reference model below."
              />
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <span className="font-mono text-[11px] uppercase tracking-wider text-amber-300">
                  APPROXIMATE VISUAL REFERENCE MODEL — ESTIMATED · {NMS_ESTIMATED_REFERENCE_MANIFEST.stadiumCode}
                </span>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    setIsIndiaAtlasOpen(false);
                    setIsArchitectTwinOpen(false);
                    setIsV3TwinOpen(false);
                    setIsStandaloneReferenceOpen(true);
                    setContextWarning(null);
                  }}
                  leftIcon={<Box className="w-4 h-4" aria-hidden="true" />}
                >
                  Launch Reference 3D Model (ESTIMATED)
                </Button>
              </div>
            </SurfaceCard>
          ) : (
            <>
              <VenueStructurePanel
                stadium={activeStadium}
                levels={explorerData.levels}
                selectedLevelId={selectedLevelId}
                onSelectLevel={setSelectedLevelId}
                gatesSummary={explorerData.gatesSummary}
                sectionsSummary={explorerData.sectionsSummary}
                facilitiesSummary={explorerData.facilitiesSummary}
                coordinateReferenceState={explorerData.coordinateReferenceState}
                selectedFacilityType={selectedFacilityType}
                onSelectFacilityType={setSelectedFacilityType}
                activeTab={activeStructureTab}
                onChangeActiveTab={setActiveStructureTab}
                readiness3D={explorerData.readiness3D}
                published3DModel={publishedModelQuery.data ?? null}
                isManifestLoading={publishedModelQuery.isLoading}
                manifestError={publishedModelQuery.error ?? null}
                onRetryManifest={() => {
                  void publishedModelQuery.refetch();
                }}
                viewMode={viewMode}
                onChangeViewMode={setViewMode}
                overlayVisibility={overlayVisibility}
                onChangeOverlayVisibility={setOverlayVisibility}
                highlightGateCode={highlightGateCode}
                companionTicketId={companionTicketId}
                companionSeatLabel={companionSeatLabel}
                bookingReadiness={bookingReadinessQuery.data ?? null}
                isLoading={explorerData.isLoading}
                error={explorerData.error}
              />

              <VenueOverviewCard
                stadium={activeStadium}
                levels={explorerData.levels}
                gatesSummary={explorerData.gatesSummary}
                sectionsSummary={explorerData.sectionsSummary}
                facilitiesSummary={explorerData.facilitiesSummary}
                coordinateReferenceState={explorerData.coordinateReferenceState}
                readiness3D={explorerData.readiness3D}
                published3DModel={publishedModelQuery.data ?? null}
                isLoading={explorerData.isLoading}
                onOpen3DViewer={() => setViewMode('3d')}
                onOpenStructureTab={(tab) => {
                  setViewMode('2d');
                  setActiveStructureTab(tab);
                }}
              />
            </>
          )}
        </div>
      </div>
    </div>
  );
}
