import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Box, Compass, Layers, ShieldCheck } from 'lucide-react';
import { StadiumXLogo } from '@/components/StadiumXLogo';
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
  onSwitchTo2D?: () => void;
  webglSupportedOverride?: boolean;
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
  onSwitchTo2D,
  webglSupportedOverride,
}: DigitalTwinViewerProps) {
  const backendRole = useAppStore((state) => state.backendRole);
  const backendSyncStatus = useAppStore((state) => state.backendSyncStatus);

  const [internalOverlayVisibility, setInternalOverlayVisibility] =
    useState<DigitalTwinOverlayVisibility>(DEFAULT_DIGITAL_TWIN_OVERLAY_VISIBILITY);
  const [selectedOverlayId, setSelectedOverlayId] = useState<string | null>(null);
  const [selectedSection, setSelectedSection] = useState<SeatingSectionDto | null>(null);

  useEffect(() => {
    setSelectedOverlayId(null);
    setSelectedSection(null);
  }, [stadium.id]);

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
  }, [validation.assetUrl, validation.status, stadium.id, backendManifest?.id]);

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
          <VenueProvenanceBadge status={validation.provenanceStatus} compact />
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
      {!validation.canRenderCanvas || !validation.assetUrl ? (
        <DigitalTwinEmptyState
          stadium={stadium}
          validation={validation}
          spatialFrame={spatialFrame}
          webglSupported={webglSupported}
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

          <Suspense
            fallback={
              <DigitalTwinLoadingState
                label={`Initializing 3D viewer for ${stadium.name}...`}
              />
            }
          >
            <LazyDigitalTwinCanvas
              assetUrl={resolvedCanvasAssetUrl ?? validation.assetUrl}
              stadiumName={stadium.name}
              stadiumCode={stadium.code}
              expectedChecksumSha256={validation.checksumSha256 ?? null}
              requiresAuth={validation.status === 'unverified_operator_preview'}
              overlayMarkers={visibleMarkers}
              selectedOverlayId={selectedOverlayId}
              onSelectOverlay={(id) => {
                setSelectedSection(null);
                setSelectedOverlayId(id);
              }}
              onSwitchTo2D={onSwitchTo2D}
            />
          </Suspense>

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
        showModelControls={Boolean(validation.canRenderCanvas && resolvedCanvasAssetUrl)}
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
