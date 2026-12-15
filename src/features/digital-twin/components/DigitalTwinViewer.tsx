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
import { findVerifiedGateOverlayMarker } from '@/features/matchday/companionUtils';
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
  highlightGateCode?: string | null;
  companionTicketId?: string | null;
  companionSeatLabel?: string | null;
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
  highlightGateCode = null,
  companionTicketId = null,
  companionSeatLabel = null,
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

  const matchedCompanionGateMarker = useMemo(
    () => findVerifiedGateOverlayMarker(allStadiumOverlays.markers, highlightGateCode),
    [allStadiumOverlays.markers, highlightGateCode],
  );

  useEffect(() => {
    if (matchedCompanionGateMarker) {
      setSelectedSection(null);
      setSelectedOverlayId(matchedCompanionGateMarker.id);
    }
  }, [matchedCompanionGateMarker]);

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
      {/* Top 3D Stage Header Strip */}
      <div className="sx-surface rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <StadiumXLogo variant="icon" size="xs" decorative />
          <Box className="w-4 h-4 text-[#00D9FF]" aria-hidden="true" />
          <span className="font-headline font-semibold text-sm text-text-primary">
            3D Digital Twin — {stadium.code}
          </span>
          {activeLevel && (
            <span className="inline-flex items-center gap-1 rounded-lg border border-[rgba(130,144,168,0.2)] bg-surface-secondary px-2 py-0.5 font-mono text-[11px] text-[#8CEEFF]">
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
          <span className="font-mono text-[11px] text-text-secondary">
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

      {(companionTicketId || highlightGateCode) && (
        <div
          data-testid="digital-twin-companion-banner"
          className="rounded-xl border border-[#A78BFA]/35 bg-[#A78BFA]/10 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#E4DBFF]"
        >
          <span>
            <strong className="font-mono text-[#A78BFA] uppercase tracking-wider mr-1.5">
              Matchday Companion:
            </strong>
            {companionTicketId ? `Pass ${companionTicketId}` : 'Ticket Context'}
            {companionSeatLabel ? ` • Seat ${companionSeatLabel}` : ''}
            {matchedCompanionGateMarker
              ? ` • Highlighted Verified Gate: ${matchedCompanionGateMarker.name}`
              : highlightGateCode
                ? ` • Gate ${highlightGateCode} has no published 3D pin yet (omitted rather than estimated)`
                : ''}
          </span>
          <span className="font-mono text-[11px] text-[#C4B5FD]">
            Official 3D seat coordinates not assumed
          </span>
        </div>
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
        <div className="space-y-4">
          {showInteractiveReferenceCanvas && (
            <div
              data-testid="nms-reference-active-banner"
              className="rounded-2xl border border-[#FFB547]/40 bg-[#FFB547]/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#FFD796]">
                    APPROXIMATE VISUAL REFERENCE MODEL (ESTIMATED)
                  </span>
                  <VenueProvenanceBadge status="ESTIMATED" compact />
                </div>
                <p className="text-xs text-text-secondary leading-relaxed">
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
                className="inline-flex items-center gap-1.5 rounded-xl border border-[rgba(130,144,168,0.28)] bg-surface-primary hover:bg-surface-secondary px-3.5 py-2 text-xs font-medium text-text-primary shrink-0 self-start sm:self-center transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00D9FF]"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
                Exit Reference Preview
              </button>
            </div>
          )}

          {!spatialFrame.crsVerified && (
            <div className="rounded-xl border border-[#FFB547]/35 bg-[#FFB547]/10 px-4 py-2.5 flex items-center gap-2 text-xs text-[#FFD796]">
              <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                Geographic alignment is unverified: displaying model in its local Three.js Y-up frame without a VERIFIED geographic CRS.
              </span>
            </div>
          )}

          {hasLevelMismatch && activeLevel && (
            <div className="rounded-xl border border-[#FFB547]/35 bg-[#FFB547]/10 px-4 py-2.5 flex items-center gap-2 text-xs text-[#FFD796]">
              <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                Selected level ({activeLevel.name}) is not explicitly listed in published model{' '}
                {validation.manifestVersion ? `v${validation.manifestVersion}` : ''} supported levels.
              </span>
            </div>
          )}

          {/* Dominant 3D Stadium Viewport */}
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

          {/* Interactive Structural Layer Visibility */}
          <div
            role="group"
            aria-label="3D Stadium Structural Layer Visibility"
            className="sx-surface rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-2.5"
          >
            <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-text-secondary">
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
                        ? 'inline-flex items-center gap-1.5 rounded-xl border border-[#00D9FF]/45 bg-[#00D9FF]/12 px-3 py-1.5 text-xs font-medium text-[#8CEEFF] cursor-pointer transition-colors'
                        : 'inline-flex items-center gap-1.5 rounded-xl border border-[rgba(130,144,168,0.2)] bg-surface-primary px-3 py-1.5 text-xs font-medium text-text-secondary hover:text-text-primary cursor-pointer transition-colors'
                    }
                  >
                    <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                    {layer.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Approximate Sector Highlighting & Visual Seat Exploration Panel */}
          {showInteractiveReferenceCanvas && (
            <div className="space-y-4">
              <div
                data-testid="nms-estimated-sector-panel"
                className="sx-surface rounded-2xl p-4 sm:p-5 space-y-3.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h4 className="font-headline text-sm sm:text-base font-semibold text-text-primary">
                      Approximate Bowl Sector &amp; Seat Exploration (ESTIMATED)
                    </h4>
                    <p className="text-xs text-text-secondary mt-0.5">
                      Choose a stand tier sector or click individual seats directly in the 3D bowl to inspect spectator sightlines toward the pitch.
                    </p>
                  </div>
                  <div className="flex rounded-xl border border-[rgba(130,144,168,0.22)] bg-surface-primary p-1 text-xs">
                    {(['LOWER', 'UPPER'] as const).map((tier) => (
                      <button
                        key={tier}
                        type="button"
                        aria-pressed={referenceTierTab === tier}
                        onClick={() => setReferenceTierTab(tier)}
                        className={
                          referenceTierTab === tier
                            ? 'px-3 py-1 rounded-lg bg-[#00D9FF] text-[#080D18] font-semibold uppercase cursor-pointer'
                            : 'px-3 py-1 rounded-lg text-text-secondary hover:text-text-primary uppercase cursor-pointer'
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
                            ? 'rounded-lg border border-[#00D9FF]/60 bg-[#00D9FF]/18 px-3 py-1.5 font-mono text-xs font-semibold text-[#8CEEFF] cursor-pointer transition-colors'
                            : 'rounded-lg border border-[rgba(130,144,168,0.2)] bg-surface-primary px-3 py-1.5 font-mono text-xs text-text-secondary hover:text-text-primary hover:border-[#00D9FF]/40 cursor-pointer transition-colors'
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

          {validation.manifestVersion && (
            <div className="rounded-xl border border-[#16C784]/30 bg-[#16C784]/8 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-text-secondary font-mono">
              <span className="text-[#7AE8BE]">
                {validation.modelName ?? 'Published Model'} • v{validation.manifestVersion} ({validation.format?.toUpperCase()})
              </span>
              <span>
                {validation.checksumSha256
                  ? `SHA-256: ${validation.checksumSha256.slice(0, 12)}…`
                  : ''}
                {validation.assetSizeBytes
                  ? ` • ${(validation.assetSizeBytes / (1024 * 1024)).toFixed(2)} MB`
                  : ''}
              </span>
            </div>
          )}

          <div className="rounded-xl border border-[rgba(130,144,168,0.16)] bg-surface-primary/80 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-text-secondary">
            <span className="flex items-center gap-1.5">
              {validation.isPublicVerified ? (
                <ShieldCheck className="w-3.5 h-3.5 text-[#16C784]" aria-hidden="true" />
              ) : (
                <Compass className="w-3.5 h-3.5 text-[#FFB547]" aria-hidden="true" />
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
