import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { AlertTriangle, Box, Compass, Eye, Layers, ShieldCheck, X } from 'lucide-react';
import { StadiumXLogo } from '@/components/StadiumXLogo';
import {
  DEFAULT_DIGITAL_TWIN_LAYER_VISIBILITY,
  NMS_ESTIMATED_REFERENCE_MANIFEST,
  NMS_ESTIMATED_SECTORS,
  findEstimatedSectorByMeshName,
  type DigitalTwinLayerVisibility,
} from '../models/nmsEstimatedReference';
import type {
  SeatCameraFocusMode,
  VisualSeatSelection,
} from '../types/seatExploration';
import {
  extractVisualSeatSelection,
  findRepresentativeSeatInBlock,
} from '../utils/seatExplorationUtils';
import { assessTicketingReadinessForViewer } from '@/features/onboarding/utils/readinessUtils';
import type { StadiumBookingReadinessDto } from '@/features/onboarding/types/onboarding';
import { NavigationStatusBanner } from '@/features/navigation/components/NavigationStatus';
import { VenueProvenanceBadge } from '@/features/venues/components/VenueProvenanceBadge';
import { useAppStore } from '@/shared/store/useAppStore';
import type {
  SeatingSectionDto,
  StadiumDto,
  StadiumFacilityDto,
  StadiumLevelDto,
  Venue3DReadinessMetadata,
  VenueCoordinateReferenceState,
  VenueGateDto,
} from '@/shared/types/venue';
import {
  DEFAULT_DIGITAL_TWIN_OVERLAY_VISIBILITY,
  type DigitalTwinAssetDescriptor,
  type DigitalTwinOverlayCategory,
  type DigitalTwinOverlayVisibility,
  type Venue3DModelManifestDto,
} from '../types/digitalTwin';
import { resolveDigitalTwinAssetDeliveryUrl } from '../api/digitalTwinApi';
import { buildDigitalTwinSpatialFrameSummary } from '../utils/digitalTwinCoordinates';
import { validateDigitalTwinAsset } from '../utils/digitalTwinModelValidation';
import {
  buildVerifiedSpatialOverlays,
  computeLevelCoverage,
} from '../utils/digitalTwinOverlays';
import { DigitalTwinEmptyState } from './DigitalTwinEmptyState';
import { DigitalTwinErrorState } from './DigitalTwinErrorState';
import { DigitalTwinLoadingState } from './DigitalTwinLoadingState';
import { DigitalTwinModelInfoPanel } from './DigitalTwinModelInfoPanel';
import { DigitalTwinOverlayControls } from './DigitalTwinOverlayControls';
import { DigitalTwinSeatInfoPanel } from './DigitalTwinSeatInfoPanel';
import { DigitalTwinSpatialInspector } from './DigitalTwinSpatialInspector';

const LazyDigitalTwinCanvas = lazy(() => import('./DigitalTwinCanvas'));

export function detectWebGLSupport(): boolean {
  if (typeof document === 'undefined') {
    return false;
  }
  try {
    const canvas = document.createElement('canvas');
    return Boolean(
      canvas.getContext('webgl2') ||
        canvas.getContext('webgl') ||
        canvas.getContext('experimental-webgl'),
    );
  } catch {
    return false;
  }
}

export interface DigitalTwinViewerProps {
  stadium: StadiumDto;
  levels: readonly StadiumLevelDto[];
  selectedLevelId: string | null;
  onSelectLevel?: (levelId: string | null) => void;
  gates?: readonly VenueGateDto[];
  facilities?: readonly StadiumFacilityDto[];
  sections?: readonly SeatingSectionDto[];
  overlayVisibility?: DigitalTwinOverlayVisibility;
  onChangeOverlayVisibility?: (next: DigitalTwinOverlayVisibility) => void;
  readiness3D: Venue3DReadinessMetadata | null;
  coordinateReferenceState: VenueCoordinateReferenceState | null;
  backendManifest?: Venue3DModelManifestDto | null;
  isManifestLoading?: boolean;
  manifestError?: unknown;
  onRetryManifest?: () => void;
  explicitAsset?: DigitalTwinAssetDescriptor | null;
  allowOperatorPreview?: boolean;
  initialReferencePreviewActive?: boolean;
  onExitReferencePreview?: () => void;
  onSwitchTo2D?: () => void;
  webglSupportedOverride?: boolean;
  bookingReadiness?: StadiumBookingReadinessDto | null;
}

export default function DigitalTwinViewer({
  stadium,
  levels,
  selectedLevelId,
  onSelectLevel,
  gates = [],
  facilities = [],
  sections = [],
  overlayVisibility,
  onChangeOverlayVisibility,
  readiness3D,
  coordinateReferenceState,
  backendManifest = null,
  isManifestLoading = false,
  manifestError = null,
  onRetryManifest,
  explicitAsset = null,
  allowOperatorPreview = false,
  initialReferencePreviewActive = false,
  onExitReferencePreview,
  onSwitchTo2D,
  webglSupportedOverride,
  bookingReadiness = null,
}: DigitalTwinViewerProps) {
  const backendRole = useAppStore((state) => state.backendRole);
  const backendSyncStatus = useAppStore((state) => state.backendSyncStatus);

  const [internalOverlayVisibility, setInternalOverlayVisibility] =
    useState<DigitalTwinOverlayVisibility>(DEFAULT_DIGITAL_TWIN_OVERLAY_VISIBILITY);
  const [selectedOverlayId, setSelectedOverlayId] = useState<string | null>(null);
  const [selectedSection, setSelectedSection] = useState<SeatingSectionDto | null>(null);
  const [isReferencePreviewActive, setIsReferencePreviewActive] = useState(
    initialReferencePreviewActive,
  );
  const [layerVisibility, setLayerVisibility] = useState<DigitalTwinLayerVisibility>(
    DEFAULT_DIGITAL_TWIN_LAYER_VISIBILITY,
  );
  const [selectedBlockName, setSelectedBlockName] = useState<string | null>(null);
  const [selectedSeat, setSelectedSeat] = useState<VisualSeatSelection | null>(null);
  const [cameraFocusMode, setCameraFocusMode] = useState<SeatCameraFocusMode>('overview');
  const [cameraFocusToken, setCameraFocusToken] = useState(0);
  const [loadedSceneReady, setLoadedSceneReady] = useState(false);
  const loadedSceneRef = useRef<THREE.Group | null>(null);
  const [referenceTierTab, setReferenceTierTab] = useState<'LOWER' | 'UPPER'>('LOWER');

  useEffect(() => {
    setSelectedOverlayId(null);
    setSelectedSection(null);
    setIsReferencePreviewActive(initialReferencePreviewActive);
    setSelectedBlockName(null);
    setSelectedSeat(null);
    setCameraFocusMode('overview');
    setCameraFocusToken(0);
    setLayerVisibility(DEFAULT_DIGITAL_TWIN_LAYER_VISIBILITY);
  }, [stadium.id, initialReferencePreviewActive]);

  const setCurrentScreen = useAppStore((state) => state.setCurrentScreen);

  const handleSelectSectorBlock = (meshName: string | null) => {
    setSelectedBlockName(meshName);
    setSelectedSeat(null);
    if (meshName) {
      const matched = findEstimatedSectorByMeshName(meshName);
      if (matched) {
        setReferenceTierTab(matched.tier);
      }
      setCameraFocusMode('sector');
      setCameraFocusToken((n) => n + 1);
    } else {
      setCameraFocusMode('overview');
      setCameraFocusToken((n) => n + 1);
    }
  };

  const handleSelectSeatFromScene = (seat: VisualSeatSelection) => {
    setSelectedSeat(seat);
    setSelectedBlockName(seat.blockName);
    setReferenceTierTab(seat.tier);
    setCameraFocusMode('seat');
    setCameraFocusToken((n) => n + 1);
  };

  const handleInspectRepresentativeSeat = () => {
    const scene = loadedSceneRef.current;
    const blockToInspect =
      selectedBlockName ??
      (referenceTierTab === 'UPPER' ? 'BLOCK_UPPER_N' : 'BLOCK_LOWER_N');
    if (!scene) return;
    const repTarget = findRepresentativeSeatInBlock(scene, blockToInspect);
    if (!repTarget) return;
    const extracted = extractVisualSeatSelection({
      stadiumCode: stadium.code,
      stadiumName: stadium.name,
      scene,
      target: repTarget,
    });
    if (extracted) {
      handleSelectSeatFromScene(extracted);
    }
  };

  const handleReturnToSeatMap = () => {
    if (selectedBlockName) {
      setCameraFocusMode('sector');
      setCameraFocusToken((n) => n + 1);
    } else {
      setCameraFocusMode('overview');
      setCameraFocusToken((n) => n + 1);
    }
  };

  const handleReturnToOverview = () => {
    setCameraFocusMode('overview');
    setCameraFocusToken((n) => n + 1);
  };

  const handleClearSeatAndSector = () => {
    setSelectedSeat(null);
    setSelectedBlockName(null);
    setCameraFocusMode('overview');
    setCameraFocusToken((n) => n + 1);
  };

  const effectiveOverlayVisibility = overlayVisibility ?? internalOverlayVisibility;
  const handleToggleOverlayCategory = (category: DigitalTwinOverlayCategory) => {
    const next: DigitalTwinOverlayVisibility = {
      ...effectiveOverlayVisibility,
      [category]: !effectiveOverlayVisibility[category],
    };
    if (onChangeOverlayVisibility) {
      onChangeOverlayVisibility(next);
      return;
    }
    setInternalOverlayVisibility(next);
  };

  const webglSupported =
    webglSupportedOverride !== undefined
      ? webglSupportedOverride
      : detectWebGLSupport();

  const validation = useMemo(
    () =>
      validateDigitalTwinAsset({
        readiness3D,
        backendManifest,
        explicitAsset,
        allowOperatorPreview,
        auth: { backendRole, backendSyncStatus },
      }),
    [readiness3D, backendManifest, explicitAsset, allowOperatorPreview, backendRole, backendSyncStatus],
  );

  const spatialFrame = useMemo(
    () =>
      buildDigitalTwinSpatialFrameSummary({
        readiness3D,
        coordinateReferenceState,
      }),
    [readiness3D, coordinateReferenceState],
  );

  const levelCoverage = useMemo(
    () =>
      computeLevelCoverage({
        levels,
        backendManifest,
        validation,
        selectedLevelId,
      }),
    [levels, backendManifest, validation, selectedLevelId],
  );

  const allStadiumOverlays = useMemo(
    () =>
      buildVerifiedSpatialOverlays({
        stadiumId: stadium.id,
        levels,
        gates,
        facilities,
        sections,
        selectedLevelId: null,
        coordinateReferenceState,
      }),
    [stadium.id, levels, gates, facilities, sections, coordinateReferenceState],
  );

  const levelFilteredOverlays = useMemo(
    () =>
      selectedLevelId
        ? buildVerifiedSpatialOverlays({
            stadiumId: stadium.id,
            levels,
            gates,
            facilities,
            sections,
            selectedLevelId,
            coordinateReferenceState,
          })
        : allStadiumOverlays,
    [stadium.id, levels, gates, facilities, sections, selectedLevelId, coordinateReferenceState, allStadiumOverlays],
  );

  const visibleMarkers = useMemo(
    () =>
      levelFilteredOverlays.markers.filter(
        (marker) => effectiveOverlayVisibility[marker.category],
      ),
    [levelFilteredOverlays.markers, effectiveOverlayVisibility],
  );

  const selectedOverlayItem = useMemo(
    () =>
      selectedOverlayId
        ? allStadiumOverlays.markers.find((m) => m.id === selectedOverlayId) ?? null
        : null,
    [allStadiumOverlays.markers, selectedOverlayId],
  );

  const selectedOverlayHiddenByLevel = Boolean(
    selectedOverlayItem &&
      !visibleMarkers.some((m) => m.id === selectedOverlayItem.id),
  );

  const resolvedCanvasAssetUrl = useMemo(() => {
    if (isReferencePreviewActive && !validation.canRenderCanvas) {
      return NMS_ESTIMATED_REFERENCE_MANIFEST.assetUrl;
    }
    if (!validation.assetUrl) {
      return null;
    }
    return (
      resolveDigitalTwinAssetDeliveryUrl(validation.assetUrl, {
        stadiumId: stadium.id,
        operatorModelId: backendManifest?.id ?? null,
        isOperatorPreview: validation.status === 'unverified_operator_preview',
      }) ?? validation.assetUrl
    );
  }, [
    isReferencePreviewActive,
    validation.canRenderCanvas,
    validation.assetUrl,
    validation.status,
    stadium.id,
    backendManifest?.id,
  ]);

  const showInteractiveReferenceCanvas =
    isReferencePreviewActive && !validation.canRenderCanvas && webglSupported;
  const canRenderSceneCanvas =
    (validation.canRenderCanvas && Boolean(resolvedCanvasAssetUrl)) ||
    showInteractiveReferenceCanvas;
  const selectedSectorInfo = findEstimatedSectorByMeshName(selectedBlockName);
  const isEstimatedNms =
    stadium.code?.toUpperCase() === NMS_ESTIMATED_REFERENCE_MANIFEST.stadiumCode;

  const activeLevel = selectedLevelId
    ? levels.find((l) => l.id === selectedLevelId) ?? null
    : null;

  const hasLevelMismatch =
    Boolean(activeLevel) &&
    Array.isArray(validation.supportedLevelIds) &&
    validation.supportedLevelIds.length > 0 &&
    !validation.supportedLevelIds.includes(activeLevel!.id);

  if (isManifestLoading) {
    return (
      <DigitalTwinLoadingState
        label={`Checking published 3D model manifest for ${stadium.name}...`}
      />
    );
  }

  if (manifestError) {
    const errMsg =
      manifestError instanceof Error
        ? manifestError.message
        : 'Unable to retrieve 3D model manifest from backend.';
    return (
      <DigitalTwinErrorState
        error={{
          code: 'MODEL_LOAD_FAILED',
          message: errMsg,
        }}
        onRetry={onRetryManifest}
        onSwitchTo2D={onSwitchTo2D}
      />
    );
  }

  return (
    <section
      aria-label={`3D Digital Twin Viewer for ${stadium.name}`}
      className="space-y-4"
    >
      {/* Header strip showing coordinate & provenance status */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-white/10 bg-black/40 px-4 py-3">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <StadiumXLogo variant="icon" size="xs" decorative />
          <Box className="w-4 h-4 text-cyan-400" aria-hidden="true" />
          <span className="font-mono font-bold uppercase tracking-wider text-white">
            3D Digital Twin — {stadium.code}
          </span>
          {activeLevel && (
            <span className="inline-flex items-center gap-1 rounded bg-white/10 px-2 py-0.5 font-mono text-[10px] text-cyan-200">
              <Layers className="w-3 h-3" aria-hidden="true" />
              L{activeLevel.levelIndex}: {activeLevel.name} ({activeLevel.elevationMeters}m)
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <VenueProvenanceBadge
            status={
              showInteractiveReferenceCanvas
                ? NMS_ESTIMATED_REFERENCE_MANIFEST.provenanceStatus
                : validation.provenanceStatus
            }
            compact
          />
          <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-400">
            Three.js Y-Up Frame
          </span>
        </div>
      </div>

      {/* Explicit non-public warning if operator preview is active */}
      {validation.status === 'unverified_operator_preview' && (
        <NavigationStatusBanner
          tone="simulation"
          title="Operator Non-Public 3D Preview"
          message={`Displaying unverified ${validation.provenanceStatus} model asset strictly in authenticated operator mode. Public fans cannot view unverified models.`}
        />
      )}

      {/* Main Content: Provenance-gated before touching WebGL or Three.js chunk */}
      {!canRenderSceneCanvas || !resolvedCanvasAssetUrl ? (
        <DigitalTwinEmptyState
          stadium={stadium}
          validation={validation}
          spatialFrame={spatialFrame}
          webglSupported={webglSupported}
          onEnableReferencePreview={
            isEstimatedNms ? () => setIsReferencePreviewActive(true) : undefined
          }
        />
      ) : !webglSupported ? (
        <DigitalTwinErrorState
          error={{
            code: 'WEBGL_UNAVAILABLE',
            message:
              'WebGL is unavailable or disabled in this browser environment. Switch back to 2D Spatial View to inspect verified venue data.',
          }}
          onSwitchTo2D={onSwitchTo2D}
        />
      ) : (
        <div className="space-y-3">
          {showInteractiveReferenceCanvas && (
            <div
              data-testid="nms-reference-active-banner"
              className="rounded-2xl border border-amber-400/45 bg-amber-950/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-amber-200">
                    APPROXIMATE VISUAL REFERENCE MODEL (ESTIMATED)
                  </span>
                  <VenueProvenanceBadge status="ESTIMATED" compact />
                </div>
                <p className="text-xs text-amber-100/90 leading-relaxed">
                  Reconstructed from public architectural &amp; photographic references. Not surveyed CAD/BIM geometry; never valid for exact seat inventory or indoor turn-by-turn navigation.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsReferencePreviewActive(false);
                  setSelectedBlockName(null);
                  onExitReferencePreview?.();
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-black/50 hover:bg-white/10 px-3 py-2 font-mono text-xs uppercase tracking-wider text-zinc-200 shrink-0 self-start sm:self-center"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
                Exit Reference Preview
              </button>
            </div>
          )}

          {!spatialFrame.crsVerified && (
            <div className="rounded-xl border border-amber-400/35 bg-amber-500/10 px-3.5 py-2.5 flex items-center gap-2 text-xs text-amber-200">
              <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                Geographic alignment is unverified: displaying model in its local Three.js Y-up frame without a VERIFIED geographic CRS.
              </span>
            </div>
          )}

          {hasLevelMismatch && activeLevel && (
            <div className="rounded-xl border border-amber-400/35 bg-amber-500/10 px-3.5 py-2.5 flex items-center gap-2 text-xs text-amber-200">
              <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                Selected level ({activeLevel.name}) is not explicitly listed in published model{' '}
                {validation.manifestVersion ? `v${validation.manifestVersion}` : ''} supported levels.
              </span>
            </div>
          )}

          {validation.manifestVersion && (
            <div className="rounded-xl border border-emerald-400/25 bg-emerald-500/5 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-zinc-300">
              <span>
                {validation.modelName ?? 'Published Model'} • v{validation.manifestVersion} ({validation.format?.toUpperCase()})
              </span>
              <span className="text-zinc-400">
                {validation.checksumSha256
                  ? `SHA-256: ${validation.checksumSha256.slice(0, 12)}…`
                  : ''}
                {validation.assetSizeBytes
                  ? ` • ${(validation.assetSizeBytes / (1024 * 1024)).toFixed(2)} MB`
                  : ''}
              </span>
            </div>
          )}

          {/* Interactive Structural Layer Controls */}
          <div
            role="group"
            aria-label="3D Stadium Structural Layer Visibility"
            className="rounded-xl border border-white/10 bg-black/45 p-3 flex flex-wrap items-center justify-between gap-2"
          >
            <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-zinc-400">
              Structural Layers:
            </span>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { key: 'lowerTier', label: 'Lower Tier' },
                  { key: 'upperTier', label: 'Upper Tier' },
                  { key: 'groundAndPitch', label: 'Ground & Pitch' },
                  { key: 'roofCanopy', label: 'Roof Canopy' },
                  { key: 'facadeAndPodium', label: 'Facade & Podium' },
                ] as const
              ).map((layer) => {
                const active = layerVisibility[layer.key];
                return (
                  <button
                    key={layer.key}
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      setLayerVisibility((prev) => ({
                        ...prev,
                        [layer.key]: !prev[layer.key],
                      }))
                    }
                    className={
                      active
                        ? 'inline-flex items-center gap-1 rounded-lg border border-cyan-400/45 bg-cyan-500/15 px-2.5 py-1 font-mono text-[11px] uppercase tracking-wider text-cyan-200'
                        : 'inline-flex items-center gap-1 rounded-lg border border-white/10 bg-black/50 px-2.5 py-1 font-mono text-[11px] uppercase tracking-wider text-zinc-400 hover:text-white'
                    }
                  >
                    <Eye className="w-3 h-3" aria-hidden="true" />
                    {layer.label}
                  </button>
                );
              })}
            </div>
          </div>

          <Suspense
            fallback={
              <DigitalTwinLoadingState
                label={`Initializing 3D viewer for ${stadium.name}...`}
              />
            }
          >
            <LazyDigitalTwinCanvas
              assetUrl={resolvedCanvasAssetUrl}
              stadiumName={stadium.name}
              stadiumCode={stadium.code}
              expectedChecksumSha256={
                showInteractiveReferenceCanvas
                  ? NMS_ESTIMATED_REFERENCE_MANIFEST.checksumSha256
                  : validation.checksumSha256 ?? null
              }
              requiresAuth={validation.status === 'unverified_operator_preview'}
              overlayMarkers={visibleMarkers}
              selectedOverlayId={selectedOverlayId}
              onSelectOverlay={(id) => {
                setSelectedSection(null);
                setSelectedOverlayId(id);
              }}
              layerVisibility={layerVisibility}
              selectedBlockName={selectedBlockName}
              onSelectBlock={(meshName) => handleSelectSectorBlock(meshName)}
              selectedSeatTarget={
                selectedSeat
                  ? { meshName: selectedSeat.meshName, instanceId: selectedSeat.instanceId }
                  : null
              }
              selectedSeat={selectedSeat}
              cameraFocusMode={cameraFocusMode}
              cameraFocusToken={cameraFocusToken}
              onSelectSeatFromScene={handleSelectSeatFromScene}
              onSceneLoaded={(sc) => {
                loadedSceneRef.current = sc;
                setLoadedSceneReady(Boolean(sc));
              }}
              onClearCameraFocus={() => setCameraFocusMode('overview')}
              onExitSeatPerspective={handleReturnToSeatMap}
              onReturnToOverview={handleReturnToOverview}
              onSwitchTo2D={onSwitchTo2D}
            />
          </Suspense>

          {/* Approximate Sector Highlighting & Visual Seat Exploration Panel */}
          {showInteractiveReferenceCanvas && (
            <div className="space-y-3">
              <div
                data-testid="nms-estimated-sector-panel"
                className="rounded-2xl border border-white/10 bg-black/45 p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="font-mono text-xs font-bold uppercase tracking-wider text-white">
                      Approximate Bowl Sector &amp; Seat Exploration (ESTIMATED)
                    </h4>
                    <p className="text-[11px] text-zinc-400">
                      Click any sector chip or 3D seat row to inspect approximate spectator sightlines toward the cricket pitch.
                    </p>
                  </div>
                  <div className="flex rounded-xl border border-white/15 bg-black/60 p-0.5 font-mono text-[10px]">
                    {(['LOWER', 'UPPER'] as const).map((tier) => (
                      <button
                        key={tier}
                        type="button"
                        aria-pressed={referenceTierTab === tier}
                        onClick={() => setReferenceTierTab(tier)}
                        className={
                          referenceTierTab === tier
                            ? 'px-2.5 py-1 rounded-lg bg-cyan-400 text-black font-bold uppercase'
                            : 'px-2.5 py-1 rounded-lg text-zinc-400 hover:text-white uppercase'
                        }
                      >
                        {tier} TIER
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {NMS_ESTIMATED_SECTORS.map((sec) => {
                    const targetMesh =
                      referenceTierTab === 'LOWER' ? sec.lowerMeshName : sec.upperMeshName;
                    const active = selectedBlockName === targetMesh;
                    return (
                      <button
                        key={targetMesh}
                        type="button"
                        aria-pressed={active}
                        onClick={() =>
                          handleSelectSectorBlock(active ? null : targetMesh)
                        }
                        className={
                          active
                            ? 'rounded-lg border border-cyan-300 bg-cyan-400/20 px-2.5 py-1 font-mono text-[11px] font-bold text-cyan-200'
                            : 'rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 font-mono text-[11px] text-zinc-300 hover:border-cyan-400/35'
                        }
                      >
                        {sec.code} ({referenceTierTab === 'LOWER' ? 'L' : 'U'})
                      </button>
                    );
                  })}
                </div>
              </div>

              <DigitalTwinSeatInfoPanel
                stadiumName={stadium.name}
                stadiumCode={stadium.code}
                selectedSectorInfo={selectedSectorInfo}
                selectedSeat={selectedSeat}
                cameraFocusMode={cameraFocusMode}
                canInspectRepresentativeSeat={loadedSceneReady}
                onInspectRepresentativeSeat={handleInspectRepresentativeSeat}
                onEnterSeatPerspective={() => {
                  setCameraFocusMode('seat');
                  setCameraFocusToken((n) => n + 1);
                }}
                onReturnToSeatMap={handleReturnToSeatMap}
                onReturnToOverview={handleReturnToOverview}
                onClearSelection={handleClearSeatAndSector}
                onBrowseSampleEvents={() => setCurrentScreen('events')}
                ticketingAssessmentOverride={assessTicketingReadinessForViewer({
                  stadiumCode: stadium.code,
                  modelProvenanceStatus: validation.provenanceStatus,
                  readiness: bookingReadiness,
                })}
              />
            </div>
          )}

          <div className="rounded-xl border border-white/10 bg-black/35 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-zinc-400">
            <span className="flex items-center gap-1.5">
              {validation.isPublicVerified ? (
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-300" aria-hidden="true" />
              ) : (
                <Compass className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
              )}
              {spatialFrame.axisMappingLabel}
            </span>
            {spatialFrame.levels.length > 0 && (
              <span>
                {spatialFrame.levels.length} level elevations aligned to Three.js +Y
              </span>
            )}
          </div>
        </div>
      )}

      {/* Level Coverage, Verified Spatial Overlays & Object Inspector */}
      <DigitalTwinOverlayControls
        levelCoverage={levelCoverage}
        selectedLevelId={selectedLevelId}
        onSelectLevel={onSelectLevel}
        overlayVisibility={effectiveOverlayVisibility}
        onToggleCategory={handleToggleOverlayCategory}
        overlays={levelFilteredOverlays}
        visibleMarkers={visibleMarkers}
        selectedOverlayId={selectedOverlayId}
        selectedSectionId={selectedSection?.id ?? null}
        onSelectOverlay={(id) => {
          setSelectedSection(null);
          setSelectedOverlayId(id);
        }}
        onSelectSection={(sec) => {
          setSelectedOverlayId(null);
          setSelectedSection(sec);
        }}
        showModelControls={Boolean(canRenderSceneCanvas)}
      />

      <DigitalTwinSpatialInspector
        selectedOverlay={selectedOverlayItem}
        selectedSection={selectedSection}
        selectedOverlayHiddenByLevel={selectedOverlayHiddenByLevel}
        levels={levels}
        onClearSelection={() => {
          setSelectedOverlayId(null);
          setSelectedSection(null);
        }}
      />

      <DigitalTwinModelInfoPanel
        validation={validation}
        backendManifest={backendManifest}
        levels={levels}
      />
    </section>
  );
}
