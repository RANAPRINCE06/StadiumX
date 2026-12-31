import {
  Component,
  memo,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
  type MutableRefObject,
  type ReactNode,
} from 'react';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { Environment, Lightformer, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { AlertTriangle, RotateCcw } from 'lucide-react';
// READ-ONLY reuse of NMS v2 benchmark chair geometry & LOD hysteresis (ZERO edits to NMS v2)
import { buildSpectatorChairShellGeometry } from '@/features/nms-architect-twin/components/SeatingBowl';
import {
  resolveLodFromDistance,
  type NmsLodTier,
} from '@/features/nms-architect-twin/utils/lodUtils';
import type { StadiumArchitecturalSpec } from '../registry/stadiumRegistryTypes';
import { buildTerracedStandArcGeometry } from '../geometry/multiStadiumGeometry';
import {
  buildInner30YardCircleGeometry,
  createSkyDomeMaterial,
} from '../geometry/cinematicStadiumGeometry';
import {
  buildCanopyArcTubeGeometry,
  buildLatticeMastGeometry,
  buildLayeredDhauladharRangeGeometries,
  buildRoofUndersideTrussGeometry,
  buildScallopedVenueCanopyGeometry,
  buildStandAisleLinesGeometry,
  type VenueRoofProfile,
} from '../geometry/fourVenueArchitecture';
import { createCinematicStadiumTextures } from '../materials/cinematicTextures';
import {
  pickSharedSeatByInstanceId,
  type SharedSeatRecord,
} from '../seating/sharedSeatEngine';
import type { MultiStadiumCameraPreset } from '../camera/stadiumCameraPresets';
import type { StadiumSpectatorCameraRig } from '../seat-view/viewFromSeatEngine';
import {
  createCameraFlyToState,
  prefersReducedMotion,
  resolveControlsBounds,
  sampleCameraFlyTo,
  SEAT_MAX_DISTANCE_METERS,
  SEAT_MAX_POLAR_ANGLE_RAD,
  SEAT_MIN_DISTANCE_METERS,
  TRANSITION_MAX_DISTANCE_METERS,
  type CameraFlyToState,
  type CameraTransitionKind,
} from '../camera/flyToTransition';

interface SceneErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class VenueSceneErrorBoundary extends Component<
  { onReset?: () => void; children: ReactNode },
  SceneErrorBoundaryState
> {
  state: SceneErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): SceneErrorBoundaryState {
    return { hasError: true, message: error.message || 'WebGL initialization failed.' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="h-[82vh] min-h-[600px] w-full rounded-2xl border border-[#F43F5E]/40 bg-[#05080F] p-6 flex flex-col items-center justify-center text-center space-y-3"
        >
          <AlertTriangle className="w-7 h-7 text-[#F43F5E]" aria-hidden="true" />
          <p className="text-sm font-semibold text-white">3D Venue Viewport Unavailable</p>
          <p className="text-xs text-text-secondary max-w-md">{this.state.message}</p>
          <button
            type="button"
            onClick={() => {
              this.setState({ hasError: false, message: '' });
              this.props.onReset?.();
            }}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#10B981] text-[#03140D] px-4 py-1.5 text-xs font-semibold cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            Retry
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

interface CameraGoal {
  active: boolean;
  position: THREE.Vector3;
  target: THREE.Vector3;
  fov: number;
  kind: CameraTransitionKind;
  isIntro?: boolean;
  /** True once a new goal has been queued and needs start pose captured on next frame */
  needsStartCapture?: boolean;
}

interface SavedOrbitPose {
  position: THREE.Vector3;
  target: THREE.Vector3;
  fov: number;
  presetId: string;
}

function SmoothVenueCamera({
  goalRef,
  flyRef,
  cameraRef,
  controlsRef,
  initialTarget,
  inSeatView,
  onIntroFinished,
  onSeatArrival,
  onTransitionStateChange,
}: {
  goalRef: MutableRefObject<CameraGoal>;
  flyRef: MutableRefObject<CameraFlyToState | null>;
  cameraRef: MutableRefObject<THREE.PerspectiveCamera | null>;
  controlsRef: MutableRefObject<ComponentRef<typeof OrbitControls> | null>;
  initialTarget: readonly [number, number, number];
  inSeatView: boolean;
  onIntroFinished?: () => void;
  onSeatArrival?: () => void;
  onTransitionStateChange?: (transitioning: boolean) => void;
}) {
  const invalidate = useThree((s) => s.invalidate);
  const initializedRef = useRef(false);
  const scratchPosRef = useRef(new THREE.Vector3());
  const scratchTargetRef = useRef(new THREE.Vector3());

  useEffect(() => {
    const ctrl = controlsRef.current;
    if (!initializedRef.current && ctrl) {
      ctrl.target.set(initialTarget[0], initialTarget[1], initialTarget[2]);
      ctrl.update();
      initializedRef.current = true;
    }
  }, [controlsRef, initialTarget]);

  useFrame((_, delta) => {
    const goal = goalRef.current;
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!ctrl || !cam) return;

    if (!initializedRef.current) {
      ctrl.target.set(initialTarget[0], initialTarget[1], initialTarget[2]);
      ctrl.update();
      initializedRef.current = true;
    }

    // Lazily capture the user's live camera position & target when a new goal starts
    if (goal.active && goal.needsStartCapture) {
      goal.needsStartCapture = false;
      const reduced = prefersReducedMotion();
      flyRef.current = createCameraFlyToState({
        kind: goal.kind,
        startPos: cam.position,
        startTarget: ctrl.target,
        startFov: cam.fov,
        endPos: goal.position,
        endTarget: goal.target,
        endFov: goal.fov,
        reducedMotion: reduced,
      });

      // Immediately relax OrbitControls bounds before calling update() so nothing clamps mid-flight
      ctrl.minDistance = SEAT_MIN_DISTANCE_METERS;
      ctrl.maxDistance = TRANSITION_MAX_DISTANCE_METERS;
      ctrl.maxPolarAngle = SEAT_MAX_POLAR_ANGLE_RAD;
      onTransitionStateChange?.(!reduced);
    }

    const fly = flyRef.current;
    if (!goal.active || !fly || !fly.active) return;

    // Clamp delta to avoid giant skips if the browser tab was backgrounded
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

    // Keep bounds relaxed while flying; engage seat head-look clamp ONLY on arrival (t >= 1)
    if (!sample.done) {
      ctrl.minDistance = SEAT_MIN_DISTANCE_METERS;
      ctrl.maxDistance = TRANSITION_MAX_DISTANCE_METERS;
      ctrl.maxPolarAngle = SEAT_MAX_POLAR_ANGLE_RAD;
      ctrl.update();
      invalidate();
      return;
    }

    // Clean arrival snap
    cam.position.copy(fly.endPos);
    ctrl.target.copy(fly.endTarget);
    cam.fov = fly.endFov;
    cam.updateProjectionMatrix();

    const arrivedAtSeat =
      inSeatView && (fly.kind === 'enter_seat' || fly.kind === 'switch_seat');
    if (arrivedAtSeat) {
      ctrl.minDistance = SEAT_MIN_DISTANCE_METERS;
      ctrl.maxDistance = SEAT_MAX_DISTANCE_METERS;
      ctrl.maxPolarAngle = SEAT_MAX_POLAR_ANGLE_RAD;
    } else {
      const orbitBounds = resolveControlsBounds({
        inSeatView: false,
        isTransitioning: false,
        seatLocked: false,
      });
      ctrl.minDistance = orbitBounds.minDistance;
      ctrl.maxDistance = orbitBounds.maxDistance;
      ctrl.maxPolarAngle = orbitBounds.maxPolarAngle;
    }

    ctrl.update();
    const wasIntro = Boolean(goal.isIntro);
    goal.active = false;
    goal.isIntro = false;
    fly.active = false;
    flyRef.current = null;
    onTransitionStateChange?.(false);
    if (arrivedAtSeat) {
      onSeatArrival?.();
    }
    if (wasIntro) onIntroFinished?.();
    invalidate();
  });
  return null;
}

function VenueLodMonitor({
  onTierChange,
}: {
  onTierChange: (tier: NmsLodTier) => void;
}) {
  const lastTierRef = useRef<NmsLodTier>(2);
  const lastPosRef = useRef(new THREE.Vector3(Infinity, Infinity, Infinity));

  useFrame(({ camera }) => {
    if (camera.position.distanceToSquared(lastPosRef.current) < 4) return;
    lastPosRef.current.copy(camera.position);
    const next = resolveLodFromDistance(camera.position.length(), lastTierRef.current);
    if (next !== lastTierRef.current) {
      lastTierRef.current = next;
      onTierChange(next);
    }
  });
  return null;
}

function DemandInvalidator({ trigger }: { trigger: string }) {
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    invalidate();
  }, [invalidate, trigger]);
  return null;
}

function AtmosphericSkyDome({ isNight }: { isNight: boolean }) {
  const material = useMemo(() => createSkyDomeMaterial(isNight), [isNight]);
  useEffect(() => () => material.dispose(), [material]);

  return (
    <mesh material={material}>
      <sphereGeometry args={[1350, 32, 20]} />
    </mesh>
  );
}

/**
 * Reuses NMS v2's contoured armless injection-molded chair shell geometry READ-ONLY
 * with dynamic 3-tier distance LOD (`LOD 1` ~124 tris / `LOD 2` ~54 tris / `LOD 3` 24 tris).
 *
 * CRITICAL THREE.JS RAYCASTING FIX:
 * - Calls `mesh.computeBoundingSphere()` and `mesh.computeBoundingBox()` after updating
 *   instance matrices so R3F's raycaster NEVER culls seats at radius 72–127 m!
 * - Uses `geometry={chairGeos[lodTier]}` instead of mutating `args`, preventing
 *   destructive GPU object recreation during LOD transitions.
 * - Uses `pointerDown` → `click` screen-space delta (`<= 6px`) instead of OrbitControls'
 *   `isDragging` flag, ensuring crisp seat selection without accidental rotation or missed clicks.
 */
function InstancedLodChairs({
  catalog,
  lodTier,
  selectedSeatA,
  selectedSeatB,
  pickingEnabled,
  onSelectSeat,
}: {
  catalog: readonly SharedSeatRecord[];
  lodTier: NmsLodTier;
  selectedSeatA: SharedSeatRecord | null;
  selectedSeatB: SharedSeatRecord | null;
  pickingEnabled: boolean;
  onSelectSeat: (seat: SharedSeatRecord) => void;
}) {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const pointerDownPos = useRef<{ x: number; y: number } | null>(null);

  const chairGeos = useMemo(
    () => ({
      1: buildSpectatorChairShellGeometry(1),
      2: buildSpectatorChairShellGeometry(2),
      3: buildSpectatorChairShellGeometry(3),
    }),
    [],
  );

  useEffect(() => {
    return () => {
      chairGeos[1].dispose();
      chairGeos[2].dispose();
      chairGeos[3].dispose();
    };
  }, [chairGeos]);

  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    const isDenseBowl = catalog.length > 20000;
    const baseScale = isDenseBowl ? 0.96 : 1.08;

    for (let i = 0; i < catalog.length; i++) {
      const seat = catalog[i];
      dummy.position.set(seat.worldPosition[0], seat.worldPosition[1], seat.worldPosition[2]);
      dummy.rotation.set(0, seat.rotY, 0);
      const isSelected =
        seat.seatId === selectedSeatA?.seatId || seat.seatId === selectedSeatB?.seatId;
      dummy.scale.setScalar(isSelected ? 1.55 : baseScale);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);

      if (seat.seatId === selectedSeatA?.seatId) {
        color.set('#38BDF8');
      } else if (seat.seatId === selectedSeatB?.seatId) {
        color.set('#F59E0B');
      } else {
        color.set(seat.colorHex);
      }
      mesh.setColorAt(i, color);
    }

    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    // CRITICAL: Recompute bounding volumes covering all seat instances (72–127 m)
    mesh.computeBoundingSphere();
    mesh.computeBoundingBox();
  }, [catalog, selectedSeatA, selectedSeatB]);

  // Keep 33,108-seat bowls smoothly at 60fps by capping max geometric detail to LOD 2
  const effectiveLod: NmsLodTier =
    catalog.length > 20000 && lodTier === 1 ? 2 : lodTier;

  useEffect(() => {
    return () => {
      if (typeof document !== 'undefined') {
        document.body.style.cursor = 'auto';
      }
    };
  }, []);

  useEffect(() => {
    if (!pickingEnabled && typeof document !== 'undefined') {
      document.body.style.cursor = 'auto';
    }
  }, [pickingEnabled]);

  const handlePointerDown = (e: ThreeEvent<PointerEvent>) => {
    pointerDownPos.current = { x: e.clientX, y: e.clientY };
  };

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    if (!pickingEnabled) return;
    if (pointerDownPos.current) {
      const dx = e.clientX - pointerDownPos.current.x;
      const dy = e.clientY - pointerDownPos.current.y;
      if (Math.hypot(dx, dy) > 6) return;
    }
    e.stopPropagation();
    const seat = pickSharedSeatByInstanceId(catalog, e.instanceId);
    if (seat) onSelectSeat(seat);
  };

  return (
    <group>
      <instancedMesh
        ref={meshRef}
        geometry={chairGeos[effectiveLod]}
        args={[undefined, undefined, catalog.length]}
        frustumCulled={false}
        onPointerDown={handlePointerDown}
        onClick={handleClick}
        onPointerOver={() => {
          if (pickingEnabled && typeof document !== 'undefined') {
            document.body.style.cursor = 'pointer';
          }
        }}
        onPointerOut={() => {
          if (typeof document !== 'undefined') {
            document.body.style.cursor = 'auto';
          }
        }}
      >
        <meshStandardMaterial roughness={0.42} metalness={0.08} />
      </instancedMesh>

      {/* Unmistakable Glowing Selected-Seat Beacon Markers */}
      {selectedSeatA && (
        <group
          position={[
            selectedSeatA.worldPosition[0],
            selectedSeatA.worldPosition[1] + 0.85,
            selectedSeatA.worldPosition[2],
          ]}
        >
          <mesh>
            <coneGeometry args={[0.72, 1.35, 8]} />
            <meshBasicMaterial color="#38BDF8" />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.78, 0]}>
            <ringGeometry args={[0.68, 1.05, 20]} />
            <meshBasicMaterial color="#38BDF8" side={THREE.DoubleSide} />
          </mesh>
        </group>
      )}
      {selectedSeatB && (
        <group
          position={[
            selectedSeatB.worldPosition[0],
            selectedSeatB.worldPosition[1] + 0.85,
            selectedSeatB.worldPosition[2],
          ]}
        >
          <mesh>
            <coneGeometry args={[0.72, 1.35, 8]} />
            <meshBasicMaterial color="#F59E0B" />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.78, 0]}>
            <ringGeometry args={[0.68, 1.05, 20]} />
            <meshBasicMaterial color="#F59E0B" side={THREE.DoubleSide} />
          </mesh>
        </group>
      )}
    </group>
  );
}

function StandFasciaSign({
  label,
  position,
  rotationY,
  width = 22,
  accentHex = '#0284C7',
}: {
  label: string;
  position: readonly [number, number, number];
  rotationY: number;
  width?: number;
  accentHex?: string;
}) {
  const texture = useMemo(() => {
    if (typeof document === 'undefined') return null;
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 96;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.fillStyle = '#0B1220';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = accentHex;
    ctx.fillRect(0, 0, canvas.width, 8);
    ctx.fillRect(0, canvas.height - 8, canvas.width, 8);

    ctx.font = 'bold 34px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#F8FAFC';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label.toUpperCase(), canvas.width / 2, canvas.height / 2 + 1);

    const tex = new THREE.CanvasTexture(canvas);
    tex.anisotropy = 4;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }, [accentHex, label]);

  useEffect(() => () => texture?.dispose(), [texture]);
  if (!texture) return null;

  return (
    <mesh position={[position[0], position[1], position[2]]} rotation={[0, rotationY, 0]}>
      <planeGeometry args={[width, 2.4]} />
      <meshBasicMaterial map={texture} side={THREE.DoubleSide} />
    </mesh>
  );
}

function WankhedeCantileverCables({
  spec,
}: {
  spec: StadiumArchitecturalSpec;
}) {
  const cableGeo = useMemo(() => {
    const pts: number[] = [];
    for (const stand of spec.stands) {
      if (!stand.hasRoofOverhang) continue;
      const sweep = stand.endAngleRad - stand.startAngleRad;
      const count = Math.max(4, Math.round((sweep / Math.PI) * 14));
      const mastR = stand.outerRadiusX + 5.2;
      const mastTopY = stand.topElevationY + 13.5;
      const innerR = stand.innerRadiusX - 2.0;
      const midR = (stand.innerRadiusX + stand.outerRadiusX) * 0.5;
      const canopyInnerY = stand.topElevationY + 6.2;
      const canopyMidY = stand.topElevationY + 5.2;

      for (let i = 0; i < count; i++) {
        const theta = stand.startAngleRad + ((i + 0.5) / count) * sweep;
        const cos = Math.cos(theta);
        const sin = Math.sin(theta) * spec.aspectZ;
        // Fore-stay tension cable from pylon top to inner PTFE ring
        pts.push(cos * mastR, mastTopY, sin * mastR, cos * innerR, canopyInnerY, sin * innerR);
        // Secondary mid-span stay cable supporting radial truss rib
        pts.push(cos * mastR, mastTopY, sin * mastR, cos * midR, canopyMidY, sin * midR);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    return geo;
  }, [spec]);

  useEffect(() => () => cableGeo.dispose(), [cableGeo]);

  return (
    <lineSegments geometry={cableGeo}>
      <lineBasicMaterial color="#CBD5E1" transparent opacity={0.62} />
    </lineSegments>
  );
}

export interface PriorityVenueSceneProps {
  spec: StadiumArchitecturalSpec;
  seatCatalog: readonly SharedSeatRecord[];
  activePreset: MultiStadiumCameraPreset;
  lightingMode: 'daylight' | 'night';
  pickingEnabled: boolean;
  selectedSeatA: SharedSeatRecord | null;
  selectedSeatB: SharedSeatRecord | null;
  spectatorRig: StadiumSpectatorCameraRig | null;
  inSeatView: boolean;
  introActive?: boolean;
  onIntroFinished?: () => void;
  onUserInteract?: () => void;
  onSelectSeat: (seat: SharedSeatRecord) => void;
  onResetScene?: () => void;
}

function PriorityVenueSceneComponent({
  spec,
  seatCatalog,
  activePreset,
  lightingMode,
  pickingEnabled,
  selectedSeatA,
  selectedSeatB,
  spectatorRig,
  inSeatView,
  introActive = false,
  onIntroFinished,
  onUserInteract,
  onSelectSeat,
  onResetScene,
}: PriorityVenueSceneProps) {
  const isNight = lightingMode === 'night';
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<ComponentRef<typeof OrbitControls> | null>(null);
  const flyRef = useRef<CameraFlyToState | null>(null);
  const savedOrbitPoseRef = useRef<SavedOrbitPose | null>(null);
  const wasInSeatViewRef = useRef<boolean>(false);
  const [lodTier, setLodTier] = useState<NmsLodTier>(2);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [isSeatLocked, setIsSeatLocked] = useState(false);

  const textures = useMemo(
    () =>
      createCinematicStadiumTextures({
        code: spec.code,
        name: spec.name,
        grassPrimaryColor: spec.grassPrimaryColor,
        grassStripeColor: spec.grassStripeColor,
        accentColor: spec.accentColor,
      }),
    [spec],
  );
  useEffect(() => () => textures.dispose(), [textures]);

  const initialIntroPos: [number, number, number] = useMemo(
    () => [
      activePreset.position[0] * 1.48,
      activePreset.position[1] * 1.38,
      activePreset.position[2] * 1.48,
    ],
    [activePreset.position],
  );

  // Track last intro flag separately so skipping/cancelling intro never snaps camera back
  const goalRef = useRef<CameraGoal>({
    active: introActive,
    isIntro: introActive,
    kind: introActive ? 'intro' : 'preset',
    needsStartCapture: introActive,
    position: new THREE.Vector3(...activePreset.position),
    target: new THREE.Vector3(...activePreset.target),
    fov: activePreset.fov,
  });

  const lastCameraIntentRef = useRef<string>(
    inSeatView && spectatorRig
      ? `seat:${spectatorRig.cameraPosition.join(',')}`
      : `preset:${activePreset.id}`,
  );

  useEffect(() => {
    if (!introActive && goalRef.current.isIntro) {
      goalRef.current.active = false;
      goalRef.current.isIntro = false;
      goalRef.current.needsStartCapture = false;
      if (flyRef.current?.kind === 'intro') {
        flyRef.current.active = false;
        flyRef.current = null;
        setIsTransitioning(false);
      }
    }
  }, [introActive]);

  useEffect(() => {
    if (inSeatView && spectatorRig) {
      const seatKey = `seat:${spectatorRig.cameraPosition.join(',')}`;
      const wasInSeat = wasInSeatViewRef.current;

      // Save the user's current orbit pose right before entering seat view so Exit flies back
      if (!wasInSeat && cameraRef.current && controlsRef.current) {
        savedOrbitPoseRef.current = {
          position: cameraRef.current.position.clone(),
          target: controlsRef.current.target.clone(),
          fov: cameraRef.current.fov,
          presetId: activePreset.id,
        };
      }

      wasInSeatViewRef.current = true;
      lastCameraIntentRef.current = seatKey;

      // Place OrbitControls target 0.18 m IN FRONT of eye along gaze toward pitch so
      // maxDistance (0.35 m) keeps the camera anchored at the seat instead of clamping
      // it onto the pitch center (73–107 m away) — engaged ONLY after arrival (t >= 1).
      const eyePos = new THREE.Vector3(...spectatorRig.cameraPosition);
      const gazeDir = new THREE.Vector3(...spectatorRig.lookTarget)
        .sub(eyePos)
        .normalize();
      const headLookTarget = eyePos.clone().addScaledVector(gazeDir, 0.18);

      setIsSeatLocked(false);
      setIsTransitioning(true);
      goalRef.current = {
        active: true,
        isIntro: false,
        kind: wasInSeat ? 'switch_seat' : 'enter_seat',
        needsStartCapture: true,
        position: eyePos,
        target: headLookTarget,
        fov: spectatorRig.fov,
      };
      return;
    }

    const exitingSeatView = wasInSeatViewRef.current;
    wasInSeatViewRef.current = false;
    setIsSeatLocked(false);

    const presetKey = `preset:${activePreset.id}`;
    // Skip re-arming preset lerp if only introActive changed while already on this preset
    if (!exitingSeatView && lastCameraIntentRef.current === presetKey && !goalRef.current.isIntro) {
      return;
    }
    lastCameraIntentRef.current = presetKey;

    const saved = savedOrbitPoseRef.current;
    const returnToSavedPose =
      exitingSeatView && saved && saved.presetId === activePreset.id;

    if (exitingSeatView && !returnToSavedPose) {
      savedOrbitPoseRef.current = null;
    }

    setIsTransitioning(true);
    goalRef.current = {
      active: true,
      isIntro: false,
      kind: exitingSeatView ? 'exit_seat' : 'preset',
      needsStartCapture: true,
      position: returnToSavedPose
        ? saved.position.clone()
        : new THREE.Vector3(...activePreset.position),
      target: returnToSavedPose
        ? saved.target.clone()
        : new THREE.Vector3(...activePreset.target),
      fov: returnToSavedPose ? saved.fov : activePreset.fov,
    };
  }, [activePreset, inSeatView, spectatorRig]);

  const maxOuter = useMemo(
    () => Math.max(...spec.stands.map((s) => s.outerRadiusX)),
    [spec.stands],
  );

  const roofProfile: VenueRoofProfile =
    spec.roofStyle === 'ptfe_canopy' ? 'cantilever_steel' : spec.roofStyle;

  const geos = useMemo(() => {
    const fieldGeo = new THREE.CircleGeometry(1, 96);
    fieldGeo.rotateX(-Math.PI / 2);
    fieldGeo.scale(spec.fieldRadiusX, 1, spec.fieldRadiusZ);

    const innerCircleGeo = buildInner30YardCircleGeometry(20.12);

    // Open-center perimeter concrete podium ring (never obstructs pitch or lower bowl)
    const podiumShape = new THREE.Shape();
    podiumShape.absellipse(0, 0, maxOuter + 24, (maxOuter + 24) * spec.aspectZ, 0, Math.PI * 2, false, 0);
    const podiumHole = new THREE.Path();
    podiumHole.absellipse(0, 0, maxOuter - 4, (maxOuter - 4) * spec.aspectZ, 0, Math.PI * 2, true, 0);
    podiumShape.holes.push(podiumHole);
    const podiumGeo = new THREE.ShapeGeometry(podiumShape, 96);
    podiumGeo.rotateX(-Math.PI / 2);

    const ropePts: THREE.Vector3[] = [];
    const ledPts: THREE.Vector3[] = [];
    const ledRX = spec.boundaryRopeRadiusX + 3.2;
    const ledRZ = spec.boundaryRopeRadiusZ + 3.2;
    for (let i = 0; i <= 96; i++) {
      const a = (i / 96) * Math.PI * 2;
      ropePts.push(
        new THREE.Vector3(
          Math.cos(a) * spec.boundaryRopeRadiusX,
          0.16,
          Math.sin(a) * spec.boundaryRopeRadiusZ,
        ),
      );
      ledPts.push(new THREE.Vector3(Math.cos(a) * ledRX, 0.72, Math.sin(a) * ledRZ));
    }
    const ropeGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ropePts, true), 96, 0.22, 8, true);
    const ledGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ledPts, true), 96, 0.52, 6, true);

    const standGeos = spec.stands.map((s) => {
      const bays = Math.max(4, Math.round(((s.endAngleRad - s.startAngleRad) / Math.PI) * 14));
      const innerY =
        spec.roofStyle === 'tibetan_sloping' ? s.topElevationY + 2.4 : s.topElevationY + 6.2;
      const outerY =
        spec.roofStyle === 'tibetan_sloping' ? s.topElevationY + 8.6 : s.topElevationY + 4.4;
      const canopyInnerR = s.innerRadiusX - 2.4;
      const canopyOuterR = s.outerRadiusX + 4.4;

      return {
        stand: s,
        bowlGeo: buildTerracedStandArcGeometry({
          innerRadiusX: s.innerRadiusX,
          outerRadiusX: s.outerRadiusX,
          aspectZ: spec.aspectZ,
          startAngleRad: s.startAngleRad,
          endAngleRad: s.endAngleRad,
          baseY: s.baseElevationY,
          topY: s.topElevationY,
          steps: Math.max(8, Math.min(18, s.rows)),
          angularSegs: 36,
        }),
        aisleGeo: buildStandAisleLinesGeometry(s, spec.aspectZ, s.endAngleRad - s.startAngleRad > 1.2 ? 5 : 3),
        canopyGeo: s.hasRoofOverhang
          ? buildScallopedVenueCanopyGeometry({
              innerRadiusX: canopyInnerR,
              outerRadiusX: canopyOuterR,
              aspectZ: spec.aspectZ,
              startAngleRad: s.startAngleRad - 0.025,
              endAngleRad: s.endAngleRad + 0.025,
              innerY,
              outerY,
              roofStyle: roofProfile,
              bays,
            })
          : null,
        trussGeo: s.hasRoofOverhang
          ? buildRoofUndersideTrussGeometry({
              innerRadiusX: canopyInnerR + 0.5,
              outerRadiusX: canopyOuterR - 0.5,
              aspectZ: spec.aspectZ,
              startAngleRad: s.startAngleRad,
              endAngleRad: s.endAngleRad,
              innerY: innerY - 0.2,
              outerY: outerY - 0.2,
              bays: Math.max(4, Math.round(bays * 0.65)),
            })
          : null,
        innerRingTube: s.hasRoofOverhang
          ? buildCanopyArcTubeGeometry({
              radiusX: canopyInnerR,
              aspectZ: spec.aspectZ,
              startAngleRad: s.startAngleRad - 0.02,
              endAngleRad: s.endAngleRad + 0.02,
              y: innerY,
              tubeRadius: 0.36,
            })
          : null,
        outerRingTube: s.hasRoofOverhang
          ? buildCanopyArcTubeGeometry({
              radiusX: canopyOuterR,
              aspectZ: spec.aspectZ,
              startAngleRad: s.startAngleRad - 0.02,
              endAngleRad: s.endAngleRad + 0.02,
              y: outerY,
              tubeRadius: 0.52,
            })
          : null,
      };
    });

    const mastHeight =
      spec.floodlightStyle === 'tall_mast' ? 68 : spec.floodlightStyle === 'angled_mast' ? 56 : 48;
    const latticeMastGeo = buildLatticeMastGeometry(5.6, 2.2, mastHeight, 10);

    const dhauladharBands =
      spec.environmentStyle === 'himalayan_dhauladhar'
        ? buildLayeredDhauladharRangeGeometries()
        : null;

    return {
      fieldGeo,
      innerCircleGeo,
      podiumGeo,
      ropeGeo,
      ledGeo,
      standGeos,
      latticeMastGeo,
      mastHeight,
      dhauladharBands,
    };
  }, [maxOuter, roofProfile, spec]);

  useEffect(() => {
    return () => {
      geos.fieldGeo.dispose();
      geos.innerCircleGeo.dispose();
      geos.podiumGeo.dispose();
      geos.ropeGeo.dispose();
      geos.ledGeo.dispose();
      geos.latticeMastGeo.dispose();
      geos.standGeos.forEach((sg) => {
        sg.bowlGeo.dispose();
        sg.aisleGeo.dispose();
        sg.canopyGeo?.dispose();
        sg.trussGeo?.dispose();
        sg.innerRingTube?.dispose();
        sg.outerRingTube?.dispose();
      });
      geos.dhauladharBands?.nearFoothills.dispose();
      geos.dhauladharBands?.midRidges.dispose();
      geos.dhauladharBands?.farSnowPeaks.dispose();
    };
  }, [geos]);

  const standDetails = useMemo(() => {
    return spec.stands.map((s) => {
      const sweep = s.endAngleRad - s.startAngleRad;
      const colCount = Math.max(5, Math.round((sweep / Math.PI) * 12));
      const columns = Array.from({ length: colCount }, (_, idx) => {
        const theta = s.startAngleRad + (idx / Math.max(1, colCount - 1)) * sweep;
        return {
          theta,
          x: Math.cos(theta) * (s.outerRadiusX + 1.5),
          z: Math.sin(theta) * (s.outerRadiusX + 1.5) * spec.aspectZ,
          h: s.topElevationY + (s.hasRoofOverhang ? 4.6 : 0.8),
        };
      });
      const midTheta = (s.startAngleRad + s.endAngleRad) * 0.5;
      const vomCount = sweep > 0.75 ? 4 : 2;
      const vomitories = Array.from({ length: vomCount }, (_, idx) => {
        const frac = (idx + 1) / (vomCount + 1);
        const theta = s.startAngleRad + sweep * frac;
        const r = s.innerRadiusX + (s.outerRadiusX - s.innerRadiusX) * 0.35;
        return {
          theta,
          x: Math.cos(theta) * r,
          z: Math.sin(theta) * r * spec.aspectZ,
          y: s.baseElevationY + (s.topElevationY - s.baseElevationY) * 0.35 + 1.6,
        };
      });
      // Corporate / VIP Hospitality glass box bays on pavilions and upper stands
      const boxCount = s.isPavilion || s.tier >= 2 ? Math.max(4, Math.round((sweep / Math.PI) * 14)) : 0;
      const hospitalityBoxes = Array.from({ length: boxCount }, (_, idx) => {
        const theta = s.startAngleRad + ((idx + 0.5) / boxCount) * sweep;
        const r = s.innerRadiusX + (s.outerRadiusX - s.innerRadiusX) * 0.92;
        return {
          theta,
          x: Math.cos(theta) * r,
          z: Math.sin(theta) * r * spec.aspectZ,
          y: s.topElevationY + 1.35,
        };
      });
      return { standId: s.id, columns, vomitories, hospitalityBoxes, midTheta, stand: s };
    });
  }, [spec]);

  const towers = useMemo(() => {
    const count = spec.floodlightTowerCount;
    const baseRadius = maxOuter + 14;
    return Array.from({ length: count }, (_, idx) => {
      const theta = (idx / count) * Math.PI * 2 + Math.PI / count;
      return {
        idx,
        x: Math.cos(theta) * baseRadius,
        z: Math.sin(theta) * baseRadius * spec.aspectZ,
        theta,
      };
    });
  }, [maxOuter, spec.aspectZ, spec.floodlightTowerCount]);

  // 4 Panoramic vertical staircase / elevator core towers & 4 cardinal gate portals
  const perimeterCores = useMemo(() => {
    return [0, 1, 2, 3].map((i) => {
      const theta = i * (Math.PI / 2) + Math.PI / 4;
      const r = maxOuter + 9.5;
      return {
        i,
        theta,
        x: Math.cos(theta) * r,
        z: Math.sin(theta) * r * spec.aspectZ,
        gateR: maxOuter + 18,
      };
    });
  }, [maxOuter, spec.aspectZ]);

  const trees = useMemo(() => {
    if (
      spec.environmentStyle !== 'garden_city_trees' &&
      spec.environmentStyle !== 'himalayan_dhauladhar' &&
      spec.environmentStyle !== 'historic_park'
    ) {
      return [];
    }
    const baseR = maxOuter + 32;
    const count =
      spec.environmentStyle === 'himalayan_dhauladhar'
        ? 48
        : spec.environmentStyle === 'garden_city_trees'
          ? 42
          : 28;
    return Array.from({ length: count }, (_, i) => {
      const a = (i / count) * Math.PI * 2;
      const rJitter = (i % 3) * 12;
      const h =
        spec.environmentStyle === 'himalayan_dhauladhar'
          ? 16 + (i % 4) * 3.5
          : 11 + (i % 3) * 3.0;
      return {
        i,
        x: Math.cos(a) * (baseR + rJitter),
        z: Math.sin(a) * (baseR + rJitter) * spec.aspectZ,
        h,
      };
    });
  }, [maxOuter, spec.aspectZ, spec.environmentStyle]);

  const coastalUrbanBlocks = useMemo(() => {
    if (spec.environmentStyle !== 'urban_coastal') return [];
    const baseR = maxOuter + 46;
    return Array.from({ length: 16 }, (_, i) => {
      const a = -0.35 + (i / 15) * Math.PI * 1.15;
      const h = 18 + (i % 5) * 9;
      return {
        i,
        x: Math.cos(a) * (baseR + (i % 2) * 18),
        z: Math.sin(a) * (baseR + (i % 2) * 18),
        w: 18 + (i % 3) * 6,
        d: 16 + (i % 2) * 7,
        h,
      };
    });
  }, [maxOuter, spec.environmentStyle]);

  const controlsBounds = resolveControlsBounds({
    inSeatView,
    isTransitioning,
    seatLocked: isSeatLocked,
  });

  const invalidationKey = `${spec.venueId}-${activePreset.id}-${lightingMode}-${lodTier}-${inSeatView}-${isTransitioning}-${isSeatLocked}-${introActive}-${selectedSeatA?.seatId ?? ''}-${selectedSeatB?.seatId ?? ''}`;
  const scoreboardRadius = maxOuter - 12;

  return (
    <VenueSceneErrorBoundary onReset={onResetScene}>
      <div className="relative h-[82vh] min-h-[600px] w-full overflow-hidden rounded-2xl border border-white/10 bg-[#04070D]">
        <Canvas
          shadows
          frameloop="demand"
          dpr={[1, 1.75]}
          camera={{
            position: introActive ? initialIntroPos : [...activePreset.position],
            fov: activePreset.fov,
            near: 0.35,
            far: 2000,
          }}
          gl={{
            antialias: true,
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: isNight ? 1.18 : 1.04,
          }}
          onCreated={({ camera }) => {
            cameraRef.current = camera as THREE.PerspectiveCamera;
          }}
        >
          <AtmosphericSkyDome isNight={isNight} />
          <fog attach="fog" args={[isNight ? '#0B1528' : '#BBD4EA', 340, 1280]} />

          <ambientLight intensity={isNight ? 0.24 : 0.62} />
          <hemisphereLight
            args={[
              isNight ? '#1E3A5F' : '#DCEEFF',
              isNight ? '#0A1914' : '#325236',
              isNight ? 0.45 : 0.65,
            ]}
          />
          <directionalLight
            position={isNight ? [120, 180, 90] : [185, 225, 130]}
            intensity={isNight ? 0.62 : 1.85}
            color={isNight ? '#B8D4FF' : '#FFF4E0'}
            castShadow
            shadow-mapSize={[1024, 1024]}
            shadow-camera-left={-195}
            shadow-camera-right={195}
            shadow-camera-top={195}
            shadow-camera-bottom={-195}
            shadow-bias={-0.0004}
          />
          {isNight && (
            <pointLight position={[0, 62, 0]} intensity={3.4} distance={360} decay={1.2} color="#EAF4FF" />
          )}

          <Environment resolution={128} frames={1}>
            <Lightformer
              form="ring"
              intensity={isNight ? 0.7 : 1.5}
              position={[0, 120, 0]}
              scale={180}
              rotation={[Math.PI / 2, 0, 0]}
              color={isNight ? '#93C5FD' : '#FFF8EB'}
            />
          </Environment>

          <DemandInvalidator trigger={invalidationKey} />
          <VenueLodMonitor onTierChange={setLodTier} />
          <SmoothVenueCamera
            goalRef={goalRef}
            flyRef={flyRef}
            cameraRef={cameraRef}
            controlsRef={controlsRef}
            initialTarget={activePreset.target}
            inSeatView={inSeatView}
            onIntroFinished={onIntroFinished}
            onSeatArrival={() => setIsSeatLocked(true)}
            onTransitionStateChange={setIsTransitioning}
          />

          <OrbitControls
            ref={controlsRef}
            makeDefault
            enableDamping
            dampingFactor={0.075}
            minDistance={controlsBounds.minDistance}
            maxDistance={controlsBounds.maxDistance}
            maxPolarAngle={controlsBounds.maxPolarAngle}
            onStart={() => {
              goalRef.current.active = false;
              goalRef.current.isIntro = false;
              goalRef.current.needsStartCapture = false;
              if (flyRef.current) {
                flyRef.current.active = false;
                flyRef.current = null;
              }
              setIsTransitioning(false);
              onUserInteract?.();
            }}
          />

          {/* Ground terrain plane */}
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.25, 0]} receiveShadow>
            <planeGeometry args={[2000, 2000]} />
            <meshStandardMaterial
              color={
                spec.environmentStyle === 'himalayan_dhauladhar'
                  ? isNight ? '#0D1E16' : '#264F34'
                  : spec.environmentStyle === 'urban_coastal'
                    ? isNight ? '#081320' : '#22313F'
                    : isNight ? '#091219' : '#1F3128'
              }
              roughness={0.95}
            />
          </mesh>

          {/* Open-center perimeter concourse podium ring */}
          <mesh geometry={geos.podiumGeo} position={[0, 0.06, 0]} receiveShadow>
            <meshStandardMaterial
              map={textures.concreteArchitectural ?? undefined}
              color={isNight ? '#334155' : '#CBD5E1'}
              roughness={0.86}
            />
          </mesh>

          {/* Arabian Sea horizon shimmer strictly for Wankhede Mumbai */}
          {spec.environmentStyle === 'urban_coastal' && (
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-420, -0.18, 0]}>
              <planeGeometry args={[520, 1400]} />
              <meshStandardMaterial
                color={isNight ? '#071B33' : '#134E78'}
                roughness={0.25}
                metalness={0.55}
              />
            </mesh>
          )}

          {/* Mowed striped cricket outfield oval */}
          <mesh geometry={geos.fieldGeo} receiveShadow position={[0, 0.02, 0]}>
            <meshStandardMaterial
              map={textures.mowedOutfield ?? undefined}
              color={isNight ? '#B8D4B8' : '#FFFFFF'}
              roughness={0.86}
              metalness={0.02}
            />
          </mesh>

          {/* 30-yard fielding inner circle */}
          <lineLoop geometry={geos.innerCircleGeo}>
            <lineBasicMaterial color="#FFFFFF" transparent opacity={0.78} />
          </lineLoop>

          {/* Match boundary rope & LED ribbon */}
          <mesh geometry={geos.ropeGeo}>
            <meshStandardMaterial color="#FFFFFF" roughness={0.4} />
          </mesh>
          <mesh geometry={geos.ledGeo}>
            <meshStandardMaterial
              map={textures.ledRibbon ?? undefined}
              color={isNight ? '#FFFFFF' : '#CBD5E1'}
              emissive={spec.accentColor}
              emissiveIntensity={isNight ? 0.95 : 0.25}
              roughness={0.3}
            />
          </mesh>

          {/* Rolled clay 22-yard cricket pitch strip, crisp white creases & 3D stumps + bails */}
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.05, 0]} receiveShadow>
            <planeGeometry args={[3.15, 22.56]} />
            <meshStandardMaterial
              map={textures.pitchClay ?? undefined}
              color={isNight ? '#E8DEC9' : '#FFFFFF'}
              roughness={0.9}
            />
          </mesh>
          {[-10.06, 10.06].map((zEnd, eIdx) => {
            const creaseSign = zEnd < 0 ? 1 : -1;
            return (
              <group key={`wk-${eIdx}`} position={[0, 0.05, zEnd]}>
                {/* Popping crease (1.22 m in front of stumps) */}
                <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.015, creaseSign * 1.22]}>
                  <planeGeometry args={[3.66, 0.075]} />
                  <meshBasicMaterial color="#FFFFFF" />
                </mesh>
                {/* Bowling crease & return creases */}
                <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.015, 0]}>
                  <planeGeometry args={[2.64, 0.06]} />
                  <meshBasicMaterial color="#FFFFFF" />
                </mesh>
                {[-1.32, 1.32].map((rx, rIdx) => (
                  <mesh
                    key={rIdx}
                    rotation={[-Math.PI / 2, 0, 0]}
                    position={[rx, 0.015, creaseSign * 0.6]}
                  >
                    <planeGeometry args={[0.06, 2.44]} />
                    <meshBasicMaterial color="#FFFFFF" />
                  </mesh>
                ))}
                {[-0.114, 0, 0.114].map((sx, sIdx) => (
                  <mesh key={sIdx} position={[sx, 0.36, 0]} castShadow>
                    <cylinderGeometry args={[0.022, 0.022, 0.72, 6]} />
                    <meshStandardMaterial color="#E7D3AE" roughness={0.62} />
                  </mesh>
                ))}
                <mesh position={[0, 0.73, 0]}>
                  <boxGeometry args={[0.25, 0.025, 0.025]} />
                  <meshStandardMaterial color="#F3E5C8" />
                </mesh>
              </group>
            );
          })}

          {/* North & South dual-post white sightscreens */}
          {[-spec.boundaryRopeRadiusZ - 2.4, spec.boundaryRopeRadiusZ + 2.4].map((sz, idx) => (
            <group key={`sight-${idx}`} position={[0, 0, sz]}>
              <mesh position={[0, 3.6, 0]} castShadow>
                <boxGeometry args={[16.5, 5.8, 0.35]} />
                <meshStandardMaterial color="#F8FAFC" roughness={0.55} />
              </mesh>
              <mesh position={[-8.1, 2.2, 0]}>
                <cylinderGeometry args={[0.22, 0.22, 4.4, 8]} />
                <meshStandardMaterial color="#334155" metalness={0.7} />
              </mesh>
              <mesh position={[8.1, 2.2, 0]}>
                <cylinderGeometry args={[0.22, 0.22, 4.4, 8]} />
                <meshStandardMaterial color="#334155" metalness={0.7} />
              </mesh>
            </group>
          ))}

          {/* Twin Team Dugouts behind boundary rope */}
          {[-14, 14].map((dx, dIdx) => (
            <group key={`dugout-${dIdx}`} position={[dx, 0.02, -spec.boundaryRopeRadiusZ - 4.2]}>
              <mesh position={[0, 1.15, 0]} castShadow>
                <boxGeometry args={[10.5, 2.3, 2.8]} />
                <meshStandardMaterial color="#0F172A" roughness={0.5} metalness={0.45} />
              </mesh>
              <mesh position={[0, 2.38, -0.3]}>
                <boxGeometry args={[11.2, 0.2, 3.4]} />
                <meshStandardMaterial color="#E2E8F0" roughness={0.35} metalness={0.55} />
              </mesh>
              <mesh position={[0, 1.1, 1.42]}>
                <planeGeometry args={[9.4, 1.7]} />
                <meshStandardMaterial color={spec.accentColor} roughness={0.3} />
              </mesh>
            </group>
          ))}

          {/* Giant Stadium LED Scoreboard (Dual replay scoreboards for Wankhede) */}
          <group position={[0, 26, scoreboardRadius * spec.aspectZ]}>
            <mesh castShadow>
              <boxGeometry args={[28, 12.5, 1.4]} />
              <meshStandardMaterial color="#0B1120" roughness={0.4} metalness={0.7} />
            </mesh>
            <mesh position={[0, 0, -0.76]} rotation={[0, Math.PI, 0]}>
              <planeGeometry args={[26.4, 11.2]} />
              <meshStandardMaterial
                map={textures.scoreboard ?? undefined}
                emissive="#FFFFFF"
                emissiveMap={textures.scoreboard ?? undefined}
                emissiveIntensity={isNight ? 0.95 : 0.45}
              />
            </mesh>
          </group>
          {spec.venueId === 'wankhede' && (
            <group
              position={[0, 28.5, -scoreboardRadius * spec.aspectZ]}
              rotation={[0, Math.PI, 0]}
            >
              <mesh castShadow>
                <boxGeometry args={[26, 11.5, 1.4]} />
                <meshStandardMaterial color="#0B1120" roughness={0.4} metalness={0.7} />
              </mesh>
              <mesh position={[0, 0, -0.76]} rotation={[0, Math.PI, 0]}>
                <planeGeometry args={[24.4, 10.2]} />
                <meshStandardMaterial
                  map={textures.scoreboard ?? undefined}
                  emissive="#FFFFFF"
                  emissiveMap={textures.scoreboard ?? undefined}
                  emissiveIntensity={isNight ? 0.95 : 0.45}
                />
              </mesh>
            </group>
          )}

          {/* 4 Panoramic Stair / Elevator Core Towers, Concourse F&B Kiosks & Entry Gate Portals */}
          {perimeterCores.map((core) => (
            <group key={`core-${core.i}`}>
              <mesh
                position={[core.x, 12, core.z]}
                rotation={[0, -core.theta + Math.PI / 2, 0]}
                castShadow
              >
                <boxGeometry args={[7.2, 24, 6.2]} />
                <meshStandardMaterial
                  color={isNight ? '#1E293B' : '#94A3B8'}
                  roughness={0.42}
                  metalness={0.45}
                />
              </mesh>
              <mesh
                position={[
                  Math.cos(core.theta) * core.gateR,
                  4.2,
                  Math.sin(core.theta) * core.gateR * spec.aspectZ,
                ]}
                rotation={[0, -core.theta + Math.PI / 2, 0]}
              >
                <boxGeometry args={[14, 1.8, 4.8]} />
                <meshStandardMaterial color="#0F172A" roughness={0.4} metalness={0.72} />
              </mesh>
              {/* Concourse F&B Kiosk Pod adjacent to core */}
              <mesh
                position={[
                  Math.cos(core.theta + 0.14) * (core.gateR - 4.5),
                  1.9,
                  Math.sin(core.theta + 0.14) * (core.gateR - 4.5) * spec.aspectZ,
                ]}
                rotation={[0, -(core.theta + 0.14) + Math.PI / 2, 0]}
              >
                <boxGeometry args={[8.5, 3.6, 4.2]} />
                <meshStandardMaterial
                  color={isNight ? '#1E293B' : '#E2E8F0'}
                  emissive={isNight ? spec.accentColor : '#000000'}
                  emissiveIntensity={isNight ? 0.3 : 0}
                  roughness={0.5}
                />
              </mesh>
            </group>
          ))}

          {/* Stadium-Specific Terraced Stands, Scalloped Roofs, Trusses, Hospitality Boxes, Aisles */}
          {geos.standGeos.map(
            ({ stand, bowlGeo, aisleGeo, canopyGeo, trussGeo, innerRingTube, outerRingTube }, idx) => {
              const detail = standDetails[idx];
              const isCrimsonRoof =
                spec.roofStyle === 'tibetan_sloping' && (stand.isPavilion || stand.hasRoofOverhang);
              return (
                <group key={stand.id}>
                  <mesh geometry={bowlGeo} castShadow receiveShadow>
                    <meshStandardMaterial
                      map={textures.concreteArchitectural ?? undefined}
                      color={stand.isPavilion ? spec.exteriorColor : spec.concreteColor}
                      roughness={0.82}
                    />
                  </mesh>

                  {/* Radial stepped concrete aisle dividers slicing stands into blocks */}
                  <lineSegments geometry={aisleGeo}>
                    <lineBasicMaterial color="#F8FAFC" transparent opacity={0.52} />
                  </lineSegments>

                  {/* Exterior structural columns & inclined cantilever roof back-stay struts */}
                  {detail.columns.map((col, cIdx) => (
                    <group key={`col-${stand.id}-${cIdx}`}>
                      <mesh
                        position={[col.x, col.h * 0.5, col.z]}
                        rotation={[0, -col.theta + Math.PI / 2, 0]}
                        castShadow
                      >
                        <boxGeometry args={[1.35, col.h, 2.2]} />
                        <meshStandardMaterial color="#94A3B8" roughness={0.74} metalness={0.18} />
                      </mesh>
                      {stand.hasRoofOverhang && (
                        <mesh
                          position={[
                            Math.cos(col.theta) * (stand.outerRadiusX - 3.8),
                            stand.topElevationY + 4.4,
                            Math.sin(col.theta) * (stand.outerRadiusX - 3.8) * spec.aspectZ,
                          ]}
                          rotation={[0.36, -col.theta + Math.PI / 2, 0]}
                        >
                          <boxGeometry args={[0.45, 0.45, 12.2]} />
                          <meshStandardMaterial color="#475569" roughness={0.35} metalness={0.82} />
                        </mesh>
                      )}
                    </group>
                  ))}

                  {/* Elevated Glazed VIP / Corporate Hospitality Box Band */}
                  {detail.hospitalityBoxes.map((box, bIdx) => (
                    <group
                      key={`box-${stand.id}-${bIdx}`}
                      position={[box.x, box.y, box.z]}
                      rotation={[0, -box.theta + Math.PI / 2, 0]}
                    >
                      <mesh>
                        <boxGeometry args={[6.4, 2.7, 0.45]} />
                        <meshStandardMaterial
                          color={isNight ? '#FEF3C7' : '#BAE6FD'}
                          emissive={isNight ? '#F59E0B' : '#0284C7'}
                          emissiveIntensity={isNight ? 0.85 : 0.14}
                          roughness={0.14}
                          metalness={0.74}
                          transparent
                          opacity={0.86}
                        />
                      </mesh>
                      <mesh position={[3.3, 0, 0.08]}>
                        <boxGeometry args={[0.36, 2.85, 0.72]} />
                        <meshStandardMaterial color="#0F172A" roughness={0.4} metalness={0.75} />
                      </mesh>
                    </group>
                  ))}

                  {/* Dark vomitory spectator entry tunnels */}
                  {detail.vomitories.map((vom, vIdx) => (
                    <mesh
                      key={`vom-${stand.id}-${vIdx}`}
                      position={[vom.x, vom.y, vom.z]}
                      rotation={[0, -vom.theta + Math.PI / 2, 0]}
                    >
                      <boxGeometry args={[3.8, 2.6, 1.4]} />
                      <meshStandardMaterial color="#090D16" roughness={0.95} />
                    </mesh>
                  ))}

                  {/* Tier-front glass/steel parapet safety railing (omitted on Dharamshala lower tier) */}
                  {!(spec.venueId === 'hpca-dharamshala' && stand.tier === 1) && (
                    <mesh
                      position={[
                        Math.cos(detail.midTheta) * (stand.innerRadiusX - 0.15),
                        stand.baseElevationY + 0.6,
                        Math.sin(detail.midTheta) * (stand.innerRadiusX - 0.15) * spec.aspectZ,
                      ]}
                      rotation={[0, -detail.midTheta + Math.PI / 2, 0]}
                    >
                      <boxGeometry
                        args={[
                          Math.min(
                            68,
                            stand.innerRadiusX * (stand.endAngleRad - stand.startAngleRad) * 0.9,
                          ),
                          0.85,
                          0.18,
                        ]}
                      />
                      <meshStandardMaterial
                        color="#93C5FD"
                        transparent
                        opacity={0.38}
                        roughness={0.15}
                        metalness={0.6}
                      />
                    </mesh>
                  )}

                  {/* Sculpted Scalloped Roof Canopy + Underside Radial Truss + Edge Ring Tubes */}
                  {canopyGeo && (
                    <mesh geometry={canopyGeo} castShadow receiveShadow>
                      <meshStandardMaterial
                        map={
                          stand.hasSolarArray
                            ? textures.solarPanelGrid ?? undefined
                            : isCrimsonRoof
                              ? textures.crimsonRoofSeam ?? undefined
                              : textures.ptfeMembrane ?? undefined
                        }
                        color={stand.hasSolarArray || isCrimsonRoof ? '#FFFFFF' : spec.roofColor}
                        roughness={stand.hasSolarArray ? 0.22 : isCrimsonRoof ? 0.48 : 0.34}
                        metalness={stand.hasSolarArray ? 0.78 : isCrimsonRoof ? 0.35 : 0.14}
                        side={THREE.DoubleSide}
                      />
                    </mesh>
                  )}
                  {trussGeo && (
                    <lineSegments geometry={trussGeo}>
                      <lineBasicMaterial color="#64748B" />
                    </lineSegments>
                  )}
                  {innerRingTube && (
                    <mesh geometry={innerRingTube}>
                      <meshStandardMaterial color="#475569" roughness={0.32} metalness={0.85} />
                    </mesh>
                  )}
                  {outerRingTube && (
                    <mesh geometry={outerRingTube}>
                      <meshStandardMaterial color="#334155" roughness={0.36} metalness={0.82} />
                    </mesh>
                  )}

                  {/* Secondary mid-span structural steel purlin arc (adds roof underside depth) */}
                  {stand.hasRoofOverhang && (
                    <mesh
                      position={[
                        Math.cos(detail.midTheta) * ((stand.innerRadiusX + stand.outerRadiusX) * 0.5),
                        stand.topElevationY + 4.9,
                        Math.sin(detail.midTheta) * ((stand.innerRadiusX + stand.outerRadiusX) * 0.5) * spec.aspectZ,
                      ]}
                      rotation={[0, -detail.midTheta + Math.PI / 2, 0]}
                    >
                      <boxGeometry
                        args={[
                          Math.min(
                            82,
                            ((stand.innerRadiusX + stand.outerRadiusX) * 0.5) *
                              (stand.endAngleRad - stand.startAngleRad) *
                              0.88,
                          ),
                          0.62,
                          1.15,
                        ]}
                      />
                      <meshStandardMaterial color="#475569" roughness={0.38} metalness={0.82} />
                    </mesh>
                  )}

                  {/* Exterior spandrel arcade beam breaking up plain concrete wall */}
                  <mesh
                    position={[
                      Math.cos(detail.midTheta) * (stand.outerRadiusX + 1.8),
                      stand.baseElevationY + (stand.topElevationY - stand.baseElevationY) * 0.52,
                      Math.sin(detail.midTheta) * (stand.outerRadiusX + 1.8) * spec.aspectZ,
                    ]}
                    rotation={[0, -detail.midTheta + Math.PI / 2, 0]}
                  >
                    <boxGeometry
                      args={[
                        Math.min(
                          90,
                          stand.outerRadiusX * (stand.endAngleRad - stand.startAngleRad) * 0.92,
                        ),
                        1.4,
                        2.1,
                      ]}
                    />
                    <meshStandardMaterial color="#64748B" roughness={0.62} metalness={0.35} />
                  </mesh>

                  {/* Wankhede roof exhaust ventilation cowls + stand fascia name signage */}
                  {spec.venueId === 'wankhede' && stand.hasRoofOverhang && (
                    <mesh
                      position={[
                        Math.cos(detail.midTheta) * (stand.outerRadiusX + 1.2),
                        stand.topElevationY + 6.4,
                        Math.sin(detail.midTheta) * (stand.outerRadiusX + 1.2) * spec.aspectZ,
                      ]}
                    >
                      <cylinderGeometry args={[1.2, 1.4, 1.1, 10]} />
                      <meshStandardMaterial color="#64748B" roughness={0.4} metalness={0.75} />
                    </mesh>
                  )}
                  {spec.venueId === 'wankhede' && (stand.tier >= 2 || stand.id === 'vijay-merchant') && (
                    <StandFasciaSign
                      label={stand.shortLabel}
                      accentHex={stand.isPavilion ? '#F59E0B' : '#0284C7'}
                      width={stand.endAngleRad - stand.startAngleRad > 0.3 ? 24 : 16}
                      position={[
                        Math.cos(detail.midTheta) * (stand.innerRadiusX - 0.55),
                        stand.tier === 1 ? stand.baseElevationY + 1.4 : stand.baseElevationY - 0.35,
                        Math.sin(detail.midTheta) * (stand.innerRadiusX - 0.55) * spec.aspectZ,
                      ]}
                      rotationY={-detail.midTheta - Math.PI / 2}
                    />
                  )}

                  {/* Eden Gardens Dr. B.C. Roy Club House arched glazing & fascia */}
                  {spec.venueId === 'eden-gardens' && stand.isPavilion && (
                    <group
                      position={[
                        Math.cos(detail.midTheta) * (stand.innerRadiusX + 1.5),
                        stand.topElevationY + 1.4,
                        Math.sin(detail.midTheta) * (stand.innerRadiusX + 1.5) * spec.aspectZ,
                      ]}
                      rotation={[0, -detail.midTheta + Math.PI / 2, 0]}
                    >
                      <mesh>
                        <boxGeometry args={[30, 1.8, 0.85]} />
                        <meshStandardMaterial color="#1E3A8A" roughness={0.4} metalness={0.35} />
                      </mesh>
                      <mesh position={[0, -2.5, 0.25]}>
                        <boxGeometry args={[28, 3.0, 0.35]} />
                        <meshStandardMaterial
                          color={isNight ? '#FEF3C7' : '#BAE6FD'}
                          emissive={isNight ? '#F59E0B' : '#0284C7'}
                          emissiveIntensity={isNight ? 0.85 : 0.14}
                          roughness={0.15}
                          metalness={0.72}
                        />
                      </mesh>
                    </group>
                  )}

                  {/* HPCA Dharamshala crisp white Tibetan/Himachali fascia eaves trim */}
                  {spec.venueId === 'hpca-dharamshala' && stand.hasRoofOverhang && (
                    <mesh
                      position={[
                        Math.cos(detail.midTheta) * (stand.innerRadiusX - 2.0),
                        stand.topElevationY + 2.3,
                        Math.sin(detail.midTheta) * (stand.innerRadiusX - 2.0) * spec.aspectZ,
                      ]}
                      rotation={[0, -detail.midTheta + Math.PI / 2, 0]}
                    >
                      <boxGeometry args={[28, 0.72, 0.75]} />
                      <meshStandardMaterial color="#F8FAFC" roughness={0.55} />
                    </mesh>
                  )}

                  {/* Chinnaswamy 400 kW solar PV frame trim */}
                  {stand.hasSolarArray && (
                    <mesh
                      position={[
                        Math.cos(detail.midTheta) * (stand.outerRadiusX + 4.1),
                        stand.topElevationY + 4.3,
                        Math.sin(detail.midTheta) * (stand.outerRadiusX + 4.1) * spec.aspectZ,
                      ]}
                      rotation={[0, -detail.midTheta + Math.PI / 2, 0]}
                    >
                      <boxGeometry args={[34, 0.65, 0.85]} />
                      <meshStandardMaterial color="#334155" roughness={0.3} metalness={0.85} />
                    </mesh>
                  )}
                </group>
              );
            },
          )}

          {/* Wankhede iconic suspended radial tension cables (pillar-less cantilevered PTFE roof) */}
          {spec.venueId === 'wankhede' && <WankhedeCantileverCables spec={spec} />}

          {/* Read-Only Reused NMS v2 Contoured Molded Chairs + 3-Tier Distance LOD */}
          <InstancedLodChairs
            catalog={seatCatalog}
            lodTier={lodTier}
            selectedSeatA={selectedSeatA}
            selectedSeatB={selectedSeatB}
            pickingEnabled={pickingEnabled}
            onSelectSeat={onSelectSeat}
          />

          {/* Floodlight Masts: KSCA tapered unipole for Chinnaswamy; 4-chord lattice masts for Eden/Wankhede/HPCA */}
          {towers.map((t) => {
            const isUnipole = spec.venueId === 'chinnaswamy';
            const isWankhede = spec.venueId === 'wankhede';
            return (
              <group
                key={`tower-${t.idx}`}
                position={[t.x, 0, t.z]}
                rotation={[0, -t.theta + Math.PI / 2, 0]}
              >
                {isUnipole ? (
                  <mesh position={[0, geos.mastHeight * 0.5, 0]} castShadow>
                    <cylinderGeometry args={[0.85, 1.85, geos.mastHeight, 12]} />
                    <meshStandardMaterial color="#CBD5E1" roughness={0.34} metalness={0.78} />
                  </mesh>
                ) : (
                  <lineSegments geometry={geos.latticeMastGeo}>
                    <lineBasicMaterial color="#94A3B8" />
                  </lineSegments>
                )}
                <mesh position={[0, geos.mastHeight + 0.4, 0]}>
                  <boxGeometry args={[6.8, 0.6, 3.6]} />
                  <meshStandardMaterial color="#334155" roughness={0.45} metalness={0.8} />
                </mesh>
                <mesh position={[0, geos.mastHeight + 3.2, 0.9]}>
                  <boxGeometry args={[13.2, 6.4, 1.4]} />
                  <meshStandardMaterial
                    color={isWankhede ? '#FFF8EB' : '#F8FAFC'}
                    emissive={isWankhede ? '#FFF1D0' : '#E0F2FE'}
                    emissiveIntensity={isNight ? 3.2 : 0.16}
                    toneMapped={false}
                  />
                </mesh>
                {/* Steel LED bank mullions giving realistic grid lamps on Wankhede masts */}
                {isWankhede &&
                  [-1.6, 0, 1.6].map((my) => (
                    <mesh key={my} position={[0, geos.mastHeight + 3.2 + my, 1.65]}>
                      <boxGeometry args={[13.4, 0.22, 0.14]} />
                      <meshStandardMaterial color="#1E293B" roughness={0.4} metalness={0.8} />
                    </mesh>
                  ))}
                {isNight && (
                  <mesh position={[0, geos.mastHeight * 0.54, -26]} rotation={[0.92, 0, 0]}>
                    <coneGeometry args={[24, 72, 14, 1, true]} />
                    <meshBasicMaterial
                      color="#CFE7FF"
                      transparent
                      opacity={0.045}
                      side={THREE.DoubleSide}
                      depthWrite={false}
                    />
                  </mesh>
                )}
              </group>
            );
          })}

          {/* 3-Band Parallax Snow-Capped Dhauladhar Himalayan Range — HPCA Dharamshala ONLY */}
          {geos.dhauladharBands && (
            <group name="hpca-dhauladhar-parallax-range">
              <mesh geometry={geos.dhauladharBands.nearFoothills}>
                <meshStandardMaterial vertexColors roughness={0.94} side={THREE.DoubleSide} />
              </mesh>
              <mesh geometry={geos.dhauladharBands.midRidges}>
                <meshStandardMaterial vertexColors roughness={0.9} side={THREE.DoubleSide} />
              </mesh>
              <mesh geometry={geos.dhauladharBands.farSnowPeaks}>
                <meshStandardMaterial vertexColors roughness={0.86} side={THREE.DoubleSide} />
              </mesh>
            </group>
          )}

          {/* Contextual Trees (Dharamshala Foothill Pines / Cubbon Park / Maidan Park) */}
          {trees.map((tr) => (
            <group key={`tree-${tr.i}`} position={[tr.x, 0, tr.z]}>
              <mesh position={[0, 2.5, 0]}>
                <cylinderGeometry args={[0.5, 0.72, 5, 6]} />
                <meshStandardMaterial color="#4A3728" roughness={0.95} />
              </mesh>
              <mesh position={[0, 5 + tr.h * 0.4, 0]}>
                {spec.environmentStyle === 'himalayan_dhauladhar' ? (
                  <coneGeometry args={[4.8, tr.h, 7]} />
                ) : (
                  <dodecahedronGeometry args={[6.2, 0]} />
                )}
                <meshStandardMaterial
                  color={spec.environmentStyle === 'himalayan_dhauladhar' ? '#1A452E' : '#246635'}
                  roughness={0.9}
                />
              </mesh>
            </group>
          ))}

          {/* Urban Coastal Contextual Blocks — Strictly Wankhede Mumbai (ESTIMATED perimeter context) */}
          {coastalUrbanBlocks.map((b) => (
            <mesh key={`ub-${b.i}`} position={[b.x, b.h * 0.5, b.z]} castShadow={false}>
              <boxGeometry args={[b.w, b.h, b.d]} />
              <meshStandardMaterial
                color={isNight ? '#162235' : '#64748B'}
                roughness={0.85}
                metalness={0.12}
              />
            </mesh>
          ))}
        </Canvas>
      </div>
    </VenueSceneErrorBoundary>
  );
}

export const PriorityVenueScene = memo(PriorityVenueSceneComponent);
export default PriorityVenueScene;
