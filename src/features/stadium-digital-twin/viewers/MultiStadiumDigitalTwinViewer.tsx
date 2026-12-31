import { lazy, memo, Suspense, useCallback, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  CheckCircle2,
  Crosshair,
  Eye,
  GitCompare,
  Info,
  Layers,
  Maximize2,
  Minimize2,
  Moon,
  Play,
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
 * Full-bleed cinematic 3D Stadium Viewer.
 * - Delegates `NMS-AHM` directly to untouched existing NMS v3 / v2 viewers.
 * - Wraps Eden Gardens, Wankhede, M. Chinnaswamy & HPCA Dharamshala in a
 *   translucent floating glass HUD over an `82vh` live 3D scene with cinematic
 *   intro fly-in, Skip Intro, Day/Night, Fullscreen, Stands/Cameras popovers,
 *   Individual Seat Selection, View From Seat, and 2-Seat Comparison.
 */
function MultiStadiumDigitalTwinViewerComponent({
  stadium,
  onBackToExplorer,
}: MultiStadiumDigitalTwinViewerProps) {
  const [nmsVersion, setNmsVersion] = useState<'v3' | 'v2'>('v3');

  if (stadium.modelPrioritySlug === 'nms-ahm') {
    return (
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#070B14]/85 px-3 py-2 backdrop-blur-md">
          {onBackToExplorer ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={onBackToExplorer}
              leftIcon={<ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />}
            >
              Back to Explorer
            </Button>
          ) : (
            <span className="text-[11px] font-mono text-[#BAE6FD]">
              NMS-AHM • Preserved Existing Models
            </span>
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
            <div className="h-[72vh] min-h-[560px] rounded-2xl border border-white/10 bg-[#05080F] flex items-center justify-center text-xs text-text-secondary">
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
          <span className="font-mono">{stadium.modelStatus}</span>. StadiumX never substitutes generic clones for venues awaiting dedicated architectural reconstruction.
        </p>
        {onBackToExplorer && (
          <Button variant="secondary" size="sm" onClick={onBackToExplorer}>
            Back to Explorer
          </Button>
        )}
      </SurfaceCard>
    );
  }

  return (
    <CinematicPriorityVenueShell
      key={stadium.id}
      stadium={stadium}
      spec={spec}
      onBackToExplorer={onBackToExplorer}
    />
  );
}

function CinematicPriorityVenueShell({
  stadium,
  spec,
  onBackToExplorer,
}: {
  stadium: IndiaStadiumRegistryEntry;
  spec: NonNullable<(typeof PRIORITY_VENUE_SPECS)[keyof typeof PRIORITY_VENUE_SPECS]>;
  onBackToExplorer?: () => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const seatCatalog = useMemo(() => buildSeatCatalogForStadium(spec), [spec]);
  const presets = useMemo(() => buildCameraPresetsForStadium(spec), [spec]);
  const webglReady = useMemo(() => isWebGlSupported(), []);

  const [activePresetId, setActivePresetId] = useState(presets[0].id);
  const [lightingMode, setLightingMode] = useState<'daylight' | 'night'>('daylight');
  const [pickingEnabled, setPickingEnabled] = useState(true);
  const [compareMode, setCompareMode] = useState(false);
  const [selectedSeatA, setSelectedSeatA] = useState<SharedSeatRecord | null>(null);
  const [selectedSeatB, setSelectedSeatB] = useState<SharedSeatRecord | null>(null);
  const [activeSeatSlot, setActiveSeatSlot] = useState<'A' | 'B'>('A');
  const [inSeatView, setInSeatView] = useState(false);
  const [introActive, setIntroActive] = useState(true);
  const [openMenu, setOpenMenu] = useState<'none' | 'stands' | 'cameras' | 'info'>('none');
  const [isFullscreen, setIsFullscreen] = useState(false);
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

  const handleToggleFullscreen = useCallback(async () => {
    const el = containerRef.current;
    if (!el || typeof document === 'undefined') return;
    try {
      if (!document.fullscreenElement) {
        await el.requestFullscreen();
        setIsFullscreen(true);
      } else {
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch {
      // Fullscreen unavailable in restricted environments
    }
  }, []);

  return (
    <div
      ref={containerRef}
      className="relative w-full min-h-[82vh] rounded-3xl overflow-hidden border border-white/[0.10] bg-[#04070D] shadow-2xl"
    >
      {/* Dominant Full-Bleed 3D Stage */}
      {webglReady ? (
        <Suspense
          fallback={
            <div className="h-[82vh] min-h-[640px] w-full bg-[#04070D] flex items-center justify-center text-xs text-text-secondary">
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
            introActive={introActive}
            onIntroFinished={() => setIntroActive(false)}
            onUserInteract={() => setIntroActive(false)}
            onSelectSeat={handleSelectSeat}
            onResetScene={() => setSceneKey((k) => k + 1)}
          />
        </Suspense>
      ) : (
        <div className="h-[540px] w-full bg-[#070B14] p-6 flex flex-col items-center justify-center text-center space-y-2">
          <AlertTriangle className="w-7 h-7 text-[#F59E0B]" aria-hidden="true" />
          <p className="text-sm font-semibold text-white">WebGL Unavailable</p>
          <p className="text-xs text-text-secondary max-w-md">
            Interactive 3D rendering requires WebGL. You can still inspect stand specs, provenance, and seat catalog metadata using the Info panel.
          </p>
          <div className="pt-2 text-xs text-[#FDE68A] font-mono">
            {spec.name} ({spec.code}) • ESTIMATED_GEOMETRY • NON-BOOKABLE
          </div>
          <div className="flex flex-wrap justify-center gap-2 pt-1 text-[11px] text-text-secondary">
            <span>Stands: {spec.stands.map((s) => s.shortLabel).join(', ')}</span>
            <span>• Compare 2 Seats</span>
            <span>• Return to Full Stadium View</span>
          </div>
        </div>
      )}

      {/* Subtle Cinematic Vignette framing (non-blocking) */}
      <div
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/55 via-transparent to-black/65"
        aria-hidden="true"
      />

      {/* Floating Top Translucent Info Bar */}
      <div className="absolute top-3 left-3 right-3 z-20 flex flex-wrap items-start justify-between gap-2 pointer-events-none">
        <div className="pointer-events-auto flex items-center gap-3 rounded-2xl border border-white/15 bg-black/50 px-3.5 py-2 backdrop-blur-md">
          {onBackToExplorer && (
            <button
              type="button"
              onClick={onBackToExplorer}
              aria-label="Back to Explorer"
              className="rounded-lg p-1.5 text-white/80 hover:text-white hover:bg-white/10 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
          <div>
            <div className="flex flex-wrap items-center gap-1.5">
              <h2 className="font-headline text-sm font-bold text-white tracking-wide leading-none">
                {spec.name}
              </h2>
              <span className="rounded-full bg-[#10B981]/20 border border-[#10B981]/40 px-2 py-0.5 font-mono text-[9px] text-[#A7F3D0]">
                3D_READY — REFERENCE RECONSTRUCTION
              </span>
            </div>
            <div className="text-[11px] text-white/70 mt-0.5 flex flex-wrap items-center gap-1.5">
              <span>{spec.city}, {spec.stateOrUT}</span>
              <span>•</span>
              <span className="font-mono">
                {stadium.capacity.value ? stadium.capacity.value.toLocaleString('en-US') : 'N/A'} ({stadium.capacity.confidence})
              </span>
              <span>•</span>
              <span className="font-mono text-[#FDE68A]">ESTIMATED_GEOMETRY • NON-BOOKABLE</span>
            </div>
          </div>
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5 rounded-2xl border border-white/15 bg-black/50 p-1.5 backdrop-blur-md">
          <button
            type="button"
            onClick={() => setLightingMode((m) => (m === 'daylight' ? 'night' : 'daylight'))}
            className="inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-medium text-white hover:bg-white/10 cursor-pointer"
          >
            {lightingMode === 'daylight' ? (
              <>
                <Moon className="w-3.5 h-3.5 text-[#BAE6FD]" aria-hidden="true" />
                Night
              </>
            ) : (
              <>
                <Sun className="w-3.5 h-3.5 text-[#FDE68A]" aria-hidden="true" />
                Day
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() => setOpenMenu((m) => (m === 'info' ? 'none' : 'info'))}
            className={cn(
              'rounded-xl p-1.5 text-white/80 hover:text-white hover:bg-white/10 cursor-pointer',
              openMenu === 'info' && 'bg-white/15 text-white',
            )}
            aria-label="Provenance and venue info"
          >
            <Info className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => void handleToggleFullscreen()}
            className="rounded-xl p-1.5 text-white/80 hover:text-white hover:bg-white/10 cursor-pointer"
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
          >
            {isFullscreen ? (
              <Minimize2 className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Maximize2 className="w-4 h-4" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Cinematic Opening Intro Typography + Skip Intro Pill */}
      {introActive && webglReady && (
        <div className="pointer-events-none absolute inset-x-0 bottom-24 z-20 flex flex-col items-center text-center px-4">
          <p className="font-mono text-[10px] tracking-[0.28em] uppercase text-[#FDE68A]">
            {spec.code} • {spec.city}, {spec.stateOrUT}
          </p>
          <h3 className="font-headline text-3xl sm:text-4xl font-bold text-white tracking-tight drop-shadow-lg mt-1">
            {spec.name}
          </h3>
          <button
            type="button"
            onClick={() => setIntroActive(false)}
            className="pointer-events-auto mt-3 inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-black/55 px-4 py-1.5 text-xs font-medium text-white backdrop-blur-md hover:bg-white/15 cursor-pointer"
          >
            <Play className="w-3 h-3" aria-hidden="true" />
            Skip Intro / Explore Stadium
          </button>
        </div>
      )}

      {/* Subtle Floating Info / Provenance Drawer */}
      {openMenu === 'info' && (
        <div className="absolute top-20 right-3 z-30 w-80 max-h-[60vh] overflow-y-auto rounded-2xl border border-white/15 bg-black/75 p-4 backdrop-blur-xl text-[11px] space-y-3">
          <div className="flex items-center justify-between">
            <span className="font-headline font-semibold text-white">Venue Provenance</span>
            <button
              type="button"
              onClick={() => setOpenMenu('none')}
              className="text-white/60 hover:text-white cursor-pointer"
            >
              Close
            </button>
          </div>
          <StatusBadge tone="warning">ESTIMATED_GEOMETRY • NON-BOOKABLE</StatusBadge>
          <div className="space-y-1">
            <div className="text-[#A7F3D0] font-semibold flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
              Verified Facts
            </div>
            <ul className="list-disc list-inside text-white/75 space-y-0.5">
              {spec.verifiedFacts.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
          </div>
          <div className="space-y-1">
            <div className="text-[#FDE68A] font-semibold">Estimated / Unavailable</div>
            <ul className="list-disc list-inside text-white/65 space-y-0.5">
              {spec.estimatedAssumptions.map((f) => (
                <li key={f}>{f}</li>
              ))}
              {spec.unavailableData.map((f) => (
                <li key={f} className="text-[#FECDD3]">{f}</li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* Responsive Seat Details: Bottom Sheet on mobile / Right Drawer on desktop */}
      {(selectedSeatA || selectedSeatB) && (
        <div className="absolute inset-x-3 bottom-16 sm:inset-x-auto sm:top-20 sm:bottom-auto sm:right-3 z-20 flex flex-col gap-2 sm:w-[300px]">
          {selectedSeatA && rigA && (
            <div className="sx-sheet-up rounded-2xl border border-[#10B981]/35 bg-[#101622]/95 backdrop-blur-xl p-3.5 text-xs space-y-2 shadow-2xl">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono font-semibold text-[#F8FAFC] tabular-nums">
                  Seat A · {selectedSeatA.seatId}
                </span>
                <span className="rounded-full border border-[#F59E0B]/35 bg-[#F59E0B]/15 px-2 py-0.5 text-[9px] font-semibold text-[#FCD34D]">
                  ESTIMATED — NON-BOOKABLE
                </span>
              </div>
              <div className="text-[#CBD5E1]">
                {selectedSeatA.standName} · Tier {selectedSeatA.tier} · Row {selectedSeatA.rowNumber}
              </div>
              <div className="text-[#94A3B8] tabular-nums font-mono text-[11px]">
                {rigA.sightline.distanceToPitchMeters}m · {rigA.sightline.elevationAngleDeg}° · {rigA.sightline.roofCoverageStatus}
              </div>
              <p className="text-[10px] text-[#FCD34D]">
                Estimated — NOT official bookable inventory
              </p>
              <div className="flex items-center gap-1.5 pt-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setActiveSeatSlot('A');
                    setInSeatView(true);
                    setIntroActive(false);
                  }}
                  className="rounded-full bg-[#10B981] px-3 py-1 text-[11px] font-semibold text-[#04130D] hover:bg-[#34D399] active:scale-[0.97] transition-all cursor-pointer"
                >
                  View From Seat A
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedSeatA(null);
                    setInSeatView(false);
                  }}
                  className="rounded-full border border-white/[0.12] px-3 py-1 text-[11px] text-[#94A3B8] hover:text-[#F8FAFC] transition-colors cursor-pointer"
                >
                  Clear
                </button>
              </div>
            </div>
          )}
          {selectedSeatB && rigB && (
            <div className="sx-sheet-up rounded-2xl border border-[#F59E0B]/35 bg-[#101622]/95 backdrop-blur-xl p-3.5 text-xs space-y-2 shadow-2xl">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono font-semibold text-[#F8FAFC] tabular-nums">
                  Seat B · {selectedSeatB.seatId}
                </span>
                <span className="rounded-full border border-[#F59E0B]/35 bg-[#F59E0B]/15 px-2 py-0.5 text-[9px] font-semibold text-[#FCD34D]">
                  ESTIMATED — NON-BOOKABLE
                </span>
              </div>
              <div className="text-[#CBD5E1]">
                {selectedSeatB.standName} · Tier {selectedSeatB.tier} · Row {selectedSeatB.rowNumber}
              </div>
              <div className="text-[#94A3B8] tabular-nums font-mono text-[11px]">
                {rigB.sightline.distanceToPitchMeters}m · {rigB.sightline.elevationAngleDeg}° · {rigB.sightline.roofCoverageStatus}
              </div>
              <div className="flex items-center gap-1.5 pt-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setActiveSeatSlot('B');
                    setInSeatView(true);
                    setIntroActive(false);
                  }}
                  className="rounded-full bg-[#F59E0B] px-3 py-1 text-[11px] font-semibold text-[#06080D] hover:bg-[#D97706] active:scale-[0.97] transition-all cursor-pointer"
                >
                  View From Seat B
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedSeatB(null);
                    if (activeSeatSlot === 'B') {
                      setInSeatView(false);
                      setActiveSeatSlot('A');
                    }
                  }}
                  className="rounded-full border border-white/[0.12] px-3 py-1 text-[11px] text-[#94A3B8] hover:text-[#F8FAFC] transition-colors cursor-pointer"
                >
                  Clear
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Stands / Cameras Popovers above Bottom Dock */}
      {openMenu === 'stands' && (
        <div className="absolute bottom-16 left-1/2 -translate-x-1/2 z-30 flex flex-wrap items-center justify-center gap-1.5 max-w-[92%] rounded-2xl border border-white/15 bg-black/80 px-3 py-2 backdrop-blur-xl text-[11px]">
          <span className="text-white/60 mr-1">Stands:</span>
          {spec.stands.map((stand) => (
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
                  setIntroActive(false);
                }
                setOpenMenu('none');
              }}
              className="rounded-full border border-white/15 bg-white/5 px-2.5 py-1 text-white hover:bg-white/15 cursor-pointer"
            >
              {stand.shortLabel}
            </button>
          ))}
        </div>
      )}

      {openMenu === 'cameras' && (
        <div className="absolute bottom-16 left-1/2 -translate-x-1/2 z-30 flex flex-wrap items-center justify-center gap-1.5 max-w-[92%] rounded-2xl border border-white/15 bg-black/80 px-3 py-2 backdrop-blur-xl text-[11px]">
          {presets.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                setIntroActive(false);
                setInSeatView(false);
                setActivePresetId(p.id);
                setOpenMenu('none');
              }}
              className={cn(
                'rounded-full border px-3 py-1 cursor-pointer transition',
                activePresetId === p.id && !inSeatView
                  ? 'border-[#10B981]/60 bg-[#10B981]/25 text-[#A7F3D0]'
                  : 'border-white/15 bg-white/5 text-white hover:bg-white/15',
              )}
            >
              {p.label}
            </button>
          ))}
        </div>
      )}

      {/* Animated Broadcast Bottom Action Dock */}
      <div className="sx-reveal absolute bottom-3 left-1/2 -translate-x-1/2 z-20 flex flex-wrap items-center justify-center gap-1 max-w-[95%] rounded-full border border-white/[0.12] bg-[#101622]/92 backdrop-blur-xl px-2 py-1.5 text-xs shadow-2xl">
        <button
          type="button"
          onClick={() => {
            setInSeatView(false);
            setPickingEnabled(false);
            setIntroActive(false);
          }}
          className={cn(
            'rounded-full px-3 py-1 font-medium cursor-pointer transition-all duration-200 active:scale-[0.96]',
            !pickingEnabled && !inSeatView
              ? 'bg-[#10B981] text-[#04130D] font-semibold shadow-[0_4px_14px_-4px_rgba(16,185,129,0.65)]'
              : 'text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/[0.06]',
          )}
        >
          Explore
        </button>

        <button
          type="button"
          onClick={() => {
            setInSeatView(false);
            setIntroActive(false);
            setPickingEnabled((p) => !p);
          }}
          className={cn(
            'inline-flex items-center gap-1 rounded-full px-3 py-1 font-medium cursor-pointer transition-all duration-200 active:scale-[0.96]',
            pickingEnabled
              ? 'bg-[#10B981]/25 text-[#6EE7B7] border border-[#10B981]/40'
              : 'text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/[0.06]',
          )}
        >
          <Crosshair className="w-3 h-3" aria-hidden="true" />
          Select Seat
        </button>

        <button
          type="button"
          onClick={() => {
            setCompareMode((c) => !c);
            setPickingEnabled(true);
            setIntroActive(false);
          }}
          className={cn(
            'inline-flex items-center gap-1 rounded-full px-3 py-1 font-medium cursor-pointer transition-all duration-200 active:scale-[0.96]',
            compareMode
              ? 'bg-[#F59E0B]/25 text-[#FCD34D] border border-[#F59E0B]/40'
              : 'text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/[0.06]',
          )}
        >
          <GitCompare className="w-3 h-3" aria-hidden="true" />
          Compare 2 Seats
        </button>

        {selectedSeatA && (
          <button
            type="button"
            onClick={() => {
              setIntroActive(false);
              setActiveSeatSlot('A');
              setInSeatView((v) => (activeSeatSlot === 'A' ? !v : true));
            }}
            className="inline-flex items-center gap-1 rounded-full bg-[#10B981]/22 border border-[#10B981]/40 px-3 py-1 font-medium text-[#6EE7B7] hover:bg-[#10B981]/32 transition-all duration-200 active:scale-[0.96] cursor-pointer"
          >
            <Eye className="w-3 h-3" aria-hidden="true" />
            {inSeatView && activeSeatSlot === 'A' ? 'Exit Seat' : 'View From Seat'}
          </button>
        )}

        <button
          type="button"
          onClick={() => setOpenMenu((m) => (m === 'stands' ? 'none' : 'stands'))}
          className={cn(
            'inline-flex items-center gap-1 rounded-xl px-2.5 py-1 font-medium cursor-pointer',
            openMenu === 'stands' ? 'bg-white/20 text-white' : 'text-white/70 hover:text-white',
          )}
        >
          <Layers className="w-3 h-3" aria-hidden="true" />
          Stands
        </button>

        <button
          type="button"
          onClick={() => setOpenMenu((m) => (m === 'cameras' ? 'none' : 'cameras'))}
          className={cn(
            'inline-flex items-center gap-1 rounded-xl px-2.5 py-1 font-medium cursor-pointer',
            openMenu === 'cameras' ? 'bg-white/20 text-white' : 'text-white/70 hover:text-white',
          )}
        >
          <Camera className="w-3 h-3" aria-hidden="true" />
          Cameras
        </button>

        <button
          type="button"
          onClick={() => {
            setIntroActive(false);
            setInSeatView(false);
            setActivePresetId(presets[0].id);
            setOpenMenu('none');
          }}
          className="inline-flex items-center gap-1 rounded-xl px-2.5 py-1 text-white/70 hover:text-white cursor-pointer"
        >
          <RotateCcw className="w-3 h-3" aria-hidden="true" />
          Reset
        </button>
      </div>
    </div>
  );
}

export const MultiStadiumDigitalTwinViewer = memo(MultiStadiumDigitalTwinViewerComponent);
export default MultiStadiumDigitalTwinViewer;
