import {
  Component,
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
  type MutableRefObject,
  type ReactNode,
} from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Environment, Lightformer, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import type { NmsLightingPresetId } from '@/features/nms-architect-twin/nmsArchitectData';
import { createNmsProceduralTextures } from '@/features/nms-architect-twin/utils/proceduralTextures';
import {
  resolveLodFromDistance,
  type NmsLodMode,
  type NmsLodTier,
} from '@/features/nms-architect-twin/utils/lodUtils';
import {
  clampSpectatorHeadLookOffset,
  NMS_QUADRANT_CENTER_POINTS,
  NMS_QUADRANT_IDS,
  type NmsInteractionMode,
  type NmsQuadrantId,
  type NmsSeatSelectionRecord,
  type NmsSpectatorCameraRig,
} from '@/features/nms-architect-twin/utils/seatSelectionUtils';
import { SeatingBowl } from '@/features/nms-architect-twin/components/SeatingBowl';
import {
  CrowdFlowOverlay,
  type IntelligenceMarkerPoint,
} from '@/features/nms-architect-twin/components/CrowdFlowOverlay';
import {
  FanOverlayLayer,
  type FanOverlayFacilityPin,
  type FanOverlayMeetingPointPin,
} from '@/features/nms-architect-twin/components/FanOverlayLayer';
import type { CrowdOverlayZoneMarker } from '@/features/operations/operationsTypes';
import {
  NMS_V3_CAMERA_PRESETS,
  NMS_V3_LIGHTING_THEMES,
  type NmsV3CameraPresetId,
  type NmsV3LayerVisibility,
} from '../nmsV3Spec';
import { NmsV3CricketField } from './NmsV3CricketField';
import { NmsV3RoofAndYColumns } from './NmsV3RoofAndYColumns';
import { NmsV3BowlAndFacade } from './NmsV3BowlAndFacade';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class V3SceneErrorBoundary extends Component<
  { onReset?: () => void; children: ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'Unable to initialize v3 3D WebGL scene.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="h-[560px] w-full rounded-3xl border border-[#F43F5E]/40 bg-[#0B0E14] p-8 flex flex-col items-center justify-center text-center space-y-4"
        >
          <AlertTriangle className="w-8 h-8 text-[#F43F5E]" aria-hidden="true" />
          <div className="space-y-1 max-w-md">
            <h3 className="font-headline font-bold text-base text-white">
              NMS v3 3D Viewport Unavailable
            </h3>
            <p className="text-xs text-text-secondary">{this.state.message}</p>
          </div>
          <button
            type="button"
            onClick={() => {
              this.setState({ hasError: false, message: '' });
              this.props.onReset?.();
            }}
            className="inline-flex items-center gap-2 rounded-full bg-[#10B981] text-[#03140D] px-4 py-2 text-xs font-semibold cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            Retry Initialization
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

interface CameraTransitionState {
  active: boolean;
  position: THREE.Vector3;
  target: THREE.Vector3;
  fov: number;
}

function computeQuadrantLodsAtPos(
  camX: number,
  camY: number,
  camZ: number,
  prev?: Readonly<Record<NmsQuadrantId, NmsLodTier>>,
): Record<NmsQuadrantId, NmsLodTier> {
  const next = {} as Record<NmsQuadrantId, NmsLodTier>;
  for (let i = 0; i < NMS_QUADRANT_IDS.length; i++) {
    const qId = NMS_QUADRANT_IDS[i];
    const [qx, qy, qz] = NMS_QUADRANT_CENTER_POINTS[qId];
    const dist = Math.hypot(camX - qx, camY - qy, camZ - qz);
    next[qId] = resolveLodFromDistance(dist, prev?.[qId] ?? 2);
  }
  return next;
}

function V3SmoothCameraController({
  transitionRef,
  cameraRef,
  controlsRef,
  interactionMode,
  spectatorRig,
}: {
  transitionRef: MutableRefObject<CameraTransitionState>;
  cameraRef: MutableRefObject<THREE.PerspectiveCamera | null>;
  controlsRef: MutableRefObject<ComponentRef<typeof OrbitControls> | null>;
  interactionMode: NmsInteractionMode;
  spectatorRig: NmsSpectatorCameraRig | null;
}) {
  const invalidate = useThree((s) => s.invalidate);
  const offsetVecRef = useRef(new THREE.Vector3());
  const prevCamPosRef = useRef(new THREE.Vector3(Infinity, Infinity, Infinity));

  useFrame((_, delta) => {
    const state = transitionRef.current;
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam || !ctrl) return;

    if (state.active) {
      const alpha = Math.min(1, Math.max(0.06, delta * 5.2));
      cam.position.lerp(state.position, alpha);
      ctrl.target.lerp(state.target, alpha);
      if (Math.abs(cam.fov - state.fov) > 0.05) {
        cam.fov = THREE.MathUtils.lerp(cam.fov, state.fov, alpha);
        cam.updateProjectionMatrix();
      }
      ctrl.update();
      invalidate();

      if (
        cam.position.distanceTo(state.position) < 0.04 &&
        ctrl.target.distanceTo(state.target) < 0.04
      ) {
        cam.position.copy(state.position);
        ctrl.target.copy(state.target);
        cam.fov = state.fov;
        cam.updateProjectionMatrix();
        ctrl.update();
        state.active = false;
      }
      return;
    }

    if (interactionMode === 'spectator_view' && spectatorRig) {
      if (cam.position.distanceToSquared(prevCamPosRef.current) < 1e-10) return;
      const pivotTarget = ctrl.target;
      pivotTarget.set(...spectatorRig.headPivotTarget);
      offsetVecRef.current.subVectors(cam.position, pivotTarget);
      if (offsetVecRef.current.lengthSq() > 1e-6) {
        clampSpectatorHeadLookOffset(offsetVecRef.current, spectatorRig.forwardDirection, 0.08);
        cam.position.copy(pivotTarget).add(offsetVecRef.current);
        cam.lookAt(pivotTarget);
        prevCamPosRef.current.copy(cam.position);
      }
    }
  });

  return null;
}

function V3LodMonitor({
  lodMode,
  onTierChange,
  onQuadrantLodsChange,
}: {
  lodMode: NmsLodMode;
  onTierChange: (tier: NmsLodTier) => void;
  onQuadrantLodsChange: (lods: Record<NmsQuadrantId, NmsLodTier>) => void;
}) {
  const lastTierRef = useRef<NmsLodTier>(2);
  const lastQuadrantsRef = useRef<Record<NmsQuadrantId, NmsLodTier>>({
    E: 2,
    S: 2,
    W: 2,
    N: 2,
  });
  const lastCheckPosRef = useRef(new THREE.Vector3(Infinity, Infinity, Infinity));

  useFrame(({ camera }) => {
    if (lodMode !== 'auto') return;
    if (camera.position.distanceToSquared(lastCheckPosRef.current) < 0.5625) return;
    lastCheckPosRef.current.copy(camera.position);

    const dist = camera.position.length();
    const nextTier = resolveLodFromDistance(dist, lastTierRef.current);
    if (nextTier !== lastTierRef.current) {
      lastTierRef.current = nextTier;
      onTierChange(nextTier);
    }

    const nextQuad = computeQuadrantLodsAtPos(
      camera.position.x,
      camera.position.y,
      camera.position.z,
      lastQuadrantsRef.current,
    );
    const prev = lastQuadrantsRef.current;
    if (
      nextQuad.E !== prev.E ||
      nextQuad.S !== prev.S ||
      nextQuad.W !== prev.W ||
      nextQuad.N !== prev.N
    ) {
      lastQuadrantsRef.current = nextQuad;
      onQuadrantLodsChange(nextQuad);
    }
  });

  return null;
}

function DemandInvalidator({ trigger }: { trigger: unknown }) {
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    invalidate();
  }, [invalidate, trigger]);
  return null;
}

export interface NmsV3SceneProps {
  activePresetId: NmsV3CameraPresetId;
  lightingMode: NmsLightingPresetId;
  layers: NmsV3LayerVisibility;
  lodMode: NmsLodMode;
  interactionMode: NmsInteractionMode;
  selectedSeat: NmsSeatSelectionRecord | null;
  hoveredSeat: NmsSeatSelectionRecord | null;
  spectatorRig: NmsSpectatorCameraRig | null;
  showCrowdOverlay?: boolean;
  crowdOverlayZones?: readonly CrowdOverlayZoneMarker[];
  intelligenceMarkers?: readonly IntelligenceMarkerPoint[];
  showFanOverlay?: boolean;
  fanOverlayFacilities?: readonly FanOverlayFacilityPin[];
  fanOverlayMeetingPoints?: readonly FanOverlayMeetingPointPin[];
  onEffectiveLodChange: (tier: NmsLodTier) => void;
  onSelectSeat: (seat: NmsSeatSelectionRecord) => void;
  onHoverSeat: (seat: NmsSeatSelectionRecord | null) => void;
  onResetScene?: () => void;
}

function NmsV3SceneComponent({
  activePresetId,
  lightingMode,
  layers,
  lodMode,
  interactionMode,
  selectedSeat,
  hoveredSeat,
  spectatorRig,
  showCrowdOverlay = false,
  crowdOverlayZones = [],
  intelligenceMarkers = [],
  showFanOverlay = false,
  fanOverlayFacilities = [],
  fanOverlayMeetingPoints = [],
  onEffectiveLodChange,
  onSelectSeat,
  onHoverSeat,
  onResetScene,
}: NmsV3SceneProps) {
  const textures = useMemo(() => createNmsProceduralTextures(), []);
  useEffect(() => {
    return () => {
      textures.dispose();
    };
  }, [textures]);

  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<ComponentRef<typeof OrbitControls> | null>(null);
  const isOrbitDraggingRef = useRef(false);
  const [isOrbitDragging, setIsOrbitDragging] = useState(false);

  const [lodTier, setLodTier] = useState<NmsLodTier>(2);
  const [quadrantLods, setQuadrantLods] = useState<Record<NmsQuadrantId, NmsLodTier>>({
    E: 2,
    S: 2,
    W: 2,
    N: 2,
  });

  const activePreset = useMemo(
    () =>
      NMS_V3_CAMERA_PRESETS.find((p) => p.id === activePresetId) ??
      NMS_V3_CAMERA_PRESETS[0],
    [activePresetId],
  );

  const transitionRef = useRef<CameraTransitionState>({
    active: false,
    position: new THREE.Vector3(...activePreset.position),
    target: new THREE.Vector3(...activePreset.target),
    fov: activePreset.fov,
  });

  useEffect(() => {
    if (interactionMode === 'spectator_view' && spectatorRig) {
      transitionRef.current = {
        active: true,
        position: new THREE.Vector3(...spectatorRig.initialCameraPosition),
        target: new THREE.Vector3(...spectatorRig.headPivotTarget),
        fov: spectatorRig.fov,
      };
      return;
    }
    transitionRef.current = {
      active: true,
      position: new THREE.Vector3(...activePreset.position),
      target: new THREE.Vector3(...activePreset.target),
      fov: activePreset.fov,
    };
  }, [activePreset, interactionMode, spectatorRig]);

  const effectiveLodTier = lodMode === 'auto' ? lodTier : lodMode;
  const effectiveQuadrantLods = useMemo(
    () =>
      lodMode === 'auto'
        ? quadrantLods
        : { E: lodMode, S: lodMode, W: lodMode, N: lodMode },
    [lodMode, quadrantLods],
  );

  const handleTierChange = useCallback(
    (tier: NmsLodTier) => {
      setLodTier(tier);
      onEffectiveLodChange(tier);
    },
    [onEffectiveLodChange],
  );

  const handleSelectZoneNoop = useCallback(() => {
    // v3 uses explicit layer/camera/manifest drawer instead of v2 zone card popup
  }, []);

  const theme = NMS_V3_LIGHTING_THEMES[lightingMode];

  const invalidateTrigger = `${activePresetId}-${lightingMode}-${effectiveLodTier}-${interactionMode}-${selectedSeat?.seatId ?? ''}-${showCrowdOverlay}-${showFanOverlay}-${JSON.stringify(layers)}`;

  return (
    <V3SceneErrorBoundary onReset={onResetScene}>
      <div className="relative h-[560px] w-full overflow-hidden rounded-2xl border border-white/10 bg-[#05080F]">
        <Canvas
          shadows
          frameloop="demand"
          dpr={[1, 1.75]}
          camera={{
            position: [...activePreset.position],
            fov: activePreset.fov,
            near: 0.4,
            far: 1600,
          }}
          gl={{
            antialias: true,
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: lightingMode === 'night' ? 1.15 : 1.0,
          }}
          onCreated={({ camera }) => {
            cameraRef.current = camera as THREE.PerspectiveCamera;
          }}
        >
          <color attach="background" args={[theme.bg]} />
          <fog attach="fog" args={[theme.fog, 360, 980]} />

          <ambientLight intensity={theme.ambient} />
          <directionalLight
            position={lightingMode === 'sunset' ? [260, 95, -180] : [180, 260, 140]}
            intensity={theme.key}
            color={theme.keyColor}
            castShadow
            shadow-mapSize={[1024, 1024]}
            shadow-camera-left={-220}
            shadow-camera-right={220}
            shadow-camera-top={220}
            shadow-camera-bottom={-220}
            shadow-camera-near={40}
            shadow-camera-far={720}
          />
          <directionalLight position={[-180, 90, -160]} intensity={0.35} color="#93C5FD" />

          <Environment resolution={128} frames={1}>
            <Lightformer
              form="ring"
              intensity={lightingMode === 'night' ? 0.6 : 1.4}
              position={[0, 120, 0]}
              scale={180}
              rotation={[Math.PI / 2, 0, 0]}
              color={lightingMode === 'sunset' ? '#FFD7B5' : '#E0F2FE'}
            />
          </Environment>

          <DemandInvalidator trigger={invalidateTrigger} />
          <V3SmoothCameraController
            transitionRef={transitionRef}
            cameraRef={cameraRef}
            controlsRef={controlsRef}
            interactionMode={interactionMode}
            spectatorRig={spectatorRig}
          />
          <V3LodMonitor
            lodMode={lodMode}
            onTierChange={handleTierChange}
            onQuadrantLodsChange={setQuadrantLods}
          />

          <OrbitControls
            ref={controlsRef}
            makeDefault
            enableDamping
            dampingFactor={0.075}
            minDistance={interactionMode === 'spectator_view' ? 0.04 : activePreset.minDistance}
            maxDistance={interactionMode === 'spectator_view' ? 0.25 : activePreset.maxDistance}
            maxPolarAngle={interactionMode === 'spectator_view' ? Math.PI * 0.85 : Math.PI * 0.495}
            target={[...activePreset.target]}
            onStart={() => {
              transitionRef.current.active = false;
              isOrbitDraggingRef.current = true;
              setIsOrbitDragging(true);
            }}
            onEnd={() => {
              isOrbitDraggingRef.current = false;
              setIsOrbitDragging(false);
            }}
          />

          {/* v3 Exact 150 yd × 180 yd Playing Oval, Boundary Rope & 11-Strip Square */}
          <NmsV3CricketField
            visible={layers.playingFieldAndPitches}
            lightingMode={lightingMode}
            textures={textures}
          />

          {/* Read-Only Reuse of v2's 47,904 Instanced Chairs, LOD & Spatial Index (ESTIMATED) */}
          {layers.instancedChairs47904 && (
            <SeatingBowl
              showLowerBowl={layers.twoTierBowl}
              showUpperBowl={layers.twoTierBowl}
              lightingMode={lightingMode}
              lodTier={effectiveLodTier}
              quadrantLods={effectiveQuadrantLods}
              textures={textures}
              selectedZoneId={null}
              selectedSeat={selectedSeat}
              hoveredSeat={hoveredSeat}
              selectionEnabled={interactionMode !== 'explore'}
              hoverPickingEnabled={interactionMode === 'select_seat'}
              isOrbitDragging={isOrbitDragging}
              onSelectZone={handleSelectZoneNoop}
              onHoverSeat={onHoverSeat}
              onSelectSeat={onSelectSeat}
            />
          )}

          {/* v3 Two-Tier Structure, 76 Corporate Boxes, Sculpted Facade, 12m Podium & Practice Grounds */}
          <NmsV3BowlAndFacade
            showBowl={layers.twoTierBowl}
            showCorporateBoxes={layers.corporateBoxes76}
            showFacadeAndPodium={layers.sculptedFacadeAndPodium}
            showPracticeGrounds={layers.practiceGroundsAndSite}
            lightingMode={lightingMode}
            textures={textures}
          />

          {/* v3 42 Precast Y-Columns, Seismic Zone III Gap, 30m PTFE Tensile Roof & LED Halo */}
          <NmsV3RoofAndYColumns
            showRoof={layers.ptfeTensileRoof30m}
            showYColumns={layers.yColumnsAndSeismicGap}
            lightingMode={lightingMode}
            textures={textures}
          />

          {/* Isolated Optional Operational & Fan Overlays */}
          <CrowdFlowOverlay
            visible={showCrowdOverlay}
            zones={crowdOverlayZones}
            intelligenceMarkers={intelligenceMarkers}
          />
          <FanOverlayLayer
            visible={showFanOverlay}
            facilities={fanOverlayFacilities}
            meetingPoints={fanOverlayMeetingPoints}
          />
        </Canvas>
      </div>
    </V3SceneErrorBoundary>
  );
}

export const NmsV3Scene = memo(NmsV3SceneComponent);
export default NmsV3Scene;
