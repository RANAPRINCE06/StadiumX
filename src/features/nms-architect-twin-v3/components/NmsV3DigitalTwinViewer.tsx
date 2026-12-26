import { lazy, memo, Suspense, useCallback, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  Crosshair,
  ExternalLink,
  Eye,
  Layers,
  Moon,
  RotateCcw,
  ShieldCheck,
  Sun,
  Sunset,
  X,
} from 'lucide-react';
import type { NmsLightingPresetId } from '@/features/nms-architect-twin/nmsArchitectData';
import {
  getLodBadgeLabel,
  type NmsLodMode,
  type NmsLodTier,
} from '@/features/nms-architect-twin/utils/lodUtils';
import {
  computeSpectatorCameraFromSeat,
  type NmsInteractionMode,
  type NmsSeatSelectionRecord,
} from '@/features/nms-architect-twin/utils/seatSelectionUtils';
import type { IntelligenceMarkerPoint } from '@/features/nms-architect-twin/components/CrowdFlowOverlay';
import type {
  FanOverlayFacilityPin,
  FanOverlayMeetingPointPin,
} from '@/features/nms-architect-twin/components/FanOverlayLayer';
import type { CrowdOverlayZoneMarker } from '@/features/operations/operationsTypes';
import { Button, StatusBadge, SurfaceCard } from '@/shared/components/ui';
import { cn } from '@/shared/lib/utils';
import {
  DEFAULT_NMS_V3_LAYER_VISIBILITY,
  NMS_V3_CAMERA_PRESETS,
  NMS_V3_SPEC,
  type NmsV3CameraPresetId,
  type NmsV3LayerVisibility,
} from '../nmsV3Spec';
import {
  NMS_V3_CAPACITY_DISCREPANCY,
  NMS_V3_PRIMARY_SOURCES,
  NMS_V3_UNAVAILABLE_DATA,
  type V3ConfidenceLevel,
} from '../manifests/nmsV3ReferenceManifest';
import {
  NMS_V3_MEASUREMENT_MANIFEST,
  NMS_V3_SUMMARY_COUNTS,
} from '../manifests/nmsV3MeasurementManifest';

const LazyNmsV3Scene = lazy(() => import('./NmsV3Scene'));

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

const CONFIDENCE_STYLE: Readonly<Record<V3ConfidenceLevel, string>> = {
  VERIFIED: 'border-[#10B981]/40 bg-[#10B981]/12 text-[#A7F3D0]',
  REFERENCE_DERIVED: 'border-[#38BDF8]/40 bg-[#38BDF8]/12 text-[#BAE6FD]',
  ESTIMATED: 'border-[#F59E0B]/40 bg-[#F59E0B]/12 text-[#FDE68A]',
  UNAVAILABLE: 'border-[#F43F5E]/40 bg-[#F43F5E]/12 text-[#FECDD3]',
};

const LAYER_LABELS: readonly { key: keyof NmsV3LayerVisibility; label: string }[] = [
  { key: 'playingFieldAndPitches', label: '180×150yd Field & 11 Pitches' },
  { key: 'twoTierBowl', label: 'Two-Tier Bowl & 42 Rakers' },
  { key: 'corporateBoxes76', label: '76 Corporate Boxes' },
  { key: 'yColumnsAndSeismicGap', label: '42 Y-Columns & Zone III Gap' },
  { key: 'ptfeTensileRoof30m', label: '30m PTFE Tensile Roof & LED' },
  { key: 'sculptedFacadeAndPodium', label: 'Facade, 12m Podium & Ramp' },
  { key: 'instancedChairs47904', label: '47,904 Chairs (v2 EST.)' },
  { key: 'practiceGroundsAndSite', label: '63-Ac Site & 3 Practice Ovals' },
];

export interface NmsV3DigitalTwinViewerProps {
  crowdOverlayZones?: readonly CrowdOverlayZoneMarker[];
  intelligenceMarkers?: readonly IntelligenceMarkerPoint[];
  defaultShowCrowdOverlay?: boolean;
  fanOverlayFacilities?: readonly FanOverlayFacilityPin[];
  fanOverlayMeetingPoints?: readonly FanOverlayMeetingPointPin[];
  defaultShowFanOverlay?: boolean;
  onClose?: () => void;
  onSwitchToV2?: () => void;
  onSwitchToLegacyV1?: () => void;
}

function NmsV3DigitalTwinViewerComponent({
  crowdOverlayZones = [],
  intelligenceMarkers = [],
  defaultShowCrowdOverlay = false,
  fanOverlayFacilities = [],
  fanOverlayMeetingPoints = [],
  defaultShowFanOverlay = false,
  onClose,
  onSwitchToV2,
  onSwitchToLegacyV1,
}: NmsV3DigitalTwinViewerProps) {
  const [activePresetId, setActivePresetId] =
    useState<NmsV3CameraPresetId>('exterior_reference');
  const [lightingMode, setLightingMode] = useState<NmsLightingPresetId>('daylight');
  const [layers, setLayers] = useState<NmsV3LayerVisibility>(DEFAULT_NMS_V3_LAYER_VISIBILITY);
  const [lodMode, setLodMode] = useState<NmsLodMode>('auto');
  const [effectiveLod, setEffectiveLod] = useState<NmsLodTier>(2);
  const [interactionMode, setInteractionMode] = useState<NmsInteractionMode>('explore');
  const [selectedSeat, setSelectedSeat] = useState<NmsSeatSelectionRecord | null>(null);
  const [hoveredSeat, setHoveredSeat] = useState<NmsSeatSelectionRecord | null>(null);
  const [showLayerPanel, setShowLayerPanel] = useState(false);
  const [showValidationDrawer, setShowValidationDrawer] = useState(false);
  const [showCrowdOverlay, setShowCrowdOverlay] = useState(defaultShowCrowdOverlay);
  const [showFanOverlay, setShowFanOverlay] = useState(defaultShowFanOverlay);
  const [sceneKey, setSceneKey] = useState(0);

  const webglReady = useMemo(() => isWebGlSupported(), []);

  const spectatorRig = useMemo(
    () => (selectedSeat ? computeSpectatorCameraFromSeat(selectedSeat) : null),
    [selectedSeat],
  );

  const toggleLayer = useCallback((key: keyof NmsV3LayerVisibility) => {
    setLayers((prev) => ({ ...prev, [key]: !prev[key] }));
  }, []);

  const handleSelectSeat = useCallback((seat: NmsSeatSelectionRecord) => {
    setSelectedSeat(seat);
  }, []);

  const handleResetView = useCallback(() => {
    setInteractionMode('explore');
    setActivePresetId('exterior_reference');
  }, []);

  const activePreset =
    NMS_V3_CAMERA_PRESETS.find((p) => p.id === activePresetId) ?? NMS_V3_CAMERA_PRESETS[0];

  return (
    <SurfaceCard tone="elevated" padding="md" className="border-[#38BDF8]/35 space-y-4">
      {/* Header & Provenance Banner */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge tone="info" icon={<ShieldCheck className="w-3 h-3" aria-hidden="true" />}>
              ARCHITECTURE v3 — REFERENCE-BASED (ESTIMATED)
            </StatusBadge>
            <StatusBadge tone="success">
              {NMS_V3_SUMMARY_COUNTS.correctedInV3} Corrected in v3
            </StatusBadge>
            <StatusBadge tone="neutral">{getLodBadgeLabel(effectiveLod)}</StatusBadge>
          </div>
          <h2 className="font-headline text-lg font-bold text-text-primary">
            {NMS_V3_SPEC.stadiumName} ({NMS_V3_SPEC.stadiumCode}) — Reference Reconstruction
          </h2>
          <p className="text-xs text-text-secondary max-w-3xl">
            Primary-source engineering geometry ({NMS_V3_SPEC.geometry.structuralBayCount} precast bays,{' '}
            {NMS_V3_SPEC.geometry.roofCantileverMeters} m PTFE cantilever,{' '}
            {NMS_V3_SPEC.geometry.podiumDeckY} m podium, {NMS_V3_SPEC.geometry.corporateBoxCount} corporate boxes,{' '}
            180×150 yd oval, {NMS_V3_SPEC.geometry.centralStripCount} soil strips). Not an official CAD/BIM survey.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setShowValidationDrawer((v) => !v)}
            leftIcon={<ClipboardCheck className="w-3.5 h-3.5 text-[#38BDF8]" aria-hidden="true" />}
          >
            {showValidationDrawer ? 'Hide Validation' : 'Validation & Compare'}
          </Button>
          {onSwitchToV2 && (
            <Button
              variant="secondary"
              size="sm"
              onClick={onSwitchToV2}
              leftIcon={<ArrowRightLeft className="w-3.5 h-3.5" aria-hidden="true" />}
            >
              Switch to v2
            </Button>
          )}
          {onSwitchToLegacyV1 && (
            <Button
              variant="secondary"
              size="sm"
              onClick={onSwitchToLegacyV1}
              leftIcon={<ArrowRightLeft className="w-3.5 h-3.5" aria-hidden="true" />}
            >
              Switch to v1 GLB
            </Button>
          )}
          {onClose && (
            <Button
              variant="ghost"
              size="sm"
              onClick={onClose}
              aria-label="Close v3 Architectural Twin"
              leftIcon={<X className="w-3.5 h-3.5" aria-hidden="true" />}
            >
              Close
            </Button>
          )}
        </div>
      </div>

      {/* Explicit Capacity & Provenance Safety Strip */}
      <div className="flex items-start gap-2.5 rounded-xl border border-[#F59E0B]/35 bg-[#F59E0B]/10 px-3.5 py-2.5 text-xs text-[#FDE68A]">
        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#F59E0B]" aria-hidden="true" />
        <span>
          <strong>Capacity Provenance:</strong> Current official listing is{' '}
          <strong className="font-mono">
            {NMS_V3_CAPACITY_DISCREPANCY.currentListedCapacity.toLocaleString('en-US')}
          </strong>{' '}
          (early Populous brief cited{' '}
          <strong className="font-mono">
            {NMS_V3_CAPACITY_DISCREPANCY.historicalDesignCapacity.toLocaleString('en-US')}
          </strong>
          ). The{' '}
          <strong className="font-mono">
            {NMS_V3_CAPACITY_DISCREPANCY.proceduralGeometryChairCount.toLocaleString('en-US')}
          </strong>{' '}
          instanced chairs reused from v2 are <strong className="font-mono">ESTIMATED</strong>{' '}
          visualization geometry — NOT official bookable seat inventory.
        </span>
      </div>

      {/* Toolbar: Lighting, Interaction Modes, Overlays & Layers */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#0B111E]/70 px-3 py-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {(['daylight', 'sunset', 'night'] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setLightingMode(mode)}
              className={cn(
                'inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-medium transition cursor-pointer',
                lightingMode === mode
                  ? 'bg-[#38BDF8]/20 text-[#E0F2FE] border border-[#38BDF8]/40'
                  : 'text-text-secondary hover:text-white border border-transparent',
              )}
            >
              {mode === 'daylight' && <Sun className="w-3 h-3" aria-hidden="true" />}
              {mode === 'sunset' && <Sunset className="w-3 h-3" aria-hidden="true" />}
              {mode === 'night' && <Moon className="w-3 h-3" aria-hidden="true" />}
              {mode === 'daylight' ? 'Daylight' : mode === 'sunset' ? 'Sunset' : 'Night LED'}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setInteractionMode('explore')}
            className={cn(
              'inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-medium cursor-pointer border',
              interactionMode === 'explore'
                ? 'bg-[#10B981]/20 text-[#A7F3D0] border-[#10B981]/40'
                : 'text-text-secondary border-transparent hover:text-white',
            )}
          >
            <Camera className="w-3 h-3" aria-hidden="true" />
            Explore
          </button>
          <button
            type="button"
            onClick={() => setInteractionMode('select_seat')}
            className={cn(
              'inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-medium cursor-pointer border',
              interactionMode === 'select_seat'
                ? 'bg-[#10B981]/20 text-[#A7F3D0] border-[#10B981]/40'
                : 'text-text-secondary border-transparent hover:text-white',
            )}
          >
            <Crosshair className="w-3 h-3" aria-hidden="true" />
            Pick Seat
          </button>
          {selectedSeat && (
            <button
              type="button"
              onClick={() =>
                setInteractionMode((m) =>
                  m === 'spectator_view' ? 'select_seat' : 'spectator_view',
                )
              }
              className={cn(
                'inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-medium cursor-pointer border',
                interactionMode === 'spectator_view'
                  ? 'bg-[#F59E0B]/20 text-[#FDE68A] border-[#F59E0B]/40'
                  : 'text-[#FDE68A] border-[#F59E0B]/30 hover:bg-[#F59E0B]/15',
              )}
            >
              <Eye className="w-3 h-3" aria-hidden="true" />
              {interactionMode === 'spectator_view' ? 'Exit Seat View' : 'View From This Seat'}
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowLayerPanel((v) => !v)}
            className={cn(
              'inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-medium cursor-pointer border',
              showLayerPanel
                ? 'bg-white/15 text-white border-white/30'
                : 'text-text-secondary border-transparent hover:text-white',
            )}
          >
            <Layers className="w-3 h-3" aria-hidden="true" />
            Layers
          </button>
          {crowdOverlayZones.length > 0 && (
            <button
              type="button"
              onClick={() => setShowCrowdOverlay((v) => !v)}
              className={cn(
                'rounded-lg px-2.5 py-1 text-[11px] font-medium cursor-pointer border',
                showCrowdOverlay
                  ? 'bg-[#F97316]/20 text-[#FED7AA] border-[#F97316]/40'
                  : 'text-text-secondary border-transparent hover:text-white',
              )}
            >
              Crowd Flow
            </button>
          )}
          {(fanOverlayFacilities.length > 0 || fanOverlayMeetingPoints.length > 0) && (
            <button
              type="button"
              onClick={() => setShowFanOverlay((v) => !v)}
              className={cn(
                'rounded-lg px-2.5 py-1 text-[11px] font-medium cursor-pointer border',
                showFanOverlay
                  ? 'bg-[#38BDF8]/20 text-[#BAE6FD] border-[#38BDF8]/40'
                  : 'text-text-secondary border-transparent hover:text-white',
              )}
            >
              Fan Pins
            </button>
          )}
          <button
            type="button"
            onClick={handleResetView}
            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] text-text-secondary hover:text-white cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" aria-hidden="true" />
            Reset
          </button>
        </div>
      </div>

      {/* Collapsible Layer Controls */}
      {showLayerPanel && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 rounded-xl border border-white/10 bg-[#0B111E]/85 p-3">
          {LAYER_LABELS.map((item) => (
            <label
              key={item.key}
              className="flex items-center gap-2 text-[11px] text-text-primary cursor-pointer"
            >
              <input
                type="checkbox"
                checked={layers[item.key]}
                onChange={() => toggleLayer(item.key)}
                className="rounded border-white/20"
              />
              <span>{item.label}</span>
            </label>
          ))}
          <div className="col-span-2 sm:col-span-4 flex flex-wrap items-center gap-2 pt-2 border-t border-white/10 text-[11px]">
            <span className="text-text-secondary">LOD:</span>
            {(['auto', 1, 2, 3] as const).map((m) => (
              <button
                key={String(m)}
                type="button"
                onClick={() => setLodMode(m)}
                className={cn(
                  'rounded px-2 py-0.5 cursor-pointer border',
                  lodMode === m
                    ? 'bg-[#38BDF8]/20 text-[#E0F2FE] border-[#38BDF8]/40'
                    : 'border-white/10 text-text-secondary hover:text-white',
                )}
              >
                {m === 'auto' ? 'Auto' : `LOD ${m}`}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 3D WebGL Viewport (with honest non-WebGL / SSR fallback) */}
      {webglReady ? (
        <Suspense
          fallback={
            <div className="h-[560px] w-full rounded-2xl border border-white/10 bg-[#05080F] flex items-center justify-center text-xs text-text-secondary">
              Loading NMS Architectural Digital Twin v3...
            </div>
          }
        >
          <LazyNmsV3Scene
            key={sceneKey}
            activePresetId={activePresetId}
            lightingMode={lightingMode}
            layers={layers}
            lodMode={lodMode}
            interactionMode={interactionMode}
            selectedSeat={selectedSeat}
            hoveredSeat={hoveredSeat}
            spectatorRig={spectatorRig}
            showCrowdOverlay={showCrowdOverlay}
            crowdOverlayZones={crowdOverlayZones}
            intelligenceMarkers={intelligenceMarkers}
            showFanOverlay={showFanOverlay}
            fanOverlayFacilities={fanOverlayFacilities}
            fanOverlayMeetingPoints={fanOverlayMeetingPoints}
            onEffectiveLodChange={setEffectiveLod}
            onSelectSeat={handleSelectSeat}
            onHoverSeat={setHoveredSeat}
            onResetScene={() => setSceneKey((k) => k + 1)}
          />
        </Suspense>
      ) : (
        <div className="h-[300px] w-full rounded-2xl border border-white/10 bg-[#0B111E] p-6 flex flex-col items-center justify-center text-center space-y-2">
          <AlertTriangle className="w-7 h-7 text-[#F59E0B]" aria-hidden="true" />
          <p className="text-sm font-semibold text-white">WebGL Unavailable in This Environment</p>
          <p className="text-xs text-text-secondary max-w-md">
            Interactive 3D rendering requires WebGL. You can still inspect the full v1/v2/v3 measurement manifest and primary-source validation drawer below.
          </p>
        </div>
      )}

      {/* Camera Comparison Presets Bar (All 8 incl. 5 required views) */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {NMS_V3_CAMERA_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => {
                setInteractionMode('explore');
                setActivePresetId(preset.id);
              }}
              className={cn(
                'rounded-full px-3 py-1.5 text-[11px] font-medium transition cursor-pointer border',
                activePresetId === preset.id && interactionMode !== 'spectator_view'
                  ? 'bg-[#38BDF8]/20 text-[#E0F2FE] border-[#38BDF8]/45'
                  : 'bg-white/[0.04] text-text-secondary border-white/10 hover:text-white',
              )}
            >
              {preset.shortLabel}
            </button>
          ))}
        </div>
        <p className="text-[11px] text-text-secondary">
          <strong className="text-text-primary">{activePreset.label}:</strong>{' '}
          {activePreset.description}
        </p>
      </div>

      {/* Selected Seat HUD */}
      {selectedSeat && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#10B981]/35 bg-[#10B981]/10 px-3.5 py-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-2 text-[#D1FAE5]">
            <CheckCircle2 className="w-4 h-4 text-[#10B981]" aria-hidden="true" />
            <span className="font-mono font-semibold">{selectedSeat.seatId}</span>
            <span>
              {selectedSeat.standLabel} • {selectedSeat.tier} • Row {selectedSeat.rowNumber}
            </span>
            <span className="rounded bg-[#F59E0B]/20 px-1.5 py-0.5 text-[10px] font-mono text-[#FDE68A]">
              ESTIMATED_GEOMETRY
            </span>
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setSelectedSeat(null);
              setInteractionMode('select_seat');
            }}
          >
            Clear Seat
          </Button>
        </div>
      )}

      {/* Validation & v1 / v2 / v3 Comparison Drawer */}
      {showValidationDrawer && (
        <div className="rounded-2xl border border-[#38BDF8]/30 bg-[#070B14] p-4 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-headline text-sm font-bold text-white">
                v3 Architectural Validation & v1 / v2 / v3 Comparison Matrix
              </h3>
              <p className="text-[11px] text-text-secondary">
                {NMS_V3_SUMMARY_COUNTS.totalComponents} tracked components •{' '}
                {NMS_V3_SUMMARY_COUNTS.verified} Verified •{' '}
                {NMS_V3_SUMMARY_COUNTS.referenceDerived} Reference-Derived •{' '}
                {NMS_V3_SUMMARY_COUNTS.estimated} Estimated •{' '}
                {NMS_V3_SUMMARY_COUNTS.unavailable} Unavailable
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowValidationDrawer(false)}
              className="text-xs text-text-secondary hover:text-white cursor-pointer"
            >
              Close Matrix
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-[11px] border-collapse">
              <thead>
                <tr className="border-b border-white/10 text-text-secondary">
                  <th className="py-2 pr-3 font-semibold">Component</th>
                  <th className="py-2 pr-3 font-semibold">v1 Legacy</th>
                  <th className="py-2 pr-3 font-semibold">v2 Architectural</th>
                  <th className="py-2 pr-3 font-semibold">v3 Reference-Based</th>
                  <th className="py-2 font-semibold">Confidence</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {NMS_V3_MEASUREMENT_MANIFEST.map((row) => (
                  <tr key={row.id}>
                    <td className="py-2 pr-3 font-medium text-white align-top">{row.component}</td>
                    <td className="py-2 pr-3 text-text-secondary align-top">{row.v1Value}</td>
                    <td className="py-2 pr-3 text-text-secondary align-top">{row.v2Value}</td>
                    <td className="py-2 pr-3 text-[#E0F2FE] align-top">{row.v3Value}</td>
                    <td className="py-2 align-top">
                      <span
                        className={cn(
                          'inline-block rounded-full border px-2 py-0.5 font-mono text-[10px] whitespace-nowrap',
                          CONFIDENCE_STYLE[row.confidence],
                        )}
                      >
                        {row.confidence}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Primary Sources */}
          <div className="space-y-2">
            <h4 className="font-headline text-xs font-semibold text-white">
              Primary Architectural & Engineering Sources ({NMS_V3_PRIMARY_SOURCES.length})
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {NMS_V3_PRIMARY_SOURCES.map((src) => (
                <a
                  key={src.id}
                  href={src.url}
                  target="_blank"
                  rel="noreferrer"
                  className="rounded-xl border border-white/10 bg-white/[0.03] hover:bg-white/[0.06] p-2.5 text-[11px] transition flex items-start justify-between gap-2"
                >
                  <div>
                    <div className="font-semibold text-white">{src.publisher}</div>
                    <div className="text-text-secondary">{src.title}</div>
                  </div>
                  <ExternalLink className="w-3.5 h-3.5 text-[#38BDF8] shrink-0 mt-0.5" aria-hidden="true" />
                </a>
              ))}
            </div>
          </div>

          {/* Explicitly Unavailable Data */}
          <div className="rounded-xl border border-[#F43F5E]/25 bg-[#F43F5E]/8 p-3 text-[11px] text-[#FECDD3] space-y-1">
            <div className="font-semibold">Explicitly Unavailable / Non-Fabricated Data</div>
            <ul className="list-disc list-inside space-y-0.5">
              {NMS_V3_UNAVAILABLE_DATA.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </SurfaceCard>
  );
}

export const NmsV3DigitalTwinViewer = memo(NmsV3DigitalTwinViewerComponent);
export default NmsV3DigitalTwinViewer;
