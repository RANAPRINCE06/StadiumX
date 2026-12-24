import { lazy, memo, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRightLeft,
  Box,
  Camera,
  CheckCircle2,
  Compass,
  Crosshair,
  DoorOpen,
  Eye,
  Layers,
  MapPin,
  Maximize2,
  Minimize2,
  Moon,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Sun,
  Sunset,
  X,
} from 'lucide-react';
import { getPublicSpatialMappings } from '@/features/venues/venueApi';
import type { StadiumSpatialMappingBundleDto } from '@/shared/types/venue';
import { Button, StatusBadge, SurfaceCard } from '@/shared/components/ui';
import { cn } from '@/shared/lib/utils';
import {
  DEFAULT_NMS_LAYER_VISIBILITY,
  LIGHTING_PRESET_CONFIG,
  NMS_ARCHITECTURAL_SPEC,
  NMS_ARCHITECTURAL_ZONES,
  NMS_CAMERA_PRESETS,
  NMS_STAND_SECTORS,
  type ArchitecturalProvenanceClass,
  type NmsArchitecturalZoneId,
  type NmsCameraPresetId,
  type NmsLayerVisibility,
  type NmsLightingPresetId,
} from '../nmsArchitectData';
import {
  getLodBadgeLabel,
  type NmsLodMode,
  type NmsLodTier,
} from '../utils/lodUtils';
import {
  computeSpectatorCameraFromSeat,
  type NmsInteractionMode,
  type NmsSeatSelectionRecord,
} from '../utils/seatSelectionUtils';
import {
  resolveNmsGateMarkers,
  resolveNmsSectionMappings,
  resolveSeatMappingContext,
  type NmsGateCategory,
  type NmsResolvedGateMarker,
} from '../utils/spatialMappingUtils';
import type { CustomCameraFocusTarget } from './NmsArchitectScene';
import type { IntelligenceMarkerPoint } from './CrowdFlowOverlay';
import type {
  FanOverlayFacilityPin,
  FanOverlayMeetingPointPin,
} from './FanOverlayLayer';
import type { IntelligenceOverlayLayers } from '@/features/analytics/analyticsTypes';
import type { CrowdOverlayZoneMarker } from '@/features/operations/operationsTypes';
import { DataOriginBadge } from '@/features/operations/components/DataOriginBadge';

const LazyNmsArchitectScene = lazy(() => import('./NmsArchitectScene'));

function isWebGlSupported(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext('webgl') || canvas.getContext('experimental-webgl')),
    );
  } catch {
    return false;
  }
}

const PROVENANCE_CHIP_META: Readonly<
  Record<
    ArchitecturalProvenanceClass,
    { label: string; badgeClass: string }
  >
> = {
  VERIFIED_FACT: {
    label: 'Verified Fact',
    badgeClass: 'border-[#10B981]/40 bg-[#10B981]/12 text-[#A7F3D0]',
  },
  APPROXIMATE: {
    label: 'Approx. Spec',
    badgeClass: 'border-[#F59E0B]/40 bg-[#F59E0B]/12 text-[#FDE68A]',
  },
  ESTIMATED_GEOMETRY: {
    label: 'Estimated 3D',
    badgeClass: 'border-white/20 bg-white/10 text-zinc-200',
  },
};

export interface NmsArchitectTwinViewerProps {
  stadiumId?: string | null;
  spatialMappings?: StadiumSpatialMappingBundleDto | null;
  initialGateCode?: string | null;
  initialSectionCode?: string | null;
  highlightedSeatCode?: string | null;
  highlightedSeatCoords?: readonly [number, number, number] | null;
  crowdOverlayZones?: readonly CrowdOverlayZoneMarker[];
  intelligenceMarkers?: readonly IntelligenceMarkerPoint[];
  evacuationRoutePoints?: readonly [number, number, number][];
  isSimulatedEvacuation?: boolean;
  defaultShowCrowdOverlay?: boolean;
  fanOverlayFacilities?: readonly FanOverlayFacilityPin[];
  fanOverlayMeetingPoints?: readonly FanOverlayMeetingPointPin[];
  defaultShowFanOverlay?: boolean;
  onClose?: () => void;
  onSwitchToLegacyReference?: () => void;
}

function NmsArchitectTwinViewerComponent({
  stadiumId = null,
  spatialMappings,
  initialGateCode = null,
  initialSectionCode = null,
  highlightedSeatCode = null,
  highlightedSeatCoords = null,
  crowdOverlayZones = [],
  intelligenceMarkers = [],
  evacuationRoutePoints = [],
  isSimulatedEvacuation = true,
  defaultShowCrowdOverlay = false,
  fanOverlayFacilities = [],
  fanOverlayMeetingPoints = [],
  defaultShowFanOverlay = false,
  onClose,
  onSwitchToLegacyReference,
}: NmsArchitectTwinViewerProps) {
  const [cameraPresetId, setCameraPresetId] =
    useState<NmsCameraPresetId>('hero_aerial');
  const [customCameraFocus, setCustomCameraFocus] =
    useState<CustomCameraFocusTarget | null>(null);
  const [cameraToken, setCameraToken] = useState(0);
  const [lightingMode, setLightingMode] =
    useState<NmsLightingPresetId>('daylight');
  const [layers, setLayers] = useState<NmsLayerVisibility>(
    DEFAULT_NMS_LAYER_VISIBILITY,
  );
  const [selectedZoneId, setSelectedZoneId] =
    useState<NmsArchitecturalZoneId | null>('ptfe_canopy');
  const [selectedSectorId, setSelectedSectorId] = useState<string | null>(
    () => initialSectionCode ?? null,
  );
  const [selectedGateCode, setSelectedGateCode] = useState<string | null>(
    () => initialGateCode ?? null,
  );
  const [gateCategoryFilter, setGateCategoryFilter] =
    useState<NmsGateCategory>('all');
  const [showGateAndSectionOverlay, setShowGateAndSectionOverlay] =
    useState(true);
  const [showCrowdOverlay, setShowCrowdOverlay] = useState(defaultShowCrowdOverlay);
  const [selectedCrowdZone, setSelectedCrowdZone] = useState<CrowdOverlayZoneMarker | null>(null);
  const [showFanOverlay, setShowFanOverlay] = useState(defaultShowFanOverlay);
  const [selectedFanPinLabel, setSelectedFanPinLabel] = useState<string | null>(null);
  const [intelLayers, setIntelLayers] = useState<IntelligenceOverlayLayers>({
    historicalDensity: true,
    predictedDensity: false,
    congestionHotspots: false,
    gatePerformance: true,
    incidentDistribution: false,
    alertLocations: false,
  });
  const [fetchedBundle, setFetchedBundle] =
    useState<StadiumSpatialMappingBundleDto | null>(null);
  const [lodMode, setLodMode] = useState<NmsLodMode>('auto');
  const [resolvedLodTier, setResolvedLodTier] = useState<NmsLodTier>(2);
  const [interactionMode, setInteractionMode] =
    useState<NmsInteractionMode>('explore');
  const [selectedSeat, setSelectedSeat] =
    useState<NmsSeatSelectionRecord | null>(null);
  const [previousSeat, setPreviousSeat] =
    useState<NmsSeatSelectionRecord | null>(null);
  const [hoveredSeat, setHoveredSeat] =
    useState<NmsSeatSelectionRecord | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    if (!stadiumId || spatialMappings !== undefined) {
      return;
    }
    let cancelled = false;
    getPublicSpatialMappings(stadiumId)
      .then((bundle) => {
        if (!cancelled) {
          setFetchedBundle(bundle);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setFetchedBundle(null);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [stadiumId, spatialMappings]);

  const effectiveBundle =
    spatialMappings !== undefined ? spatialMappings : fetchedBundle;

  const gateMarkers = useMemo(
    () => resolveNmsGateMarkers(effectiveBundle),
    [effectiveBundle],
  );
  const filteredGates = useMemo(
    () =>
      gateCategoryFilter === 'all'
        ? gateMarkers
        : gateMarkers.filter((g) => g.category === gateCategoryFilter),
    [gateMarkers, gateCategoryFilter],
  );
  const sectionOverlays = useMemo(
    () => resolveNmsSectionMappings(effectiveBundle, gateMarkers),
    [effectiveBundle, gateMarkers],
  );
  const selectedGate = useMemo(
    () =>
      gateMarkers.find((g) => g.gateCode === selectedGateCode) ?? null,
    [gateMarkers, selectedGateCode],
  );
  const selectedSectionOverlay = useMemo(
    () =>
      sectionOverlays.find(
        (s) =>
          s.sectorId === selectedSectorId ||
          s.sectionCode === selectedSectorId,
      ) ?? null,
    [sectionOverlays, selectedSectorId],
  );

  // Focus camera automatically when launched from a linked match ticket or Matchday Hub
  useEffect(() => {
    if (initialSectionCode) {
      setSelectedSectorId(initialSectionCode);
      const secMatch = sectionOverlays.find(
        (s) =>
          s.sectionCode.toUpperCase() === initialSectionCode.toUpperCase() ||
          s.sectorId?.toUpperCase() === initialSectionCode.toUpperCase(),
      );
      if (secMatch) {
        setCustomCameraFocus({
          position: secMatch.cameraPosition,
          target: secMatch.cameraTarget,
        });
        setCameraToken((t) => t + 1);
      }
    }
    if (initialGateCode) {
      setSelectedGateCode(initialGateCode);
      setShowGateAndSectionOverlay(true);
      if (!initialSectionCode) {
        const gateMatch = gateMarkers.find(
          (g) => g.gateCode.toUpperCase() === initialGateCode.toUpperCase(),
        );
        if (gateMatch) {
          setCustomCameraFocus({
            position: gateMatch.cameraPosition,
            target: gateMatch.cameraTarget,
          });
          setCameraToken((t) => t + 1);
        }
      }
    }
  }, [initialGateCode, initialSectionCode, gateMarkers, sectionOverlays]);

  const effectiveHighlightedSeatWorldPos = useMemo(() => {
    if (highlightedSeatCoords) {
      return highlightedSeatCoords;
    }
    if (highlightedSeatCode && selectedSectionOverlay) {
      return selectedSectionOverlay.worldCenter;
    }
    return null;
  }, [highlightedSeatCoords, highlightedSeatCode, selectedSectionOverlay]);

  const isHighlightedSeatVerified = Boolean(
    highlightedSeatCoords && effectiveBundle?.hasVerifiedMappings,
  );
  const seatMappingContext = useMemo(
    () =>
      selectedSeat
        ? resolveSeatMappingContext({
            seat: selectedSeat,
            sections: sectionOverlays,
            gates: gateMarkers,
            verifiedSeats: effectiveBundle?.seats ?? [],
          })
        : null,
    [effectiveBundle?.seats, gateMarkers, sectionOverlays, selectedSeat],
  );

  const webglAvailable = useMemo(() => isWebGlSupported(), []);

  const spectatorRig = useMemo(
    () => (selectedSeat ? computeSpectatorCameraFromSeat(selectedSeat) : null),
    [selectedSeat],
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (interactionMode === 'spectator_view') {
          setInteractionMode('select_seat');
          setCameraToken((t) => t + 1);
          return;
        }
        if (isFullscreen) {
          setIsFullscreen(false);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [interactionMode, isFullscreen]);

  const handleSelectCamera = useCallback((presetId: NmsCameraPresetId) => {
    setInteractionMode((prev) => (prev === 'spectator_view' ? 'explore' : prev));
    setCameraPresetId(presetId);
    setCustomCameraFocus(null);
    setCameraToken((t) => t + 1);
  }, []);

  const handleSelectSector = useCallback((sectorId: string | null) => {
    setSelectedSectorId(sectorId);
    setSelectedGateCode(null);
    if (!sectorId) {
      setCustomCameraFocus(null);
      setCameraToken((t) => t + 1);
      return;
    }
    const foundOverlay = sectionOverlays.find(
      (s) => s.sectionCode === sectorId || s.sectorId === sectorId,
    );
    const foundSector = NMS_STAND_SECTORS.find((s) => s.id === sectorId);
    const cameraPos = foundOverlay?.cameraPosition ?? foundSector?.cameraPosition;
    const cameraTgt = foundOverlay?.cameraTarget ?? foundSector?.cameraTarget;
    if (cameraPos && cameraTgt) {
      setInteractionMode((prev) => (prev === 'spectator_view' ? 'select_seat' : prev));
      setSelectedZoneId('seating_bowl');
      setCustomCameraFocus({
        position: cameraPos,
        target: cameraTgt,
      });
      setCameraToken((t) => t + 1);
    }
  }, [sectionOverlays]);

  const handleSelectGate = useCallback((gate: NmsResolvedGateMarker | null) => {
    if (!gate) {
      setSelectedGateCode(null);
      setCustomCameraFocus(null);
      setCameraToken((t) => t + 1);
      return;
    }
    setSelectedGateCode(gate.gateCode);
    setInteractionMode((prev) => (prev === 'spectator_view' ? 'explore' : prev));
    setShowGateAndSectionOverlay(true);
    setLayers((prev) => ({
      ...prev,
      podiumAndCampus: true,
      concourseAndAmenities: true,
    }));
    setCustomCameraFocus({
      position: gate.cameraPosition,
      target: gate.cameraTarget,
    });
    setCameraToken((t) => t + 1);
  }, []);

  const handleSetInteractionMode = useCallback(
    (mode: NmsInteractionMode) => {
      if (mode === 'spectator_view') {
        if (!selectedSeat) return;
        setInteractionMode('spectator_view');
        setHoveredSeat(null);
        setCameraToken((t) => t + 1);
        return;
      }

      if (mode === 'select_seat') {
        setLayers((prev) => ({
          ...prev,
          lowerBowlAndSuites: true,
          upperBowlAndFascia: true,
        }));
        const farExteriorPresets: readonly NmsCameraPresetId[] = [
          'hero_aerial',
          'north_ramp',
          'top_plan',
          'facade_closeup',
          'roof_inspection',
        ];
        if (interactionMode === 'spectator_view' || farExteriorPresets.includes(cameraPresetId)) {
          setCameraPresetId('seating_inspection');
          setCustomCameraFocus(null);
        }
        setInteractionMode('select_seat');
        setCameraToken((t) => t + 1);
        return;
      }

      // Returning to full 3D Explore Stadium
      setInteractionMode('explore');
      setCameraToken((t) => t + 1);
    },
    [cameraPresetId, interactionMode, selectedSeat],
  );

  const handleSelectSeatFromScene = useCallback(
    (seat: NmsSeatSelectionRecord) => {
      setSelectedSeat((curr) => {
        if (curr && curr.seatId !== seat.seatId) {
          setPreviousSeat(curr);
        }
        return seat;
      });
      setSelectedZoneId('seating_bowl');
      setInteractionMode((prev) => (prev === 'explore' ? 'select_seat' : prev));
    },
    [],
  );

  const handleComparePreviousSeat = useCallback(() => {
    if (!previousSeat || !selectedSeat) return;
    const prev = previousSeat;
    setPreviousSeat(selectedSeat);
    setSelectedSeat(prev);
    if (interactionMode === 'spectator_view') {
      setCameraToken((t) => t + 1);
    } else {
      setCustomCameraFocus({
        position: [
          prev.worldPosition[0] + prev.forwardDirection[0] * 11,
          prev.worldPosition[1] + 4.8,
          prev.worldPosition[2] + prev.forwardDirection[2] * 11,
        ],
        target: prev.worldPosition,
      });
      setCameraToken((t) => t + 1);
    }
  }, [interactionMode, previousSeat, selectedSeat]);

  const handleClearSeatSelection = useCallback(() => {
    setSelectedSeat(null);
    setHoveredSeat(null);
    if (interactionMode === 'spectator_view') {
      setInteractionMode('explore');
      setCameraToken((t) => t + 1);
    }
  }, [interactionMode]);

  const handleToggleLayer = useCallback((key: keyof NmsLayerVisibility) => {
    setLayers((prev) => ({ ...prev, [key]: !prev[key] }));
  }, []);

  const selectedZone = useMemo(
    () =>
      NMS_ARCHITECTURAL_ZONES.find((z) => z.id === selectedZoneId) ??
      NMS_ARCHITECTURAL_ZONES[0],
    [selectedZoneId],
  );

  const selectedSector = useMemo(
    () => NMS_STAND_SECTORS.find((s) => s.id === selectedSectorId) ?? null,
    [selectedSectorId],
  );

  const activePreset = useMemo(
    () =>
      NMS_CAMERA_PRESETS.find((p) => p.id === cameraPresetId) ??
      NMS_CAMERA_PRESETS[0],
    [cameraPresetId],
  );

  // Memoize bottom camera/sector/layer & inspector panels independently of hoveredSeat & LOD ticks
  const cameraAndInspectorPanels = useMemo(
    () => (
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <SurfaceCard tone="default" padding="md" className="xl:col-span-7 space-y-5">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Camera className="w-4 h-4 text-[#34D399]" aria-hidden="true" />
                <h3 className="font-headline font-bold text-sm uppercase tracking-wider text-text-primary">
                  Camera Perspectives
                </h3>
              </div>
              <span className="font-mono text-[11px] text-text-secondary">
                {NMS_CAMERA_PRESETS.length} architectural vantage points
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {NMS_CAMERA_PRESETS.map((preset) => {
                const isSelected = !selectedSector && preset.id === cameraPresetId;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      setSelectedSectorId(null);
                      handleSelectCamera(preset.id);
                    }}
                    aria-pressed={isSelected}
                    className={cn(
                      'text-left rounded-2xl border p-2.5 transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]',
                      isSelected
                        ? 'bg-[#10B981]/16 border-[#10B981]/55 text-text-primary'
                        : 'bg-[#080B10] border-white/[0.08] text-text-secondary hover:text-text-primary hover:border-white/20',
                    )}
                  >
                    <span className="block text-xs font-semibold text-text-primary">
                      {preset.shortLabel}
                    </span>
                    <span className="block text-[10px] text-text-secondary mt-0.5 line-clamp-1">
                      {preset.label}
                    </span>
                  </button>
                );
              })}
            </div>

            <p className="text-xs text-text-secondary border-t border-white/[0.08] pt-2.5">
              <strong className="text-text-primary">
                {selectedSector ? selectedSector.label : activePreset.label}:
              </strong>{' '}
              {selectedSector ? selectedSector.note : activePreset.description}
            </p>
          </div>

          <div className="pt-3 border-t border-white/[0.08] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-headline font-bold uppercase tracking-wider text-text-primary">
                <Compass className="w-3.5 h-3.5 text-[#34D399]" aria-hidden="true" />
                <span>
                  {effectiveBundle?.hasVerifiedMappings
                    ? 'Explore Mapped Seating Sections'
                    : 'Explore Seating Sections (Estimated)'}
                </span>
              </div>
              {selectedSector && (
                <button
                  type="button"
                  onClick={() => handleSelectSector(null)}
                  className="font-mono text-[11px] text-[#34D399] hover:underline cursor-pointer"
                >
                  Clear Section
                </button>
              )}
            </div>

            <div className="flex flex-wrap gap-1.5">
              {sectionOverlays.map((sec) => {
                const lookupKey = sec.sectorId ?? sec.sectionCode;
                const isActive =
                  selectedSectorId === sec.sectionCode ||
                  selectedSectorId === lookupKey;
                return (
                  <button
                    key={sec.id}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => handleSelectSector(isActive ? null : lookupKey)}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-medium transition-colors cursor-pointer',
                      isActive
                        ? 'border-[#10B981]/60 bg-[#10B981]/20 text-[#A7F3D0]'
                        : 'border-white/[0.1] bg-[#080B10] text-text-secondary hover:text-text-primary',
                    )}
                  >
                    <span
                      className={cn(
                        'w-1.5 h-1.5 rounded-full',
                        sec.isVerified ? 'bg-[#10B981]' : 'bg-[#F59E0B]',
                      )}
                      aria-hidden="true"
                    />
                    <span>{sec.standName || sec.name}</span>
                    {sec.associatedGateCodes[0] && (
                      <span className="font-mono text-[9px] text-text-secondary">
                        {sec.associatedGateCodes[0]}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div
            data-testid="nms-gate-directory"
            className="pt-3 border-t border-white/[0.08] space-y-2.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-headline font-bold uppercase tracking-wider text-text-primary">
                <DoorOpen className="w-3.5 h-3.5 text-[#38BDF8]" aria-hidden="true" />
                <span>
                  Stadium Gates &amp; Entrances (
                  {effectiveBundle?.hasVerifiedMappings
                    ? 'Verified Registry'
                    : 'Estimated Anchors'}
                  )
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  aria-pressed={showGateAndSectionOverlay}
                  onClick={() => setShowGateAndSectionOverlay((v) => !v)}
                  className={cn(
                    'rounded-full border px-2.5 py-0.5 font-mono text-[10px] cursor-pointer',
                    showGateAndSectionOverlay
                      ? 'border-[#10B981]/45 bg-[#10B981]/15 text-[#A7F3D0]'
                      : 'border-white/[0.1] text-text-secondary',
                  )}
                >
                  {showGateAndSectionOverlay ? '3D Pins On' : '3D Pins Off'}
                </button>
                {selectedGate && (
                  <button
                    type="button"
                    onClick={() => handleSelectGate(null)}
                    className="font-mono text-[11px] text-[#34D399] hover:underline cursor-pointer"
                  >
                    Clear Gate
                  </button>
                )}
              </div>
            </div>

            <div className="flex flex-wrap gap-1">
              {(
                [
                  { id: 'all', label: 'All Gates' },
                  { id: 'spectator', label: 'Spectator' },
                  { id: 'vip', label: 'VIP' },
                  { id: 'staff', label: 'Staff' },
                  { id: 'emergency', label: 'Emergency' },
                ] as const
              ).map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setGateCategoryFilter(cat.id)}
                  className={cn(
                    'rounded-full px-2.5 py-0.5 font-mono text-[10px] border cursor-pointer',
                    gateCategoryFilter === cat.id
                      ? 'border-[#38BDF8]/50 bg-[#38BDF8]/15 text-[#7DD3FC]'
                      : 'border-white/[0.08] bg-[#080B10] text-text-secondary hover:text-text-primary',
                  )}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {filteredGates.map((gate) => {
                const active = gate.gateCode === selectedGateCode;
                return (
                  <button
                    key={gate.id}
                    type="button"
                    onClick={() => handleSelectGate(active ? null : gate)}
                    aria-pressed={active}
                    className={cn(
                      'text-left rounded-xl border p-2.5 transition-colors cursor-pointer space-y-1',
                      active
                        ? 'border-[#38BDF8]/60 bg-[#38BDF8]/12'
                        : 'border-white/[0.08] bg-[#080B10] hover:border-white/20',
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-bold text-text-primary">
                        {gate.gateCode}
                      </span>
                      <span
                        className={cn(
                          'font-mono text-[9px] uppercase px-1.5 py-0.5 rounded-full border',
                          gate.isVerified
                            ? 'border-[#10B981]/45 bg-[#10B981]/15 text-[#A7F3D0]'
                            : 'border-[#F59E0B]/40 bg-[#F59E0B]/15 text-[#FDE68A]',
                        )}
                      >
                        {gate.provenanceStatus}
                      </span>
                    </div>
                    <div className="text-[11px] text-text-secondary line-clamp-1">
                      {gate.name}
                    </div>
                    <div className="text-[10px] font-mono text-text-secondary flex flex-wrap gap-x-2">
                      <span>{gate.gateType}</span>
                      <span>• {gate.accessible ? 'Accessible' : 'Standard'}</span>
                      {gate.associatedSectionCodes.length > 0 && (
                        <span className="text-[#7DD3FC]">
                          • Sections: {gate.associatedSectionCodes.slice(0, 3).join(', ')}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            {selectedGate && (
              <div
                data-testid="nms-selected-gate-card"
                className="rounded-xl border border-[#38BDF8]/40 bg-[#38BDF8]/10 p-3 text-xs space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-bold text-[#7DD3FC]">
                    {selectedGate.gateCode} — {selectedGate.name}
                  </span>
                  <span className="font-mono text-[10px] text-text-secondary">
                    {selectedGate.turnstileCount} turnstiles
                  </span>
                </div>
                {selectedGate.entryRestrictions && (
                  <p className="text-[11px] text-text-secondary">
                    Restrictions: {selectedGate.entryRestrictions}
                  </p>
                )}
                {selectedGate.associatedSectionCodes.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <span className="text-[10px] text-text-secondary">Serves sections:</span>
                    {selectedGate.associatedSectionCodes.map((secCode) => (
                      <button
                        key={secCode}
                        type="button"
                        onClick={() => handleSelectSector(secCode)}
                        className="rounded-full border border-white/[0.15] bg-black/30 px-2 py-0.5 font-mono text-[10px] text-text-primary hover:border-[#10B981]/50 cursor-pointer"
                      >
                        {secCode}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-white/[0.08] space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-headline font-bold uppercase tracking-wider text-text-primary">
              <Layers className="w-3.5 h-3.5 text-[#34D399]" aria-hidden="true" />
              <span>Structural &amp; Concourse Layers</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  { key: 'playingField', label: 'Field & 11-Pitch Square' },
                  { key: 'lowerBowlAndSuites', label: 'Lower Bowl, Suites & Vomitories' },
                  { key: 'upperBowlAndFascia', label: 'Upper Tier & Jumbo LEDs' },
                  { key: 'yColumnsAndFacade', label: '48 Y-Columns & Facade' },
                  { key: 'ptfeRoofAndLedRing', label: 'PTFE Canopy & LED Halo' },
                  { key: 'concourseAndAmenities', label: 'Concourses, Kiosks & Gates' },
                  { key: 'podiumAndCampus', label: '12m Podium, Plaza & Parking' },
                ] as const
              ).map((item) => {
                const enabled = layers[item.key];
                return (
                  <button
                    key={item.key}
                    type="button"
                    aria-pressed={enabled}
                    onClick={() => handleToggleLayer(item.key)}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 font-mono text-[11px] transition-colors cursor-pointer',
                      enabled
                        ? 'border-[#10B981]/50 bg-[#10B981]/15 text-[#A7F3D0]'
                        : 'border-white/[0.1] bg-[#080B10] text-text-secondary hover:text-text-primary',
                    )}
                  >
                    <Eye className="w-3 h-3" aria-hidden="true" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </SurfaceCard>

        <SurfaceCard tone="default" padding="md" className="xl:col-span-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#34D399]" aria-hidden="true" />
              <h3 className="font-headline font-bold text-sm uppercase tracking-wider text-text-primary">
                Architectural Breakdown &amp; Provenance
              </h3>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {NMS_ARCHITECTURAL_ZONES.map((zone) => {
              const active = zone.id === selectedZone.id;
              return (
                <button
                  key={zone.id}
                  type="button"
                  onClick={() => setSelectedZoneId(zone.id)}
                  className={cn(
                    'rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer',
                    active
                      ? 'border-[#10B981]/60 bg-[#10B981]/20 text-[#A7F3D0]'
                      : 'border-white/[0.1] bg-[#080B10] text-text-secondary hover:text-text-primary',
                  )}
                >
                  {zone.title.split(' ').slice(0, 2).join(' ')}
                </button>
              );
            })}
          </div>

          <div className="rounded-2xl border border-white/[0.08] bg-[#080B10] p-4 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h4 className="font-headline font-bold text-base text-text-primary">
                  {selectedZone.title}
                </h4>
                <p className="font-mono text-[11px] text-[#34D399]">
                  {selectedZone.architectOrEngineer}
                </p>
              </div>
              <span
                className={cn(
                  'rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider',
                  PROVENANCE_CHIP_META[selectedZone.provenanceClass].badgeClass,
                )}
              >
                {selectedZone.provenanceBadge}
              </span>
            </div>

            <p className="text-xs text-text-secondary leading-relaxed">
              {selectedZone.summary}
            </p>

            <div className="space-y-1.5 pt-2 border-t border-white/[0.08]">
              {selectedZone.details.map((row) => {
                const chip = PROVENANCE_CHIP_META[row.provenance];
                return (
                  <div
                    key={row.label}
                    className="flex flex-wrap items-center justify-between gap-2 text-xs py-1"
                  >
                    <span className="text-text-secondary">{row.label}</span>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-semibold text-text-primary">
                        {row.value}
                      </span>
                      <span
                        className={cn(
                          'rounded-full border px-2 py-0.5 font-mono text-[9px] uppercase',
                          chip.badgeClass,
                        )}
                      >
                        {chip.label}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="pt-2">
              <Button
                variant="secondary"
                size="sm"
                fullWidth
                onClick={() => {
                  setSelectedSectorId(null);
                  handleSelectCamera(selectedZone.focusPresetId);
                }}
                leftIcon={<CheckCircle2 className="w-3.5 h-3.5 text-[#34D399]" aria-hidden="true" />}
              >
                Focus Camera on This Feature
              </Button>
            </div>
          </div>
        </SurfaceCard>
      </div>
    ),
    [
      activePreset,
      cameraPresetId,
      filteredGates,
      gateCategoryFilter,
      handleSelectCamera,
      handleSelectGate,
      handleSelectSector,
      handleToggleLayer,
      layers,
      sectionOverlays,
      selectedGate,
      selectedGateCode,
      selectedSector,
      selectedSectorId,
      selectedZone,
      showGateAndSectionOverlay,
      effectiveBundle?.hasVerifiedMappings,
    ],
  );

  return (
    <section
      aria-label="Narendra Modi Stadium Architectural 3D Digital Twin"
      data-testid="nms-architect-twin-viewer"
      className={cn(
        'space-y-5',
        isFullscreen &&
          'fixed inset-0 z-50 overflow-y-auto bg-[#050608]/98 backdrop-blur-2xl p-4 sm:p-6',
      )}
    >
      {/* Top Provenance & Architectural Control Header */}
      <SurfaceCard tone="elevated" padding="md" className="space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge
                tone="info"
                dot
                icon={<Box className="w-3 h-3" aria-hidden="true" />}
              >
                Architectural Twin v2 • {NMS_ARCHITECTURAL_SPEC.stadiumCode}
              </StatusBadge>
              <StatusBadge
                tone="warning"
                icon={<AlertTriangle className="w-3 h-3" aria-hidden="true" />}
              >
                ESTIMATED 3D GEOMETRY
              </StatusBadge>
            </div>
            <h2 className="font-headline font-bold text-xl sm:text-2xl text-text-primary tracking-tight">
              {NMS_ARCHITECTURAL_SPEC.stadiumName} — Architectural Digital Twin
            </h2>
            <p className="text-xs sm:text-sm text-text-secondary">
              {NMS_ARCHITECTURAL_SPEC.city} • Populous / Walter P Moore structural massing, interior concourses &amp; PTFE tensile canopy study
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onSwitchToLegacyReference && (
              <Button
                variant="secondary"
                size="sm"
                onClick={onSwitchToLegacyReference}
              >
                Open Legacy Seat Explorer (v1)
              </Button>
            )}
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setIsFullscreen((v) => !v)}
              leftIcon={
                isFullscreen ? (
                  <Minimize2 className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
                )
              }
            >
              {isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
            </Button>
            {onClose && (
              <Button
                variant="ghost"
                size="sm"
                onClick={onClose}
                leftIcon={<ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />}
              >
                Back to Explorer
              </Button>
            )}
          </div>
        </div>

        {/* Honest Provenance Banner */}
        <div
          role="note"
          className="rounded-2xl border border-[#F59E0B]/35 bg-[#F59E0B]/10 px-4 py-3 flex items-start gap-3 text-xs text-[#FEF3C7]"
        >
          <ShieldAlert className="w-4 h-4 text-[#F59E0B] shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-1">
            <p className="font-semibold text-[#FDE68A]">
              {NMS_ARCHITECTURAL_SPEC.disclaimerTitle}
            </p>
            <p className="text-[#FDE68A]/85 leading-relaxed">
              {NMS_ARCHITECTURAL_SPEC.disclaimerMessage}
            </p>
            {effectiveBundle?.hasVerifiedMappings && (
              <p className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[#A7F3D0]">
                <ShieldCheck className="w-3.5 h-3.5 text-[#10B981]" aria-hidden="true" />
                Verified Spatial Overlay Active: {effectiveBundle.sections.length} section(s),{' '}
                {effectiveBundle.gates.length} gate(s), {effectiveBundle.seats.length} official seat(s).
              </p>
            )}
          </div>
        </div>

        {/* Interaction Mode, Lighting Atmosphere, Detail Level (LOD) + Reset Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Primary 3D Experience Modes */}
            <div
              role="group"
              aria-label="3D interaction mode"
              className="inline-flex flex-wrap items-center gap-1 rounded-full border border-[#10B981]/35 bg-[#07090D] p-1"
            >
              <button
                type="button"
                aria-pressed={interactionMode === 'explore'}
                onClick={() => handleSetInteractionMode('explore')}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-all cursor-pointer',
                  interactionMode === 'explore'
                    ? 'bg-[#10B981] text-[#03140D] font-semibold shadow-sm'
                    : 'text-text-secondary hover:text-text-primary hover:bg-white/[0.05]',
                )}
              >
                <Compass className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Explore Stadium</span>
              </button>
              <button
                type="button"
                aria-pressed={interactionMode === 'select_seat'}
                onClick={() => handleSetInteractionMode('select_seat')}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-all cursor-pointer',
                  interactionMode === 'select_seat'
                    ? 'bg-[#10B981] text-[#03140D] font-semibold shadow-sm'
                    : 'text-text-secondary hover:text-text-primary hover:bg-white/[0.05]',
                )}
              >
                <Crosshair className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Select Seat</span>
              </button>
              <button
                type="button"
                aria-pressed={interactionMode === 'spectator_view'}
                disabled={!selectedSeat}
                onClick={() => handleSetInteractionMode('spectator_view')}
                title={
                  selectedSeat
                    ? `View from ${selectedSeat.seatId}`
                    : 'Click any chair in the 3D bowl first'
                }
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-all',
                  !selectedSeat && 'opacity-45 cursor-not-allowed text-text-secondary',
                  selectedSeat &&
                    interactionMode === 'spectator_view' &&
                    'bg-[#10B981] text-[#03140D] font-semibold shadow-sm cursor-pointer',
                  selectedSeat &&
                    interactionMode !== 'spectator_view' &&
                    'text-[#A7F3D0] hover:bg-white/[0.06] cursor-pointer',
                )}
              >
                <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                <span>View From Seat</span>
              </button>
            </div>

            <div
              role="group"
              aria-label="Atmosphere lighting mode"
              className="inline-flex flex-wrap items-center gap-1.5 rounded-full border border-white/[0.1] bg-[#07090D] p-1"
            >
              {(
                [
                  { id: 'daylight', icon: Sun },
                  { id: 'sunset', icon: Sunset },
                  { id: 'night', icon: Moon },
                ] as const
              ).map((opt) => {
                const Icon = opt.icon;
                const active = lightingMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setLightingMode(opt.id)}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition-all cursor-pointer',
                      active
                        ? 'bg-[#10B981] text-[#03140D] font-semibold shadow-sm'
                        : 'text-text-secondary hover:text-text-primary hover:bg-white/[0.05]',
                    )}
                  >
                    <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{LIGHTING_PRESET_CONFIG[opt.id].label}</span>
                  </button>
                );
              })}
            </div>

            <div
              role="group"
              aria-label="Geometric level of detail"
              className="inline-flex flex-wrap items-center gap-1 rounded-full border border-white/[0.1] bg-[#07090D] p-1"
            >
              {(
                [
                  { id: 'auto', label: 'LOD Auto' },
                  { id: 1, label: 'LOD 1' },
                  { id: 2, label: 'LOD 2' },
                  { id: 3, label: 'LOD 3' },
                ] as const
              ).map((opt) => {
                const active = lodMode === opt.id;
                return (
                  <button
                    key={String(opt.id)}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setLodMode(opt.id)}
                    className={cn(
                      'rounded-full px-2.5 py-1.5 font-mono text-[11px] font-medium transition-all cursor-pointer',
                      active
                        ? 'bg-[#10B981]/20 border border-[#10B981]/50 text-[#A7F3D0] font-semibold'
                        : 'text-text-secondary hover:text-text-primary hover:bg-white/[0.05]',
                    )}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <Button
            variant="secondary"
            size="sm"
            onClick={() =>
              interactionMode === 'spectator_view'
                ? handleSetInteractionMode('explore')
                : handleSelectCamera(cameraPresetId)
            }
            leftIcon={<RotateCcw className="w-3.5 h-3.5 text-[#34D399]" aria-hidden="true" />}
          >
            {interactionMode === 'spectator_view'
              ? 'Return to 3D Exploration'
              : 'Recenter Camera'}
          </Button>
        </div>
      </SurfaceCard>

      {(highlightedSeatCode || initialGateCode || initialSectionCode) && (
        <div
          data-testid="nms-linked-ticket-banner"
          className="rounded-2xl border border-[#10B981]/35 bg-[#10B981]/10 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#D1FAE5]"
        >
          <span>
            <strong>Linked Ticket Focus:</strong>{' '}
            {[
              initialSectionCode ? `Section ${initialSectionCode}` : null,
              highlightedSeatCode ? `Seat ${highlightedSeatCode}` : null,
              initialGateCode ? `Recommended Gate ${initialGateCode}` : null,
            ]
              .filter(Boolean)
              .join(' • ')}{' '}
            ({isHighlightedSeatVerified ? 'VERIFIED COORDINATES' : 'ESTIMATED VISUAL FOCUS'})
          </span>
          {highlightedSeatCoords && (
            <button
              type="button"
              onClick={() => {
                setCustomCameraFocus({
                  position: [
                    highlightedSeatCoords[0] * 0.88,
                    highlightedSeatCoords[1] + 5.5,
                    highlightedSeatCoords[2] * 0.88,
                  ],
                  target: highlightedSeatCoords,
                });
                setCameraToken((t) => t + 1);
              }}
              className="rounded-full bg-[#10B981]/20 border border-[#10B981]/45 px-3 py-1 font-mono text-[11px] text-[#A7F3D0] hover:bg-[#10B981]/30 cursor-pointer"
            >
              Focus Seat Pin
            </button>
          )}
        </div>
      )}

      {/* Main 3D Architectural Canvas Viewport */}
      {!webglAvailable ? (
        <SurfaceCard tone="default" padding="lg" className="text-center space-y-3">
          <AlertTriangle className="w-7 h-7 text-[#F59E0B] mx-auto" aria-hidden="true" />
          <h3 className="font-headline font-bold text-base text-text-primary">
            WebGL Renderer Unavailable in Current Environment
          </h3>
          <p className="text-xs text-text-secondary max-w-lg mx-auto">
            An interactive WebGL context could not be created in this browser or test runner. Switch to a WebGL-enabled browser to explore the 3D scene.
          </p>
        </SurfaceCard>
      ) : (
        <div className="relative">
          <Suspense
            fallback={
              <div className="h-[560px] lg:h-[640px] w-full rounded-3xl border border-white/[0.1] bg-[#07090D] flex flex-col items-center justify-center gap-3 text-center p-6">
                <span className="w-9 h-9 rounded-full border-2 border-[#10B981] border-t-transparent animate-spin" />
                <p className="font-mono text-xs uppercase tracking-widest text-[#6EE7B7]">
                  Building Narendra Modi Stadium Architectural Scene...
                </p>
              </div>
            }
          >
            <LazyNmsArchitectScene
              cameraPresetId={cameraPresetId}
              cameraToken={cameraToken}
              customCameraFocus={customCameraFocus}
              interactionMode={interactionMode}
              spectatorRig={spectatorRig}
              lightingMode={lightingMode}
              lodMode={lodMode}
              onResolvedLodChange={setResolvedLodTier}
              layers={layers}
              selectedZoneId={selectedZoneId}
              selectedSectorId={selectedSectorId}
              selectedSeat={selectedSeat}
              hoveredSeat={hoveredSeat}
              onSelectZone={setSelectedZoneId}
              onHoverSeat={setHoveredSeat}
              onSelectSeat={handleSelectSeatFromScene}
              showGateAndSectionOverlay={showGateAndSectionOverlay}
              gateMarkers={gateMarkers}
              selectedGateCode={selectedGateCode}
              selectedSectionOverlay={selectedSectionOverlay}
              highlightedSeatWorldPos={effectiveHighlightedSeatWorldPos}
              isSeatVerified={isHighlightedSeatVerified}
              onSelectGate={handleSelectGate}
              showCrowdOverlay={showCrowdOverlay}
              crowdZones={crowdOverlayZones}
              selectedCrowdZoneCode={selectedCrowdZone?.zoneCode ?? null}
              evacuationRoutePoints={evacuationRoutePoints}
              isSimulatedEvacuation={isSimulatedEvacuation}
              intelligenceLayers={intelLayers}
              intelligenceMarkers={intelligenceMarkers}
              onSelectCrowdZone={(z) => setSelectedCrowdZone(z)}
              showFanOverlay={showFanOverlay}
              fanOverlayFacilities={fanOverlayFacilities}
              fanOverlayMeetingPoints={fanOverlayMeetingPoints}
              onSelectFanFacility={(fac) =>
                setSelectedFanPinLabel(`${fac.name} • ${fac.category.replace(/_/g, ' ')} (${fac.dataOrigin})`)
              }
              onSelectFanMeetingPoint={(mp) =>
                setSelectedFanPinLabel(`${mp.groupName}: ${mp.label} (${mp.dataOrigin})`)
              }
              heightClassName={isFullscreen ? 'h-[62vh]' : 'h-[560px] lg:h-[640px]'}
            />
          </Suspense>

          {(crowdOverlayZones.length > 0 ||
            intelligenceMarkers.length > 0 ||
            fanOverlayFacilities.length > 0 ||
            fanOverlayMeetingPoints.length > 0) && (
            <div className="absolute bottom-4 left-4 z-10 flex flex-wrap items-center gap-2 rounded-2xl border border-white/[0.12] bg-[#080B10]/90 px-3 py-2 backdrop-blur-md">
              {(fanOverlayFacilities.length > 0 || fanOverlayMeetingPoints.length > 0) && (
                <button
                  type="button"
                  aria-pressed={showFanOverlay}
                  onClick={() => setShowFanOverlay((prev) => !prev)}
                  className={cn(
                    'rounded-full border px-3 py-1 font-mono text-[11px] font-semibold cursor-pointer',
                    showFanOverlay
                      ? 'border-[#10B981] bg-[#10B981]/20 text-[#A7F3D0]'
                      : 'border-white/[0.15] bg-black/40 text-text-secondary hover:text-text-primary',
                  )}
                >
                  {showFanOverlay ? 'Hide Fan Pins' : 'Show Fan Pins'}
                </button>
              )}
              {selectedFanPinLabel && showFanOverlay && (
                <span className="font-mono text-[11px] text-[#A7F3D0]">{selectedFanPinLabel}</span>
              )}
              {(crowdOverlayZones.length > 0 || intelligenceMarkers.length > 0) && (
                <button
                  type="button"
                  aria-pressed={showCrowdOverlay}
                  onClick={() => setShowCrowdOverlay((prev) => !prev)}
                  className={cn(
                    'rounded-full border px-3 py-1 font-mono text-[11px] font-semibold cursor-pointer',
                    showCrowdOverlay
                      ? 'border-[#F59E0B] bg-[#F59E0B]/20 text-[#FDE68A]'
                      : 'border-white/[0.15] bg-black/40 text-text-secondary hover:text-text-primary',
                  )}
                >
                  {showCrowdOverlay ? 'Hide Intelligence Overlay' : 'Show Intelligence Overlay'}
                </button>
              )}
              {showCrowdOverlay && (
                <div className="flex flex-wrap items-center gap-1">
                  {([
                    ['historicalDensity', 'Hist'],
                    ['predictedDensity', 'Pred'],
                    ['congestionHotspots', 'Hotspots'],
                    ['gatePerformance', 'Gates'],
                    ['incidentDistribution', 'Inc'],
                    ['alertLocations', 'Alerts'],
                  ] as const).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={intelLayers[key]}
                      onClick={() =>
                        setIntelLayers((prev) => ({ ...prev, [key]: !prev[key] }))
                      }
                      className={cn(
                        'rounded-full border px-2 py-0.5 font-mono text-[10px] cursor-pointer',
                        intelLayers[key]
                          ? 'border-[#38BDF8]/60 bg-[#38BDF8]/20 text-[#BAE6FD]'
                          : 'border-white/[0.1] text-text-secondary hover:text-text-primary',
                      )}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
              {selectedCrowdZone && showCrowdOverlay && (
                <div className="flex items-center gap-2 text-[11px] font-mono text-text-primary">
                  <span>{selectedCrowdZone.zoneCode}: {selectedCrowdZone.densityPct}% ({selectedCrowdZone.densityLevel})</span>
                  <DataOriginBadge origin={selectedCrowdZone.dataOrigin} />
                  {selectedCrowdZone.measuredAt && (
                    <span className="text-text-secondary">
                      {new Date(selectedCrowdZone.measuredAt).toLocaleTimeString()}
                    </span>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Floating Viewport Camera & LOD Badge */}
          <div className="pointer-events-none absolute top-4 left-4 right-4 flex flex-wrap items-center justify-between gap-2">
            <div className="rounded-full bg-[#050608]/82 backdrop-blur-xl border border-white/[0.12] px-3.5 py-1.5 flex items-center gap-2 text-xs text-text-primary">
              <Camera className="w-3.5 h-3.5 text-[#34D399]" aria-hidden="true" />
              <span className="font-medium">
                {interactionMode === 'spectator_view' && selectedSeat
                  ? `Spectator Eye View • ${selectedSeat.seatId}`
                  : selectedSector
                    ? selectedSector.label
                    : activePreset.label}
              </span>
              <span className="text-white/25">•</span>
              <span className="font-mono text-[11px] text-text-secondary">
                {interactionMode === 'spectator_view'
                  ? 'Drag to look around from this seat'
                  : 'Drag to orbit • Scroll to zoom • Click any chair to select'}
              </span>
            </div>
            <div
              data-testid="nms-lod-badge"
              className="rounded-full bg-[#050608]/82 backdrop-blur-xl border border-[#10B981]/40 px-3 py-1.5 font-mono text-[11px] text-[#A7F3D0]"
            >
              {getLodBadgeLabel(lodMode === 'auto' ? resolvedLodTier : lodMode)}
              {lodMode === 'auto' ? ' (Auto)' : ' (Locked)'}
            </div>
          </div>

          {/* Floating Hovered Chair Tooltip */}
          {hoveredSeat && (
            <div
              role="status"
              data-testid="nms-seat-hover-tooltip"
              className="pointer-events-none absolute bottom-4 left-4 rounded-2xl bg-[#050608]/90 backdrop-blur-xl border border-[#38BDF8]/45 px-3.5 py-2 text-xs shadow-lg"
            >
              <div className="font-mono text-[11px] font-semibold text-[#7DD3FC]">
                {hoveredSeat.seatId}
              </div>
              <div className="text-[11px] text-text-secondary">
                {hoveredSeat.tier === 'LOWER' ? 'Lower Tier' : 'Upper Tier'} •{' '}
                {hoveredSeat.standLabel} • Row {hoveredSeat.rowNumber}, Seat{' '}
                {hoveredSeat.seatNumber}
              </div>
            </div>
          )}

          {/* Compact Selected Seat HUD Overlay Panel */}
          {selectedSeat && (
            <div
              data-testid="nms-selected-seat-panel"
              className="mt-3 lg:mt-0 lg:absolute lg:bottom-4 lg:right-4 w-full lg:w-[320px] rounded-2xl border border-[#10B981]/45 bg-[#060A10]/92 backdrop-blur-2xl p-4 shadow-2xl space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#10B981]/15 border border-[#10B981]/40 text-[#A7F3D0]">
                      {selectedSeat.tier === 'LOWER' ? 'Lower Tier' : 'Upper Tier'}
                    </span>
                    <span
                      className={cn(
                        'font-mono text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full border',
                        seatMappingContext?.isVerifiedOfficialSeat
                          ? 'bg-[#10B981]/15 border-[#10B981]/45 text-[#A7F3D0]'
                          : 'bg-[#F59E0B]/15 border-[#F59E0B]/35 text-[#FDE68A]',
                      )}
                    >
                      {seatMappingContext?.provenanceStatus ?? 'ESTIMATED'}
                    </span>
                  </div>
                  <h4 className="font-headline font-bold text-sm text-text-primary truncate pt-1">
                    {NMS_ARCHITECTURAL_SPEC.stadiumName}
                  </h4>
                  <p className="font-mono text-[11px] text-[#34D399] truncate">
                    {seatMappingContext?.officialSeatCode ?? selectedSeat.seatId}
                  </p>
                  {seatMappingContext && (
                    <p className="text-[10px] text-text-secondary truncate">
                      {seatMappingContext.hierarchyPath}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  aria-label="Clear selected seat"
                  onClick={handleClearSeatSelection}
                  className="rounded-full p-1 text-text-secondary hover:text-text-primary hover:bg-white/[0.08] cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11px] border-t border-white/[0.08] pt-2.5">
                <div>
                  <span className="block text-text-secondary">Stand / Section</span>
                  <span className="font-medium text-text-primary">
                    {selectedSeat.standLabel} ({selectedSeat.sectionCode})
                  </span>
                </div>
                <div>
                  <span className="block text-text-secondary">Row / Seat</span>
                  <span className="font-mono font-semibold text-text-primary">
                    Row {selectedSeat.rowNumber} • Seat {selectedSeat.seatNumber}
                  </span>
                </div>
                <div>
                  <span className="block text-text-secondary">Seat Coords (Est.)</span>
                  <span className="font-mono text-text-primary">
                    {selectedSeat.worldPosition[0].toFixed(1)},{' '}
                    {selectedSeat.worldPosition[1].toFixed(1)},{' '}
                    {selectedSeat.worldPosition[2].toFixed(1)}m
                  </span>
                </div>
                <div>
                  <span className="block text-text-secondary">Camera Mode</span>
                  <span className="font-mono text-[#A7F3D0]">
                    {interactionMode === 'spectator_view'
                      ? 'View From Seat'
                      : interactionMode === 'select_seat'
                        ? 'Select Seat'
                        : 'Explore Stadium'}
                  </span>
                </div>
              </div>

              <div className="flex flex-col gap-2 pt-1">
                {seatMappingContext && seatMappingContext.recommendedGates.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-white/[0.08] bg-white/[0.03] px-2.5 py-2 text-[10px]">
                    <MapPin className="w-3 h-3 text-[#38BDF8] shrink-0" aria-hidden="true" />
                    <span className="text-text-secondary">Entry Gate:</span>
                    {seatMappingContext.recommendedGates.slice(0, 2).map((gate) => (
                      <button
                        key={gate.id}
                        type="button"
                        onClick={() => handleSelectGate(gate)}
                        className="font-mono text-[#7DD3FC] hover:underline cursor-pointer"
                      >
                        {gate.gateCode} ({gate.isVerified ? 'VERIFIED' : 'EST.'})
                      </button>
                    ))}
                  </div>
                )}

                {interactionMode === 'spectator_view' ? (
                  <Button
                    variant="primary"
                    size="sm"
                    fullWidth
                    onClick={() => handleSetInteractionMode('explore')}
                    leftIcon={<RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />}
                  >
                    Return to 3D Exploration
                  </Button>
                ) : (
                  <Button
                    variant="primary"
                    size="sm"
                    fullWidth
                    onClick={() => handleSetInteractionMode('spectator_view')}
                    leftIcon={<Eye className="w-3.5 h-3.5" aria-hidden="true" />}
                  >
                    View From This Seat
                  </Button>
                )}

                <div className="flex items-center gap-2">
                  {previousSeat && previousSeat.seatId !== selectedSeat.seatId && (
                    <Button
                      variant="secondary"
                      size="sm"
                      fullWidth
                      onClick={handleComparePreviousSeat}
                      leftIcon={<ArrowRightLeft className="w-3.5 h-3.5 text-[#34D399]" aria-hidden="true" />}
                    >
                      Compare Previous Seat
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={handleClearSeatSelection}
                  >
                    Clear Selection
                  </Button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Camera Perspectives, Directional Stand Explorer & Structural Layers */}
      {cameraAndInspectorPanels}
    </section>
  );
}

const NmsArchitectTwinViewer = memo(NmsArchitectTwinViewerComponent);
export default NmsArchitectTwinViewer;
