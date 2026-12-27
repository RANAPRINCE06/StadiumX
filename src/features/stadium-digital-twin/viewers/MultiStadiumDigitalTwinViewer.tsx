import { lazy, memo, Suspense, useCallback, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  CheckCircle2,
  Crosshair,
  Eye,
  GitCompare,
  Moon,
  RotateCcw,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import type { IndiaStadiumRegistryEntry } from '../registry/stadiumRegistryTypes';
import { PRIORITY_VENUE_SPECS } from '../stadiums/priorityVenues';
import { buildSeatCatalogForStadium, type SharedSeatRecord } from '../seating/sharedSeatEngine';
import { computeViewFromSeatRig } from '../seat-view/viewFromSeatEngine';
import { buildCameraPresetsForStadium } from '../camera/stadiumCameraPresets';
import { Button, StatusBadge, SurfaceCard } from '@/shared/components/ui';
import { cn } from '@/shared/lib/utils';

const LazyPriorityVenueScene = lazy(() => import('../stadiums/PriorityVenueScene'));
const LazyNmsV3Viewer = lazy(
  () => import('@/features/nms-architect-twin-v3/components/NmsV3DigitalTwinViewer'),
);
const LazyNmsV2Viewer = lazy(
  () => import('@/features/nms-architect-twin/components/NmsArchitectTwinViewer'),
);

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

export interface MultiStadiumDigitalTwinViewerProps {
  stadium: IndiaStadiumRegistryEntry;
  onBackToExplorer?: () => void;
}

/**
 * Unified Multi-Stadium 3D Digital Twin Viewer.
 * - Delegates `NMS-AHM` directly to untouched existing NMS v3 / v2 viewers.
 * - Renders Eden Gardens, Wankhede, M. Chinnaswamy & HPCA Dharamshala via
 *   stadium-specific architecture, Shared Seat Selection, View From Seat,
 *   and 2-Seat Side-by-Side Comparison.
 */
function MultiStadiumDigitalTwinViewerComponent({
  stadium,
  onBackToExplorer,
}: MultiStadiumDigitalTwinViewerProps) {
  const [nmsVersion, setNmsVersion] = useState<'v3' | 'v2'>('v3');

  if (stadium.modelPrioritySlug === 'nms-ahm') {
    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {onBackToExplorer && (
            <Button
              variant="secondary"
              size="sm"
              onClick={onBackToExplorer}
              leftIcon={<ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />}
            >
              Back to India Stadium Explorer
            </Button>
          )}
          <div className="flex items-center gap-2">
            <Button
              variant={nmsVersion === 'v3' ? 'primary' : 'secondary'}
              size="sm"
              onClick={() => setNmsVersion('v3')}
            >
              NMS v3 Reference-Based
            </Button>
            <Button
              variant={nmsVersion === 'v2' ? 'primary' : 'secondary'}
              size="sm"
              onClick={() => setNmsVersion('v2')}
            >
              NMS v2 (47,904 Chairs)
            </Button>
          </div>
        </div>
        <Suspense
          fallback={
            <div className="h-[520px] rounded-2xl border border-white/10 bg-[#05080F] flex items-center justify-center text-xs text-text-secondary">
              Loading Narendra Modi Stadium ({nmsVersion})...
            </div>
          }
        >
          {nmsVersion === 'v3' ? (
            <LazyNmsV3Viewer onSwitchToV2={() => setNmsVersion('v2')} />
          ) : (
            <LazyNmsV2Viewer onClose={onBackToExplorer} />
          )}
        </Suspense>
      </div>
    );
  }

  const spec = stadium.modelPrioritySlug
    ? PRIORITY_VENUE_SPECS[stadium.modelPrioritySlug]
    : null;

  if (!spec) {
    return (
      <SurfaceCard tone="elevated" padding="md" className="space-y-3">
        <div className="flex items-center gap-2 text-[#F59E0B]">
          <AlertTriangle className="w-5 h-5" aria-hidden="true" />
          <h3 className="font-headline text-base font-bold text-white">
            3D Digital Twin Not Yet Reconstructed
          </h3>
        </div>
        <p className="text-xs text-text-secondary">
          <strong>{stadium.officialName}</strong> is currently classified as{' '}
          <span className="font-mono">{stadium.modelStatus}</span>. StadiumX never
          substitutes generic clones for venues awaiting dedicated architectural
          reconstruction.
        </p>
        {onBackToExplorer && (
          <Button variant="secondary" size="sm" onClick={onBackToExplorer}>
            Back to Explorer
          </Button>
        )}
      </SurfaceCard>
    );
  }

  return <PriorityVenueInteractiveShell spec={spec} onBackToExplorer={onBackToExplorer} />;
}

function PriorityVenueInteractiveShell({
  spec,
  onBackToExplorer,
}: {
  spec: NonNullable<(typeof PRIORITY_VENUE_SPECS)[keyof typeof PRIORITY_VENUE_SPECS]>;
  onBackToExplorer?: () => void;
}) {
  const seatCatalog = useMemo(() => buildSeatCatalogForStadium(spec), [spec]);
  const presets = useMemo(() => buildCameraPresetsForStadium(spec), [spec]);
  const webglReady = useMemo(() => isWebGlSupported(), []);

  const [activePresetId, setActivePresetId] = useState(presets[0].id);
  const [lightingMode, setLightingMode] = useState<'daylight' | 'night'>('daylight');
  const [pickingEnabled, setPickingEnabled] = useState(false);
  const [compareMode, setCompareMode] = useState(false);
  const [selectedSeatA, setSelectedSeatA] = useState<SharedSeatRecord | null>(null);
  const [selectedSeatB, setSelectedSeatB] = useState<SharedSeatRecord | null>(null);
  const [activeSeatSlot, setActiveSeatSlot] = useState<'A' | 'B'>('A');
  const [inSeatView, setInSeatView] = useState(false);
  const [sceneKey, setSceneKey] = useState(0);

  const activePreset = presets.find((p) => p.id === activePresetId) ?? presets[0];

  const rigA = useMemo(
    () => (selectedSeatA ? computeViewFromSeatRig(spec, selectedSeatA) : null),
    [spec, selectedSeatA],
  );
  const rigB = useMemo(
    () => (selectedSeatB ? computeViewFromSeatRig(spec, selectedSeatB) : null),
    [spec, selectedSeatB],
  );
  const activeRig = activeSeatSlot === 'B' && rigB ? rigB : rigA;

  const handleSelectSeat = useCallback(
    (seat: SharedSeatRecord) => {
      if (compareMode && selectedSeatA && activeSeatSlot === 'B') {
        setSelectedSeatB(seat);
      } else {
        setSelectedSeatA(seat);
        if (compareMode) setActiveSeatSlot('B');
      }
    },
    [activeSeatSlot, compareMode, selectedSeatA],
  );

  return (
    <SurfaceCard tone="elevated" padding="md" className="border-[#10B981]/30 space-y-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            {onBackToExplorer && (
              <Button
                variant="secondary"
                size="sm"
                onClick={onBackToExplorer}
                leftIcon={<ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />}
              >
                Explorer
              </Button>
            )}
            <StatusBadge tone="success" icon={<ShieldCheck className="w-3 h-3" aria-hidden="true" />}>
              3D_READY — REFERENCE RECONSTRUCTION
            </StatusBadge>
            <StatusBadge tone="warning">ESTIMATED_GEOMETRY • NON-BOOKABLE</StatusBadge>
          </div>
          <h2 className="font-headline text-lg font-bold text-white">
            {spec.name} ({spec.code}) — {spec.city}, {spec.stateOrUT}
          </h2>
          <p className="text-xs text-text-secondary">
            {seatCatalog.length.toLocaleString('en-US')} selectable procedural seats across{' '}
            {spec.stands.length} venue-specific stands • Roof: {spec.roofStyle.replace('_', ' ')} •
            Lighting: {spec.floodlightTowerCount} masts ({spec.floodlightStyle.replace('_', ' ')})
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setLightingMode('daylight')}
            className={cn(
              'inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] border cursor-pointer',
              lightingMode === 'daylight'
                ? 'bg-[#38BDF8]/20 text-[#E0F2FE] border-[#38BDF8]/40'
                : 'border-white/10 text-text-secondary',
            )}
          >
            <Sun className="w-3 h-3" aria-hidden="true" />
            Daylight
          </button>
          <button
            type="button"
            onClick={() => setLightingMode('night')}
            className={cn(
              'inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] border cursor-pointer',
              lightingMode === 'night'
                ? 'bg-[#38BDF8]/20 text-[#E0F2FE] border-[#38BDF8]/40'
                : 'border-white/10 text-text-secondary',
            )}
          >
            <Moon className="w-3 h-3" aria-hidden="true" />
            Night Floodlights
          </button>
        </div>
      </div>

      {/* Seat Selection & View From Seat Toolbar */}
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-white/10 bg-[#0B111E]/75 px-3 py-2 text-[11px]">
        <button
          type="button"
          onClick={() => {
            setInSeatView(false);
            setPickingEnabled((p) => !p);
          }}
          className={cn(
            'inline-flex items-center gap-1 rounded-lg px-2.5 py-1 border cursor-pointer font-medium',
            pickingEnabled
              ? 'bg-[#10B981]/20 text-[#A7F3D0] border-[#10B981]/40'
              : 'border-white/10 text-text-secondary hover:text-white',
          )}
        >
          <Crosshair className="w-3 h-3" aria-hidden="true" />
          {pickingEnabled ? 'Seat Picking ON' : 'Select Seat'}
        </button>

        <button
          type="button"
          onClick={() => {
            setCompareMode((c) => !c);
            setPickingEnabled(true);
          }}
          className={cn(
            'inline-flex items-center gap-1 rounded-lg px-2.5 py-1 border cursor-pointer font-medium',
            compareMode
              ? 'bg-[#F59E0B]/20 text-[#FDE68A] border-[#F59E0B]/40'
              : 'border-white/10 text-text-secondary hover:text-white',
          )}
        >
          <GitCompare className="w-3 h-3" aria-hidden="true" />
          Compare 2 Seats
        </button>

        {selectedSeatA && (
          <button
            type="button"
            onClick={() => {
              setActiveSeatSlot('A');
              setInSeatView((v) => (activeSeatSlot === 'A' ? !v : true));
            }}
            className={cn(
              'inline-flex items-center gap-1 rounded-lg px-2.5 py-1 border cursor-pointer font-medium',
              inSeatView && activeSeatSlot === 'A'
                ? 'bg-[#38BDF8]/25 text-white border-[#38BDF8]/50'
                : 'border-[#38BDF8]/35 text-[#BAE6FD]',
            )}
          >
            <Eye className="w-3 h-3" aria-hidden="true" />
            {inSeatView && activeSeatSlot === 'A' ? 'Exit Seat A View' : 'View From Seat A'}
          </button>
        )}

        {selectedSeatB && (
          <button
            type="button"
            onClick={() => {
              setActiveSeatSlot('B');
              setInSeatView((v) => (activeSeatSlot === 'B' ? !v : true));
            }}
            className={cn(
              'inline-flex items-center gap-1 rounded-lg px-2.5 py-1 border cursor-pointer font-medium',
              inSeatView && activeSeatSlot === 'B'
                ? 'bg-[#F59E0B]/25 text-white border-[#F59E0B]/50'
                : 'border-[#F59E0B]/35 text-[#FDE68A]',
            )}
          >
            <Eye className="w-3 h-3" aria-hidden="true" />
            {inSeatView && activeSeatSlot === 'B' ? 'Exit Seat B View' : 'View From Seat B'}
          </button>
        )}

          <button
          type="button"
          onClick={() => {
            setInSeatView(false);
            setActivePresetId(presets[0].id);
          }}
          className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-text-secondary hover:text-white cursor-pointer"
        >
          <RotateCcw className="w-3 h-3" aria-hidden="true" />
          Return to Full Stadium View
        </button>
      </div>

      {/* Stand / Block Quick Selector */}
      <div className="flex flex-wrap items-center gap-1.5 text-[11px]" aria-label="Stand selector">
        <span className="text-text-secondary mr-1 font-medium">Stands:</span>
        {spec.stands.map((stand) => {
          const isActive =
            selectedSeatA?.standId === stand.id ||
            (compareMode && selectedSeatB?.standId === stand.id);
          return (
            <button
              key={stand.id}
              type="button"
              onClick={() => {
                const standSeats = seatCatalog.filter((s) => s.standId === stand.id);
                const midSeat = standSeats[Math.floor(standSeats.length / 2)];
                if (midSeat) {
                  setPickingEnabled(true);
                  handleSelectSeat(midSeat);
                  setInSeatView(false);
                }
              }}
              className={cn(
                'rounded-full px-2.5 py-1 border cursor-pointer transition',
                isActive
                  ? 'bg-[#38BDF8]/20 text-[#E0F2FE] border-[#38BDF8]/50'
                  : 'bg-white/[0.03] border-white/10 text-text-secondary hover:text-white hover:bg-white/[0.08]',
              )}
            >
              {stand.shortLabel}
            </button>
          );
        })}
      </div>

      {/* 3D Viewport */}
      {webglReady ? (
        <Suspense
          fallback={
            <div className="h-[70vh] min-h-[540px] w-full rounded-2xl border border-white/10 bg-[#05080F] flex items-center justify-center text-xs text-text-secondary">
              Loading {spec.name} 3D Digital Twin...
            </div>
          }
        >
          <LazyPriorityVenueScene
            key={sceneKey}
            spec={spec}
            seatCatalog={seatCatalog}
            activePreset={activePreset}
            lightingMode={lightingMode}
            pickingEnabled={pickingEnabled}
            selectedSeatA={selectedSeatA}
            selectedSeatB={selectedSeatB}
            spectatorRig={activeRig}
            inSeatView={inSeatView}
            onSelectSeat={handleSelectSeat}
            onResetScene={() => setSceneKey((k) => k + 1)}
          />
        </Suspense>
      ) : (
        <div className="h-[260px] w-full rounded-2xl border border-white/10 bg-[#0B111E] p-6 flex flex-col items-center justify-center text-center space-y-2">
          <AlertTriangle className="w-6 h-6 text-[#F59E0B]" aria-hidden="true" />
          <p className="text-sm font-semibold text-white">WebGL Unavailable</p>
          <p className="text-xs text-text-secondary max-w-md">
            Interactive 3D rendering requires WebGL. You can still inspect stand specs, provenance, and seat catalog counts below.
          </p>
        </div>
      )}

      {/* Camera Presets */}
      <div className="flex flex-wrap items-center gap-1.5">
        <Camera className="w-3.5 h-3.5 text-text-secondary mr-1" aria-hidden="true" />
        {presets.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => {
              setInSeatView(false);
              setActivePresetId(p.id);
            }}
            className={cn(
              'rounded-full px-3 py-1 text-[11px] font-medium border cursor-pointer',
              activePresetId === p.id && !inSeatView
                ? 'bg-[#10B981]/20 text-[#A7F3D0] border-[#10B981]/40'
                : 'border-white/10 text-text-secondary hover:text-white',
            )}
          >
            {p.label}
          </button>
        ))}
      </div>

      {/* Seat Info / Side-by-Side Comparison Panel */}
      {(selectedSeatA || selectedSeatB) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {selectedSeatA && rigA && (
            <div className="rounded-xl border border-[#38BDF8]/35 bg-[#38BDF8]/8 p-3 text-[11px] space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono font-bold text-[#BAE6FD]">SEAT A • {selectedSeatA.seatId}</span>
                <span className="text-[10px] font-mono text-[#FDE68A]">NON-BOOKABLE</span>
              </div>
              <div className="text-white">{selectedSeatA.standName} • Tier {selectedSeatA.tier}</div>
              <div className="text-text-secondary">
                Distance: <strong className="text-white">{rigA.sightline.distanceToPitchMeters} m</strong> • Angle:{' '}
                <strong className="text-white">{rigA.sightline.elevationAngleDeg}°</strong> • Roof:{' '}
                <strong className="text-white">{rigA.sightline.roofCoverageStatus}</strong>
              </div>
              <div className="text-text-secondary">{rigA.sightline.obstructionSummary}</div>
            </div>
          )}
          {selectedSeatB && rigB && (
            <div className="rounded-xl border border-[#F59E0B]/35 bg-[#F59E0B]/8 p-3 text-[11px] space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono font-bold text-[#FDE68A]">SEAT B • {selectedSeatB.seatId}</span>
                <span className="text-[10px] font-mono text-[#FDE68A]">NON-BOOKABLE</span>
              </div>
              <div className="text-white">{selectedSeatB.standName} • Tier {selectedSeatB.tier}</div>
              <div className="text-text-secondary">
                Distance: <strong className="text-white">{rigB.sightline.distanceToPitchMeters} m</strong> • Angle:{' '}
                <strong className="text-white">{rigB.sightline.elevationAngleDeg}°</strong> • Roof:{' '}
                <strong className="text-white">{rigB.sightline.roofCoverageStatus}</strong>
              </div>
              <div className="text-text-secondary">{rigB.sightline.obstructionSummary}</div>
            </div>
          )}
        </div>
      )}

      {/* Provenance Summary */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[11px]">
        <div className="rounded-xl border border-[#10B981]/25 bg-[#10B981]/8 p-3 space-y-1">
          <div className="font-semibold text-[#A7F3D0] flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
            Verified Public Facts
          </div>
          <ul className="list-disc list-inside text-text-secondary space-y-0.5">
            {spec.verifiedFacts.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
        </div>
        <div className="rounded-xl border border-[#F59E0B]/25 bg-[#F59E0B]/8 p-3 space-y-1">
          <div className="font-semibold text-[#FDE68A]">Estimated Assumptions & Unavailable Data</div>
          <ul className="list-disc list-inside text-text-secondary space-y-0.5">
            {spec.estimatedAssumptions.map((f) => (
              <li key={f}>{f}</li>
            ))}
            {spec.unavailableData.map((f) => (
              <li key={f} className="text-[#FECDD3]">{f}</li>
            ))}
          </ul>
        </div>
      </div>
    </SurfaceCard>
  );
}

export const MultiStadiumDigitalTwinViewer = memo(MultiStadiumDigitalTwinViewerComponent);
export default MultiStadiumDigitalTwinViewer;
