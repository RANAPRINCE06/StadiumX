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
import {
  LIGHTING_PRESET_CONFIG,
  NMS_CAMERA_PRESETS,
  type NmsArchitecturalZoneId,
  type NmsCameraPresetId,
  type NmsLayerVisibility,
  type NmsLightingPresetId,
} from '../nmsArchitectData';
import { createNmsProceduralTextures } from '../utils/proceduralTextures';
import {
  resolveLodFromDistance,
  type NmsLodMode,
  type NmsLodTier,
} from '../utils/lodUtils';
import {
  clampSpectatorHeadLookOffset,
  NMS_QUADRANT_CENTER_POINTS,
  NMS_QUADRANT_IDS,
  type NmsInteractionMode,
  type NmsQuadrantId,
  type NmsSeatSelectionRecord,
  type NmsSpectatorCameraRig,
} from '../utils/seatSelectionUtils';
import { CricketGround } from './CricketGround';
import { SeatingBowl } from './SeatingBowl';
import { RoofAndFacade } from './RoofAndFacade';
import { InteriorConcourse } from './InteriorConcourse';
import { PodiumAndCampus } from './PodiumAndCampus';
import { GateAndSectionOverlay } from './GateAndSectionOverlay';
import { CrowdFlowOverlay, type IntelligenceMarkerPoint } from './CrowdFlowOverlay';
import {
  FanOverlayLayer,
  type FanOverlayFacilityPin,
  type FanOverlayMeetingPointPin,
} from './FanOverlayLayer';
import type { IntelligenceOverlayLayers } from '@/features/analytics/analyticsTypes';
import type { CrowdOverlayZoneMarker } from '@/features/operations/operationsTypes';
import type {
  NmsResolvedGateMarker,
  NmsResolvedSectionOverlay,
} from '../utils/spatialMappingUtils';
import {
  createCameraFlyToState,
  prefersReducedMotion,
  sampleCameraFlyTo,
  TRANSITION_MAX_DISTANCE_METERS,
  type CameraFlyToState,
  type CameraTransitionKind,
} from '../../stadium-digital-twin/camera/flyToTransition';

interface ErrorBoundaryProps {
  onReset?: () => void;
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class SceneErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'Unable to initialize 3D WebGL scene.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="h-[540px] w-full rounded-3xl border border-[#F43F5E]/40 bg-[#0B0E14] p-8 flex flex-col items-center justify-center text-center space-y-4"
        >
          <AlertTriangle className="w-8 h-8 text-[#F43F5E]" aria-hidden="true" />
          <div className="space-y-1 max-w-md">
            <h3 className="font-headline font-bold text-base text-white">
              3D Architectural Viewport Unavailable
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
  kind: CameraTransitionKind;
  needsStartCapture: boolean;
}

interface SavedOrbitPose {
  position: THREE.Vector3;
  target: THREE.Vector3;
  fov: number;
  presetId: NmsCameraPresetId;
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

function SmoothCameraController({
  transitionRef,
  flyRef,
  cameraRef,
  controlsRef,
  interactionMode,
  spectatorRig,
  presetMinDistance,
  presetMaxDistance,
  onSeatArrival,
  onTransitionStateChange,
}: {
  transitionRef: MutableRefObject<CameraTransitionState>;
  flyRef: MutableRefObject<CameraFlyToState | null>;
  cameraRef: MutableRefObject<THREE.PerspectiveCamera | null>;
  controlsRef: MutableRefObject<ComponentRef<typeof OrbitControls> | null>;
  interactionMode: NmsInteractionMode;
  spectatorRig: NmsSpectatorCameraRig | null;
  presetMinDistance: number;
  presetMaxDistance: number;
  onSeatArrival?: () => void;
  onTransitionStateChange?: (transitioning: boolean) => void;
}) {
  const invalidate = useThree((s) => s.invalidate);
  const offsetVecRef = useRef(new THREE.Vector3());
  const prevCamPosRef = useRef(new THREE.Vector3(Infinity, Infinity, Infinity));
  const scratchPosRef = useRef(new THREE.Vector3());
  const scratchTargetRef = useRef(new THREE.Vector3());

  useFrame((_, delta) => {
    const state = transitionRef.current;
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam || !ctrl) return;

    if (state.active && state.needsStartCapture) {
      state.needsStartCapture = false;
      const reduced = prefersReducedMotion();
      flyRef.current = createCameraFlyToState({
        kind: state.kind,
        startPos: cam.position,
        startTarget: ctrl.target,
        startFov: cam.fov,
        endPos: state.position,
        endTarget: state.target,
        endFov: state.fov,
        reducedMotion: reduced,
      });

      // Keep bounds relaxed before calling update() so 0.08 clamp never fires on frame 1
      ctrl.minDistance = 0.08;
      ctrl.maxDistance = TRANSITION_MAX_DISTANCE_METERS;
      ctrl.minPolarAngle = 0.05;
      ctrl.maxPolarAngle = Math.PI * 0.72;
      onTransitionStateChange?.(!reduced);
    }

    const fly = flyRef.current;
    if (state.active && fly && fly.active) {
      fly.elapsed += Math.min(delta, 0.05);
      const sample = sampleCameraFlyTo(
        fly,
        fly.elapsed,
        scratchPosRef.current,
        scratchTargetRef.current,
      );

      cam.position.copy(sample.position);
      ctrl.target.copy(sample.target);
      if (Math.abs(cam.fov - sample.fov) > 0.02) {
        cam.fov = sample.fov;
        cam.updateProjectionMatrix();
      }

      if (!sample.done) {
        ctrl.minDistance = 0.08;
        ctrl.maxDistance = TRANSITION_MAX_DISTANCE_METERS;
        ctrl.minPolarAngle = 0.05;
        ctrl.maxPolarAngle = Math.PI * 0.72;
        ctrl.update();
        invalidate();
        return;
      }

      cam.position.copy(fly.endPos);
      ctrl.target.copy(fly.endTarget);
      cam.fov = fly.endFov;
      cam.updateProjectionMatrix();

      const arrivedAtSeat =
        interactionMode === 'spectator_view' &&
        (fly.kind === 'enter_seat' || fly.kind === 'switch_seat');

      if (arrivedAtSeat) {
        ctrl.minDistance = 0.08;
        ctrl.maxDistance = 0.08;
        ctrl.minPolarAngle = Math.PI * 0.28;
        ctrl.maxPolarAngle = Math.PI * 0.72;
        prevCamPosRef.current.copy(cam.position);
      } else {
        ctrl.minDistance = presetMinDistance;
        ctrl.maxDistance = presetMaxDistance;
        ctrl.minPolarAngle = 0.05;
        ctrl.maxPolarAngle = Math.PI * 0.495;
      }

      ctrl.update();
      state.active = false;
      fly.active = false;
      flyRef.current = null;
      onTransitionStateChange?.(false);
      if (arrivedAtSeat) onSeatArrival?.();
      invalidate();
      return;
    }

    // In anchored View From Seat mode, clamp head-look yaw & pitch only when camera moved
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

function LodMonitor({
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

function DemandSceneInvalidator({ trigger }: { trigger: unknown }) {
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    invalidate();
  }, [invalidate, trigger]);
  return null;
}

function AtmosphericSkyDome({ topHex, horizonHex }: { topHex: string; horizonHex: string }) {
  const material = useMemo(() => {
    return new THREE.ShaderMaterial({
      uniforms: {
        topColor: { value: new THREE.Color(topHex) },
        bottomColor: { value: new THREE.Color(horizonHex) },
      },
      vertexShader: `
        varying vec3 vWorldPosition;
        void main() {
          vec4 worldPosition = modelMatrix * vec4(position, 1.0);
          vWorldPosition = worldPosition.xyz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 bottomColor;
        varying vec3 vWorldPosition;
        void main() {
          float h = normalize(vWorldPosition).y;
          float blend = pow(max(h, 0.0), 0.55);
          gl_FragColor = vec4(mix(bottomColor, topColor, blend), 1.0);
        }
      `,
      side: THREE.BackSide,
      depthWrite: false,
    });
  }, []);

  useEffect(() => {
    material.uniforms.topColor.value.set(topHex);
    material.uniforms.bottomColor.value.set(horizonHex);
  }, [material, topHex, horizonHex]);

  useEffect(() => {
    return () => {
      material.dispose();
    };
  }, [material]);

  return (
    <mesh material={material}>
      <sphereGeometry args={[940, 32, 24]} />
    </mesh>
  );
}

export interface CustomCameraFocusTarget {
  position: readonly [number, number, number];
  target: readonly [number, number, number];
}

export interface NmsArchitectSceneProps {
  cameraPresetId: NmsCameraPresetId;
  cameraToken: number;
  customCameraFocus?: CustomCameraFocusTarget | null;
  interactionMode?: NmsInteractionMode;
  spectatorRig?: NmsSpectatorCameraRig | null;
  lightingMode: NmsLightingPresetId;
  lodMode?: NmsLodMode;
  onResolvedLodChange?: (tier: NmsLodTier) => void;
  layers: NmsLayerVisibility;
  selectedZoneId: NmsArchitecturalZoneId | null;
  selectedSectorId?: string | null;
  selectedSeat?: NmsSeatSelectionRecord | null;
  hoveredSeat?: NmsSeatSelectionRecord | null;
  onSelectZone: (zone: NmsArchitecturalZoneId) => void;
  onHoverSeat?: (seat: NmsSeatSelectionRecord | null) => void;
  onSelectSeat?: (seat: NmsSeatSelectionRecord) => void;
  showGateAndSectionOverlay?: boolean;
  gateMarkers?: readonly NmsResolvedGateMarker[];
  selectedGateCode?: string | null;
  selectedSectionOverlay?: NmsResolvedSectionOverlay | null;
  highlightedSeatWorldPos?: readonly [number, number, number] | null;
  isSeatVerified?: boolean;
  onSelectGate?: (gate: NmsResolvedGateMarker) => void;
  showCrowdOverlay?: boolean;
  crowdZones?: readonly CrowdOverlayZoneMarker[];
  selectedCrowdZoneCode?: string | null;
  evacuationRoutePoints?: readonly [number, number, number][];
  isSimulatedEvacuation?: boolean;
  intelligenceLayers?: Partial<IntelligenceOverlayLayers>;
  intelligenceMarkers?: readonly IntelligenceMarkerPoint[];
  onSelectCrowdZone?: (zone: CrowdOverlayZoneMarker) => void;
  showFanOverlay?: boolean;
  fanOverlayFacilities?: readonly FanOverlayFacilityPin[];
  fanOverlayMeetingPoints?: readonly FanOverlayMeetingPointPin[];
  onSelectFanFacility?: (fac: FanOverlayFacilityPin) => void;
  onSelectFanMeetingPoint?: (mp: FanOverlayMeetingPointPin) => void;
  heightClassName?: string;
}

function NmsArchitectSceneComponent({
  cameraPresetId,
  cameraToken,
  customCameraFocus = null,
  interactionMode = 'explore',
  spectatorRig = null,
  lightingMode,
  lodMode = 'auto',
  onResolvedLodChange,
  layers,
  selectedZoneId,
  selectedSectorId = null,
  selectedSeat = null,
  hoveredSeat = null,
  onSelectZone,
  onHoverSeat,
  onSelectSeat,
  showGateAndSectionOverlay = true,
  gateMarkers = [],
  selectedGateCode = null,
  selectedSectionOverlay = null,
  highlightedSeatWorldPos = null,
  isSeatVerified = false,
  onSelectGate,
  showCrowdOverlay = false,
  crowdZones = [],
  selectedCrowdZoneCode = null,
  evacuationRoutePoints = [],
  isSimulatedEvacuation = true,
  intelligenceLayers,
  intelligenceMarkers = [],
  onSelectCrowdZone,
  showFanOverlay = false,
  fanOverlayFacilities = [],
  fanOverlayMeetingPoints = [],
  onSelectFanFacility,
  onSelectFanMeetingPoint,
  heightClassName = 'h-[560px] lg:h-[640px]',
}: NmsArchitectSceneProps) {
  const [contextLostMessage, setContextLostMessage] = useState<string | null>(null);
  const [canvasKey, setCanvasKey] = useState(0);
  const [isOrbitDragging, setIsOrbitDragging] = useState(false);

  const activePreset = useMemo(
    () =>
      NMS_CAMERA_PRESETS.find((p) => p.id === cameraPresetId) ?? NMS_CAMERA_PRESETS[0],
    [cameraPresetId],
  );

  const desiredCamera =
    interactionMode === 'spectator_view' && spectatorRig
      ? {
          position: spectatorRig.initialCameraPosition,
          target: spectatorRig.headPivotTarget,
          fov: spectatorRig.fov,
        }
      : {
          position: (customCameraFocus ?? activePreset).position,
          target: (customCameraFocus ?? activePreset).target,
          fov: activePreset.fov,
        };

  const [autoLodTier, setAutoLodTier] = useState<NmsLodTier>(() => {
    const [x, y, z] = desiredCamera.position;
    return resolveLodFromDistance(Math.hypot(x, y, z));
  });
  const [autoQuadrantLods, setAutoQuadrantLods] = useState<Record<NmsQuadrantId, NmsLodTier>>(() =>
    computeQuadrantLodsAtPos(...desiredCamera.position),
  );

  const effectiveLod: NmsLodTier = lodMode === 'auto' ? autoLodTier : lodMode;
  const effectiveQuadrantLods: Readonly<Record<NmsQuadrantId, NmsLodTier>> =
    lodMode === 'auto'
      ? autoQuadrantLods
      : { E: lodMode, S: lodMode, W: lodMode, N: lodMode };

  useEffect(() => {
    onResolvedLodChange?.(effectiveLod);
  }, [effectiveLod, onResolvedLodChange]);

  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<ComponentRef<typeof OrbitControls> | null>(null);
  const flyRef = useRef<CameraFlyToState | null>(null);
  const savedOrbitPoseRef = useRef<SavedOrbitPose | null>(null);
  const wasInSeatViewRef = useRef(false);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [isSeatLocked, setIsSeatLocked] = useState(false);

  const transitionRef = useRef<CameraTransitionState>({
    active: false,
    position: new THREE.Vector3(...desiredCamera.position),
    target: new THREE.Vector3(...desiredCamera.target),
    fov: desiredCamera.fov,
    kind: 'preset',
    needsStartCapture: false,
  });

  const textures = useMemo(() => createNmsProceduralTextures(), []);

  useEffect(() => {
    return () => {
      textures.dispose();
    };
  }, [textures]);

  useEffect(() => {
    const inSeat = interactionMode === 'spectator_view' && Boolean(spectatorRig);
    const wasInSeat = wasInSeatViewRef.current;

    if (inSeat) {
      if (!wasInSeat && cameraRef.current && controlsRef.current) {
        savedOrbitPoseRef.current = {
          position: cameraRef.current.position.clone(),
          target: controlsRef.current.target.clone(),
          fov: cameraRef.current.fov,
          presetId: cameraPresetId,
        };
      }
      wasInSeatViewRef.current = true;
      setIsSeatLocked(false);
      setIsTransitioning(true);
      transitionRef.current = {
        active: true,
        position: new THREE.Vector3(...desiredCamera.position),
        target: new THREE.Vector3(...desiredCamera.target),
        fov: desiredCamera.fov,
        kind: wasInSeat ? 'switch_seat' : 'enter_seat',
        needsStartCapture: true,
      };
      return;
    }

    const exitingSeat = wasInSeat;
    wasInSeatViewRef.current = false;
    setIsSeatLocked(false);

    const saved = savedOrbitPoseRef.current;
    const returnToSaved =
      exitingSeat && saved && !customCameraFocus && saved.presetId === cameraPresetId;
    if (exitingSeat && !returnToSaved) {
      savedOrbitPoseRef.current = null;
    }

    setIsTransitioning(true);
    transitionRef.current = {
      active: true,
      position: returnToSaved
        ? saved.position.clone()
        : new THREE.Vector3(...desiredCamera.position),
      target: returnToSaved
        ? saved.target.clone()
        : new THREE.Vector3(...desiredCamera.target),
      fov: returnToSaved ? saved.fov : desiredCamera.fov,
      kind: exitingSeat ? 'exit_seat' : 'preset',
      needsStartCapture: true,
    };
  }, [
    interactionMode,
    spectatorRig,
    cameraPresetId,
    customCameraFocus,
    desiredCamera.position,
    desiredCamera.target,
    desiredCamera.fov,
    cameraToken,
  ]);

  const handleRetryCanvas = useCallback(() => {
    setContextLostMessage(null);
    setCanvasKey((k) => k + 1);
  }, []);

  const lightCfg = LIGHTING_PRESET_CONFIG[lightingMode];

  if (contextLostMessage) {
    return (
      <div
        role="alert"
        className={`${heightClassName} w-full rounded-3xl border border-[#F59E0B]/40 bg-[#0B0E14] p-8 flex flex-col items-center justify-center text-center space-y-4`}
      >
        <AlertTriangle className="w-8 h-8 text-[#F59E0B]" aria-hidden="true" />
        <div className="space-y-1 max-w-md">
          <h3 className="font-headline font-bold text-base text-white">
            WebGL Graphics Context Interrupted
          </h3>
          <p className="text-xs text-text-secondary">{contextLostMessage}</p>
        </div>
        <button
          type="button"
          onClick={handleRetryCanvas}
          className="inline-flex items-center gap-2 rounded-full bg-[#10B981] text-[#03140D] px-4 py-2 text-xs font-semibold cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          Restore 3D Viewport
        </button>
      </div>
    );
  }

  return (
    <SceneErrorBoundary onReset={handleRetryCanvas}>
      <div
        data-testid="nms-architect-3d-canvas"
        className={`${heightClassName} relative w-full overflow-hidden rounded-3xl border border-white/[0.1] bg-[#050608]`}
      >
        <Canvas
          key={canvasKey}
          frameloop="demand"
          shadows
          dpr={[1, 1.5]}
          camera={{
            position: [...activePreset.position],
            fov: activePreset.fov,
            near: 0.15,
            far: 2200,
          }}
          gl={{
            antialias: true,
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: lightingMode === 'night' ? 1.18 : 1.05,
            powerPreference: 'high-performance',
          }}
          onCreated={({ camera, gl }) => {
            cameraRef.current = camera as THREE.PerspectiveCamera;
            gl.domElement.addEventListener('webglcontextlost', (e) => {
              e.preventDefault();
              setContextLostMessage(
                'WebGL context was lost due to GPU resource pressure. Click Restore to reinitialize.',
              );
            });
            gl.domElement.addEventListener('webglcontextrestored', () => {
              setContextLostMessage(null);
            });
          }}
        >
          <AtmosphericSkyDome topHex={lightCfg.skyTop} horizonHex={lightCfg.skyHorizon} />
          <fog attach="fog" args={[lightCfg.fogColor, 480, 1340]} />

          {/* Procedural Offline Environment Reflections for Steel, PTFE & Glazing */}
          <Environment resolution={64} frames={1}>
            <Lightformer
              form="ring"
              intensity={lightingMode === 'night' ? 1.6 : 1.2}
              color={lightingMode === 'sunset' ? '#fdba74' : '#e0f2fe'}
              position={[0, 120, 0]}
              rotation={[Math.PI / 2, 0, 0]}
              scale={180}
            />
            <Lightformer
              form="rect"
              intensity={lightingMode === 'daylight' ? 2.2 : 0.9}
              color={lightCfg.sunColor}
              position={[160, 80, 120]}
              scale={[140, 60, 1]}
              target={[0, 0, 0]}
            />
            <Lightformer
              form="rect"
              intensity={0.75}
              color="#34d399"
              position={[0, -40, 0]}
              rotation={[-Math.PI / 2, 0, 0]}
              scale={220}
            />
          </Environment>

          {/* Global Ambient + Hemisphere Sky Bounce */}
          <hemisphereLight
            args={[lightCfg.skyHorizon, '#1e293b', lightCfg.ambientIntensity]}
          />

          {/* Primary Sun / Moon Shadow Casting Light */}
          <directionalLight
            position={[...lightCfg.sunPosition]}
            intensity={lightCfg.sunIntensity}
            color={lightCfg.sunColor}
            castShadow
            shadow-mapSize-width={1536}
            shadow-mapSize-height={1536}
            shadow-camera-near={30}
            shadow-camera-far={760}
            shadow-camera-left={-235}
            shadow-camera-right={235}
            shadow-camera-top={235}
            shadow-camera-bottom={-235}
            shadow-bias={-0.0004}
          />

          {/* Rim & Fill Balance */}
          <directionalLight
            position={[-175, 130, -185]}
            intensity={lightingMode === 'night' ? 0.36 : 0.56}
            color="#94a3b8"
          />

          {/* Canopy Perimeter Floodlight Ring Illuminators (No Masts) */}
          {lightingMode !== 'daylight' && (
            <>
              <pointLight
                position={[0, 44, -112]}
                intensity={lightCfg.floodlightIntensity * 0.45}
                distance={320}
                decay={1.2}
                color="#e0f2fe"
              />
              <pointLight
                position={[0, 44, 112]}
                intensity={lightCfg.floodlightIntensity * 0.45}
                distance={320}
                decay={1.2}
                color="#e0f2fe"
              />
              <pointLight
                position={[-104, 44, 0]}
                intensity={lightCfg.floodlightIntensity * 0.42}
                distance={320}
                decay={1.2}
                color="#e0f2fe"
              />
              <pointLight
                position={[104, 44, 0]}
                intensity={lightCfg.floodlightIntensity * 0.42}
                distance={320}
                decay={1.2}
                color="#e0f2fe"
              />
            </>
          )}

          <CricketGround
            visible={layers.playingField}
            lodTier={effectiveLod}
            textures={textures}
            lightingMode={lightingMode}
            selectedZoneId={selectedZoneId}
            onSelectZone={onSelectZone}
          />

          <SeatingBowl
            showLowerBowl={layers.lowerBowlAndSuites}
            showUpperBowl={layers.upperBowlAndFascia}
            lightingMode={lightingMode}
            lodTier={effectiveLod}
            quadrantLods={effectiveQuadrantLods}
            textures={textures}
            selectedZoneId={selectedZoneId}
            selectedSectorId={selectedSectorId}
            selectedSeat={selectedSeat}
            hoveredSeat={hoveredSeat}
            selectionEnabled={interactionMode !== 'spectator_view'}
            hoverPickingEnabled={interactionMode === 'select_seat' || effectiveLod <= 2}
            isOrbitDragging={isOrbitDragging}
            onSelectZone={onSelectZone}
            onHoverSeat={onHoverSeat}
            onSelectSeat={onSelectSeat}
          />

          <RoofAndFacade
            showFacade={layers.yColumnsAndFacade}
            showRoof={layers.ptfeRoofAndLedRing}
            lightingMode={lightingMode}
            lodTier={effectiveLod}
            textures={textures}
            selectedZoneId={selectedZoneId}
            onSelectZone={onSelectZone}
          />

          <InteriorConcourse
            visible={layers.concourseAndAmenities}
            lightingMode={lightingMode}
            lodTier={effectiveLod}
            textures={textures}
            selectedZoneId={selectedZoneId}
            onSelectZone={onSelectZone}
          />

          <PodiumAndCampus
            visible={layers.podiumAndCampus}
            lightingMode={lightingMode}
            lodTier={effectiveLod}
            textures={textures}
            selectedZoneId={selectedZoneId}
            onSelectZone={onSelectZone}
          />

          <GateAndSectionOverlay
            visible={showGateAndSectionOverlay && interactionMode !== 'spectator_view'}
            gates={gateMarkers}
            selectedGateCode={selectedGateCode}
            selectedSection={selectedSectionOverlay}
            highlightedSeatWorldPos={highlightedSeatWorldPos}
            isSeatVerified={isSeatVerified}
            onSelectGate={(gate) => onSelectGate?.(gate)}
          />

          <CrowdFlowOverlay
            visible={showCrowdOverlay && interactionMode !== 'spectator_view'}
            zones={crowdZones}
            selectedZoneCode={selectedCrowdZoneCode}
            evacuationRoutePoints={evacuationRoutePoints}
            isSimulatedEvacuation={isSimulatedEvacuation}
            intelligenceLayers={intelligenceLayers}
            intelligenceMarkers={intelligenceMarkers}
            onSelectZone={onSelectCrowdZone}
          />

          <FanOverlayLayer
            visible={showFanOverlay && interactionMode !== 'spectator_view'}
            facilities={fanOverlayFacilities}
            meetingPoints={fanOverlayMeetingPoints}
            onSelectFacility={onSelectFanFacility}
            onSelectMeetingPoint={onSelectFanMeetingPoint}
          />

          <LodMonitor
            lodMode={lodMode}
            onTierChange={setAutoLodTier}
            onQuadrantLodsChange={setAutoQuadrantLods}
          />

          <DemandSceneInvalidator
            trigger={`${cameraPresetId}:${cameraToken}:${interactionMode}:${isTransitioning}:${isSeatLocked}:${lightingMode}:${effectiveLod}:${effectiveQuadrantLods.E}${effectiveQuadrantLods.S}${effectiveQuadrantLods.W}${effectiveQuadrantLods.N}:${selectedZoneId}:${selectedSectorId}:${selectedSeat?.seatId}:${hoveredSeat?.seatId}:${showGateAndSectionOverlay}:${showCrowdOverlay}:${crowdZones.length}:${selectedCrowdZoneCode ?? ''}:${evacuationRoutePoints.length}:${gateMarkers.length}:${selectedGateCode}:${selectedSectionOverlay?.sectionCode}:${highlightedSeatWorldPos?.join(',') ?? ''}:${layers.playingField}${layers.lowerBowlAndSuites}${layers.upperBowlAndFascia}${layers.yColumnsAndFacade}${layers.ptfeRoofAndLedRing}${layers.concourseAndAmenities}${layers.podiumAndCampus}`}
          />

          <SmoothCameraController
            transitionRef={transitionRef}
            flyRef={flyRef}
            cameraRef={cameraRef}
            controlsRef={controlsRef}
            interactionMode={interactionMode}
            spectatorRig={spectatorRig}
            presetMinDistance={activePreset.minDistance}
            presetMaxDistance={activePreset.maxDistance}
            onSeatArrival={() => setIsSeatLocked(true)}
            onTransitionStateChange={setIsTransitioning}
          />

          {(() => {
            const seatClampActive =
              interactionMode === 'spectator_view' && isSeatLocked && !isTransitioning;
            const relaxBounds = isTransitioning || interactionMode === 'spectator_view';
            return (
              <OrbitControls
                ref={controlsRef}
                makeDefault
                enableDamping
                dampingFactor={0.07}
                enablePan={!seatClampActive && !isTransitioning}
                enableZoom={!seatClampActive && !isTransitioning}
                minDistance={seatClampActive ? 0.08 : relaxBounds ? 0.08 : activePreset.minDistance}
                maxDistance={
                  seatClampActive
                    ? 0.08
                    : relaxBounds
                      ? TRANSITION_MAX_DISTANCE_METERS
                      : activePreset.maxDistance
                }
                minPolarAngle={seatClampActive ? Math.PI * 0.28 : 0.05}
                maxPolarAngle={
                  seatClampActive
                    ? Math.PI * 0.72
                    : relaxBounds
                      ? Math.PI * 0.72
                      : Math.PI * 0.495
                }
                onStart={() => {
                  transitionRef.current.active = false;
                  transitionRef.current.needsStartCapture = false;
                  if (flyRef.current) {
                    flyRef.current.active = false;
                    flyRef.current = null;
                  }
                  setIsTransitioning(false);
                  setIsOrbitDragging(true);
                }}
                onEnd={() => {
                  setIsOrbitDragging(false);
                }}
              />
            );
          })()}
        </Canvas>
      </div>
    </SceneErrorBoundary>
  );
}

const NmsArchitectScene = memo(NmsArchitectSceneComponent);
export default NmsArchitectScene;
