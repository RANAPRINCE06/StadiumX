import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Building2,
  Compass,
  FlaskConical,
  ShieldCheck,
} from 'lucide-react';
import { useNavigationGraphNodes } from '@/features/navigation/hooks/useNavigationData';
import { StadiumXLogo } from '@/components/StadiumXLogo';
import {
  NavigationStatusBanner,
} from '@/features/navigation/components/NavigationStatus';
import { VenueOverviewCard } from '@/features/venues/components/VenueOverviewCard';
import { usePublishedDigitalTwinManifest } from '@/features/digital-twin/hooks/useDigitalTwinManifest';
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
  useVenueExplorerData,
  useVenueStadiums,
} from '@/features/venues/hooks/useVenueExplorer';
import {
  resolveExplorerNavigationEligibility,
  resolveVenueExplorerContextStadium,
} from '@/features/venues/venueExplorerUtils';
import { useAppStore } from '@/shared/store/useAppStore';
import { cn } from '@/shared/lib/utils';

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

    if (stadium) {
      setSelectedStadiumId(stadium.id);
      setSelectedLevelId(null);
      setSelectedFacilityType('');
    }
    if (venueExplorerContext.initialViewMode) {
      setViewMode(venueExplorerContext.initialViewMode);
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
    setContextWarning(null);
    setContextSource(null);
  };

  const explorerData = useVenueExplorerData(effectiveStadiumId, {
    facilityType: selectedFacilityType || undefined,
    includeUnverified: false,
  });

  const verifiedNodesQuery = useNavigationGraphNodes(effectiveStadiumId, {
    includeUnverified: false,
  });

  const publishedModelQuery = usePublishedDigitalTwinManifest(effectiveStadiumId);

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

  return (
    <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-16 space-y-6">
      {/* Header Bar */}
      <header className="sx-surface rounded-2xl p-6 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <StadiumXLogo variant="icon" size="sm" decorative />
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-cyan-500/15 border border-cyan-400/40 font-mono text-[10px] font-bold uppercase tracking-widest text-cyan-300">
              <Building2 className="w-3.5 h-3.5" aria-hidden="true" />
              Verified Spatial Catalog
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-400/30 font-mono text-[10px] font-bold uppercase tracking-widest text-emerald-300">
              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
              Server-Enforced VERIFIED / PUBLISHED Filter
            </span>
            {contextSource === 'map' && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/10 border border-white/15 font-mono text-[10px] uppercase tracking-wider text-zinc-200">
                Opened from Global Map
              </span>
            )}
          </div>
          <h1 className="text-2xl sm:text-3xl font-headline font-black uppercase tracking-tight text-white">
            Interactive Venue Explorer
          </h1>
          <p className="text-xs sm:text-sm text-zinc-400 max-w-3xl">
            Inspect verified stadium levels, gates, seating sections, facilities, and spatial coordinate reference frames backed directly by Spring Boot &amp; PostGIS.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setCurrentScreen('map')}
            className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-black/50 hover:bg-white/10 px-3.5 py-2.5 font-mono text-xs uppercase tracking-wider text-zinc-200 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            Global Map
          </button>

          {navEligibility.canOpenPublicNavigation ? (
            <button
              type="button"
              onClick={() => handleOpenNavigation(false)}
              className="inline-flex items-center gap-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black font-headline font-black text-xs uppercase tracking-widest px-4 py-2.5 transition-colors shadow-[0_0_20px_rgba(0,210,255,0.25)] focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
            >
              <Compass className="w-4 h-4" aria-hidden="true" />
              {navEligibility.primaryActionLabel}
            </button>
          ) : (
            <button
              type="button"
              disabled
              title={navEligibility.helperMessage}
              className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-black/40 text-zinc-500 font-mono text-xs uppercase tracking-wider px-4 py-2.5 cursor-not-allowed"
            >
              <Compass className="w-4 h-4" aria-hidden="true" />
              {navEligibility.primaryActionLabel}
            </button>
          )}

          {navEligibility.canOpenOperatorSimulation && (
            <button
              type="button"
              onClick={() => handleOpenNavigation(true)}
              className="inline-flex items-center gap-2 rounded-xl border border-amber-400/50 bg-amber-500/15 hover:bg-amber-500/25 text-amber-200 font-mono font-bold text-xs uppercase tracking-wider px-3.5 py-2.5 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
            >
              <FlaskConical className="w-3.5 h-3.5" aria-hidden="true" />
              Open Operator Simulation
            </button>
          )}
        </div>
      </header>

      {contextWarning && (
        <NavigationStatusBanner
          tone="warning"
          title="Venue Context Notice"
          message={contextWarning}
        />
      )}

      {/* Main Responsive Two-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-4 space-y-5">
          <VenueStadiumSelector
            stadiums={stadiums}
            selectedStadiumId={effectiveStadiumId}
            onSelectStadium={handleSelectStadium}
            isLoading={stadiumsQuery.isLoading}
            error={stadiumsQuery.error}
          />

          {activeStadium && (
            <div
              className={cn(
                'sx-surface rounded-2xl p-4 space-y-2',
                navEligibility.canOpenPublicNavigation
                  ? 'border-cyan-500/35'
                  : 'border-white/10',
              )}
            >
              <h2 className="font-mono text-xs font-bold uppercase tracking-wider text-white flex items-center gap-1.5">
                <Compass className="w-3.5 h-3.5 text-cyan-400" aria-hidden="true" />
                Indoor Navigation Readiness
              </h2>
              <p className="text-xs text-zinc-300 leading-relaxed">
                {navEligibility.helperMessage}
              </p>
              {backendSyncStatus === 'authenticated' &&
                (backendRole === 'STAFF' || backendRole === 'COMMAND_ADMIN') && (
                  <div className="space-y-2 pt-1">
                    <p className="text-[11px] font-mono text-amber-200/90">
                      Operator Note ({backendRole}): Public structural endpoints only serve VERIFIED/PUBLISHED geometry.
                    </p>
                    <button
                      type="button"
                      onClick={() => setCurrentScreen('model-governance')}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-400/40 bg-cyan-500/10 hover:bg-cyan-500/20 px-2.5 py-1.5 font-mono text-[11px] uppercase tracking-wider text-cyan-200 transition-colors"
                    >
                      Open 3D Model Governance
                    </button>
                  </div>
                )}
            </div>
          )}
        </div>

        <div className="lg:col-span-8 space-y-6">
          {!activeStadium ? (
            <div className="glass-panel rounded-2xl p-6 border border-white/10">
              <NavigationStatusBanner
                tone="info"
                title="Select a Stadium to Begin"
                message="Choose a registered stadium from the catalog to inspect verified levels, gates, seating sections, facilities, and spatial coordinate metadata."
              />
            </div>
          ) : (
            <>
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
                isLoading={explorerData.isLoading}
                error={explorerData.error}
              />
            </>
          )}
        </div>
      </div>
    </div>
  );
}
