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

  // Keep 33k bowls at LOD 2 max, and 68k bowls (Eden Gardens) smoothly at 60fps (LOD 3 mid/far, LOD 2 close)
  const effectiveLod: NmsLodTier =
    catalog.length > 50000
      ? lodTier === 1
        ? 2
        : 3
      : catalog.length > 20000 && lodTier === 1
        ? 2
        : lodTier;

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
      const anchorR = stand.outerRadiusX + 12.5;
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
        // Back-stay tie-down cable anchored into outer concourse plinth block
        pts.push(cos * mastR, mastTopY, sin * mastR, cos * anchorR, 0.9, sin * anchorR);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    return geo;
  }, [spec]);

  useEffect(() => () => cableGeo.dispose(), [cableGeo]);

  return (
    <lineSegments geometry={cableGeo}>
      <lineBasicMaterial color="#CBD5E1" transparent opacity={0.68} />
    </lineSegments>
  );
}

/**
 * High-detail Wankhede Stadium exterior architectural shell (Mumbai):
 * 1. Segmented curved facade bays, vertical structural ribs & recessed concourse bands.
 * 2. Stepped Garware Pavilion & MCA Clubhouse exterior massing with glazed tiers.
 * 3. Radial tensioned PTFE canopy petals anchored to inclined steel pylon masts.
 * 4. Two-step grounded concourse plinth/apron with 8 recessed entry portals.
 *
 * Uses batched BufferGeometries & InstancedMeshes (~9 draw calls total) and
 * cleanly disposes every GPU resource on unmount.
 */
function WankhedeExteriorShell({
  spec,
  isNight,
}: {
  spec: StadiumArchitecturalSpec;
  isNight: boolean;
}) {
  const ribMeshRef = useRef<THREE.InstancedMesh>(null);
  const bayMeshRef = useRef<THREE.InstancedMesh>(null);
  const louverMeshRef = useRef<THREE.InstancedMesh>(null);
  const mastMeshRef = useRef<THREE.InstancedMesh>(null);
  const anchorMeshRef = useRef<THREE.InstancedMesh>(null);

  const aspectZ = spec.aspectZ;

  // 1. Precompute perimeter bay descriptors around the 360° oval
  const facadeLayout = useMemo(() => {
    const outerRX = 114.2;
    const totalBays = 72;
    const ribs: Array<{ theta: number; x: number; z: number; h: number }> = [];
    const bays: Array<{ theta: number; x: number; z: number; w: number; h: number; y: number; color: string }> = [];
    const louvers: Array<{ theta: number; x: number; z: number; w: number; y: number }> = [];

    const portalAngles = [0, Math.PI * 0.25, Math.PI * 0.5, Math.PI * 0.75, Math.PI, Math.PI * 1.25, Math.PI * 1.5, Math.PI * 1.75];
    const isPortalAngle = (theta: number) =>
      portalAngles.some((p) => {
        const diff = Math.abs(Math.atan2(Math.sin(theta - p), Math.cos(theta - p)));
        return diff < 0.045;
      });

    for (let i = 0; i < totalBays; i++) {
      const theta = (i / totalBays) * Math.PI * 2;
      const cos = Math.cos(theta);
      const sin = Math.sin(theta) * aspectZ;
      const isSouthPavilion = theta > Math.PI * 1.33 && theta < Math.PI * 1.81;
      const h = isSouthPavilion ? 31.4 : 29.8;

      ribs.push({ theta, x: cos * (outerRX + 1.4), z: sin * (outerRX + 1.4), h });

      const midTheta = ((i + 0.5) / totalBays) * Math.PI * 2;
      const mCos = Math.cos(midTheta);
      const mSin = Math.sin(midTheta) * aspectZ;
      const chordW = (2 * Math.PI * outerRX) / totalBays * 0.9;
      const warmTone = i % 3 === 0 ? '#D4CCC0' : i % 3 === 1 ? '#C7BDB0' : '#BFB5A8';

      if (!isPortalAngle(midTheta)) {
        // Lower precast warm-concrete bay panel
        bays.push({ theta: midTheta, x: mCos * (outerRX - 0.1), z: mSin * (outerRX - 0.1), w: chordW, h: 7.4, y: 4.5, color: warmTone });
      }
      // Mid concourse recessed dark-slate louver band
      louvers.push({ theta: midTheta, x: mCos * (outerRX - 1.15), z: mSin * (outerRX - 1.15), w: chordW * 0.94, y: 12.1 });
      // Upper precast warm-concrete facade bay
      bays.push({ theta: midTheta, x: mCos * (outerRX - 0.1), z: mSin * (outerRX - 0.1), w: chordW, h: 8.6, y: 19.6, color: i % 2 === 0 ? '#D6CFC2' : '#CBC2B4' });
      // Crown recessed slate ventilation louver band
      louvers.push({ theta: midTheta, x: mCos * (outerRX - 1.15), z: mSin * (outerRX - 1.15), w: chordW * 0.94, y: 26.8 });
    }

    // Steel mast pylons & plinth anchor blocks matching WankhedeCantileverCables
    const masts: Array<{ theta: number; x: number; z: number; h: number; baseY: number }> = [];
    const anchors: Array<{ theta: number; x: number; z: number }> = [];
    for (const stand of spec.stands) {
      if (!stand.hasRoofOverhang) continue;
      const sweep = stand.endAngleRad - stand.startAngleRad;
      const count = Math.max(4, Math.round((sweep / Math.PI) * 14));
      const mastR = stand.outerRadiusX + 5.2;
      const anchorR = stand.outerRadiusX + 12.5;
      const mastTopY = stand.topElevationY + 13.5;

      for (let i = 0; i < count; i++) {
        const theta = stand.startAngleRad + ((i + 0.5) / count) * sweep;
        const cos = Math.cos(theta);
        const sin = Math.sin(theta) * aspectZ;
        masts.push({ theta, x: cos * mastR, z: sin * mastR, h: mastTopY - 0.8, baseY: 0.8 });
        anchors.push({ theta, x: cos * anchorR, z: sin * anchorR });
      }
    }

    return { ribs, bays, louvers, masts, anchors, portalAngles, outerRX };
  }, [aspectZ, spec.stands]);

  // 2. Shared reusable geometries & materials (disposed cleanly on unmount)
  const resources = useMemo(() => {
    const buildRingBand = (innerR: number, outerR: number, height: number) => {
      const shape = new THREE.Shape();
      shape.absellipse(0, 0, outerR, outerR * aspectZ, 0, Math.PI * 2, false, 0);
      const hole = new THREE.Path();
      hole.absellipse(0, 0, innerR, innerR * aspectZ, 0, Math.PI * 2, true, 0);
      shape.holes.push(hole);
      const geo = new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false, curveSegments: 96 });
      geo.rotateX(-Math.PI / 2);
      return geo;
    };

    // Grounded two-step concourse plinth & broad pedestrian apron
    const plinthLowerGeo = buildRingBand(90, 134.5, 0.55);
    const plinthUpperGeo = buildRingBand(92, 121.5, 0.82);

    // 3 horizontal projecting concourse cornice bands breaking up facade vertically
    const concourseBandLowGeo = buildRingBand(112.4, 116.2, 1.35);
    const concourseBandMidGeo = buildRingBand(112.0, 116.5, 1.55);
    const concourseBandCrownGeo = buildRingBand(112.2, 116.8, 1.75);

    // Distinct radial tensioned PTFE canopy petals (ridge-and-valley folded membrane)
    const petalPositions: number[] = [];
    for (const stand of spec.stands) {
      if (!stand.hasRoofOverhang) continue;
      const sweep = stand.endAngleRad - stand.startAngleRad;
      const count = Math.max(4, Math.round((sweep / Math.PI) * 14));
      const dTheta = sweep / count;
      const innerR = stand.innerRadiusX - 2.4;
      const outerR = stand.outerRadiusX + 4.4;
      const innerY = stand.topElevationY + 6.2;
      const outerY = stand.topElevationY + 4.4;
      const ridgeLift = 1.9;

      for (let i = 0; i < count; i++) {
        const t0 = stand.startAngleRad + i * dTheta;
        const tm = t0 + dTheta * 0.5;
        const t1 = t0 + dTheta;

        const pt = (theta: number, r: number, y: number): [number, number, number] => [
          Math.cos(theta) * r,
          y,
          Math.sin(theta) * r * aspectZ,
        ];

        const i0 = pt(t0, innerR, innerY - 0.35);
        const im = pt(tm, innerR, innerY + ridgeLift);
        const i1 = pt(t1, innerR, innerY - 0.35);
        const o0 = pt(t0, outerR, outerY - 0.25);
        const om = pt(tm, outerR, outerY + ridgeLift * 0.65);
        const o1 = pt(t1, outerR, outerY - 0.25);

        // Left petal wing (2 triangles)
        petalPositions.push(...i0, ...im, ...om, ...i0, ...om, ...o0);
        // Right petal wing (2 triangles)
        petalPositions.push(...im, ...i1, ...o1, ...im, ...o1, ...om);
      }
    }
    const petalsGeo = new THREE.BufferGeometry();
    petalsGeo.setAttribute('position', new THREE.Float32BufferAttribute(petalPositions, 3));
    petalsGeo.computeVertexNormals();

    // Shared unit geometries for InstancedMeshes
    const ribGeo = new THREE.BoxGeometry(1.15, 1, 2.85);
    const bayGeo = new THREE.BoxGeometry(1, 1, 1.35);
    const louverGeo = new THREE.BoxGeometry(1, 3.6, 0.72);
    const mastGeo = new THREE.CylinderGeometry(0.42, 0.78, 1, 8);
    const anchorGeo = new THREE.BoxGeometry(2.8, 1.8, 3.4);

    // Materials
    const plinthMat = new THREE.MeshStandardMaterial({ color: '#94A3B8', roughness: 0.9, metalness: 0.04 });
    const apronMat = new THREE.MeshStandardMaterial({ color: '#CBD5E1', roughness: 0.84, metalness: 0.05 });
    const bandConcreteMat = new THREE.MeshStandardMaterial({ color: '#DDD6C9', roughness: 0.76, metalness: 0.06 });
    const ribSlateMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.52, metalness: 0.42 });
    const bayMat = new THREE.MeshStandardMaterial({ roughness: 0.78, metalness: 0.08 });
    const louverMat = new THREE.MeshStandardMaterial({ color: '#1E293B', roughness: 0.58, metalness: 0.45 });
    const mastMat = new THREE.MeshStandardMaterial({ color: '#E2E8F0', roughness: 0.34, metalness: 0.78 });
    const anchorMat = new THREE.MeshStandardMaterial({ color: '#64748B', roughness: 0.82, metalness: 0.14 });
    const petalMat = new THREE.MeshStandardMaterial({
      color: isNight ? '#E2E8F0' : '#FFFFFF',
      roughness: 0.44,
      metalness: 0.06,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.94,
    });
    const portalVoidMat = new THREE.MeshStandardMaterial({ color: '#090D16', roughness: 0.95 });
    const portalHoodMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.42, metalness: 0.68 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: isNight ? '#FEF3C7' : '#BAE6FD',
      emissive: isNight ? '#F59E0B' : '#0284C7',
      emissiveIntensity: isNight ? 0.72 : 0.14,
      roughness: 0.16,
      metalness: 0.72,
    });
    const gateAccentMat = new THREE.MeshStandardMaterial({
      color: '#F59E0B',
      emissive: '#F59E0B',
      emissiveIntensity: isNight ? 0.9 : 0.2,
      roughness: 0.3,
    });

    return {
      plinthLowerGeo,
      plinthUpperGeo,
      concourseBandLowGeo,
      concourseBandMidGeo,
      concourseBandCrownGeo,
      petalsGeo,
      ribGeo,
      bayGeo,
      louverGeo,
      mastGeo,
      anchorGeo,
      plinthMat,
      apronMat,
      bandConcreteMat,
      ribSlateMat,
      bayMat,
      louverMat,
      mastMat,
      anchorMat,
      petalMat,
      portalVoidMat,
      portalHoodMat,
      glassMat,
      gateAccentMat,
    };
  }, [aspectZ, isNight, spec.stands]);

  useEffect(() => {
    return () => {
      resources.plinthLowerGeo.dispose();
      resources.plinthUpperGeo.dispose();
      resources.concourseBandLowGeo.dispose();
      resources.concourseBandMidGeo.dispose();
      resources.concourseBandCrownGeo.dispose();
      resources.petalsGeo.dispose();
      resources.ribGeo.dispose();
      resources.bayGeo.dispose();
      resources.louverGeo.dispose();
      resources.mastGeo.dispose();
      resources.anchorGeo.dispose();
      resources.plinthMat.dispose();
      resources.apronMat.dispose();
      resources.bandConcreteMat.dispose();
      resources.ribSlateMat.dispose();
      resources.bayMat.dispose();
      resources.louverMat.dispose();
      resources.mastMat.dispose();
      resources.anchorMat.dispose();
      resources.petalMat.dispose();
      resources.portalVoidMat.dispose();
      resources.portalHoodMat.dispose();
      resources.glassMat.dispose();
      resources.gateAccentMat.dispose();
    };
  }, [resources]);

  // Populate InstancedMesh transforms once per layout
  useEffect(() => {
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    if (ribMeshRef.current) {
      facadeLayout.ribs.forEach((r, i) => {
        dummy.position.set(r.x, r.h * 0.5 + 0.8, r.z);
        dummy.rotation.set(0, -r.theta + Math.PI / 2, 0);
        dummy.scale.set(1, r.h, 1);
        dummy.updateMatrix();
        ribMeshRef.current!.setMatrixAt(i, dummy.matrix);
      });
      ribMeshRef.current.instanceMatrix.needsUpdate = true;
    }

    if (bayMeshRef.current) {
      facadeLayout.bays.forEach((b, i) => {
        dummy.position.set(b.x, b.y, b.z);
        dummy.rotation.set(0, -b.theta + Math.PI / 2, 0);
        dummy.scale.set(b.w, b.h, 1);
        dummy.updateMatrix();
        bayMeshRef.current!.setMatrixAt(i, dummy.matrix);
        color.set(b.color);
        bayMeshRef.current!.setColorAt(i, color);
      });
      bayMeshRef.current.instanceMatrix.needsUpdate = true;
      if (bayMeshRef.current.instanceColor) bayMeshRef.current.instanceColor.needsUpdate = true;
    }

    if (louverMeshRef.current) {
      facadeLayout.louvers.forEach((l, i) => {
        dummy.position.set(l.x, l.y, l.z);
        dummy.rotation.set(0, -l.theta + Math.PI / 2, 0);
        dummy.scale.set(l.w, 1, 1);
        dummy.updateMatrix();
        louverMeshRef.current!.setMatrixAt(i, dummy.matrix);
      });
      louverMeshRef.current.instanceMatrix.needsUpdate = true;
    }

    if (mastMeshRef.current) {
      facadeLayout.masts.forEach((m, i) => {
        dummy.position.set(m.x, m.baseY + m.h * 0.5, m.z);
        dummy.rotation.set(0, -m.theta + Math.PI / 2, 0);
        dummy.scale.set(1, m.h, 1);
        dummy.updateMatrix();
        mastMeshRef.current!.setMatrixAt(i, dummy.matrix);
      });
      mastMeshRef.current.instanceMatrix.needsUpdate = true;
    }

    if (anchorMeshRef.current) {
      facadeLayout.anchors.forEach((a, i) => {
        dummy.position.set(a.x, 0.9, a.z);
        dummy.rotation.set(0, -a.theta + Math.PI / 2, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        anchorMeshRef.current!.setMatrixAt(i, dummy.matrix);
      });
      anchorMeshRef.current.instanceMatrix.needsUpdate = true;
    }
  }, [facadeLayout]);

  // Garware Pavilion / MCA Clubhouse center angle (South end)
  const pavTheta = Math.PI * 1.54;
  const pavR = 114.8;
  const pavX = Math.cos(pavTheta) * pavR;
  const pavZ = Math.sin(pavTheta) * pavR * aspectZ;
  const pavRotY = -pavTheta + Math.PI / 2;

  return (
    <group name="wankhede-exterior-shell">
      {/* Grounded two-step concourse plinth & broad pedestrian apron */}
      <mesh geometry={resources.plinthLowerGeo} material={resources.plinthMat} position={[0, 0.02, 0]} receiveShadow />
      <mesh geometry={resources.plinthUpperGeo} material={resources.apronMat} position={[0, 0.04, 0]} receiveShadow />

      {/* Horizontal projecting concourse slab & fascia rings */}
      <mesh geometry={resources.concourseBandLowGeo} material={resources.bandConcreteMat} position={[0, 8.2, 0]} castShadow receiveShadow />
      <mesh geometry={resources.concourseBandMidGeo} material={resources.bandConcreteMat} position={[0, 14.4, 0]} castShadow receiveShadow />
      <mesh geometry={resources.concourseBandCrownGeo} material={resources.bandConcreteMat} position={[0, 29.1, 0]} castShadow receiveShadow />

      {/* Segmented curved precast facade bays, vertical ribs & recessed louver galleries */}
      <instancedMesh
        ref={ribMeshRef}
        geometry={resources.ribGeo}
        material={resources.ribSlateMat}
        args={[undefined, undefined, facadeLayout.ribs.length]}
        castShadow
        receiveShadow
      />
      <instancedMesh
        ref={bayMeshRef}
        geometry={resources.bayGeo}
        material={resources.bayMat}
        args={[undefined, undefined, facadeLayout.bays.length]}
        castShadow
        receiveShadow
      />
      <instancedMesh
        ref={louverMeshRef}
        geometry={resources.louverGeo}
        material={resources.louverMat}
        args={[undefined, undefined, facadeLayout.louvers.length]}
        receiveShadow
      />

      {/* Anchored steel roof tension masts & plinth tie-down blocks */}
      <instancedMesh
        ref={mastMeshRef}
        geometry={resources.mastGeo}
        material={resources.mastMat}
        args={[undefined, undefined, facadeLayout.masts.length]}
        castShadow
      />
      <instancedMesh
        ref={anchorMeshRef}
        geometry={resources.anchorGeo}
        material={resources.anchorMat}
        args={[undefined, undefined, facadeLayout.anchors.length]}
        receiveShadow
      />

      {/* Radial tensioned PTFE membrane canopy petals */}
      <mesh geometry={resources.petalsGeo} material={resources.petalMat} castShadow receiveShadow />

      {/* 8 Recessed perimeter gate portal cutouts with steel entrance hoods */}
      {facadeLayout.portalAngles.map((theta, idx) => {
        const pr = facadeLayout.outerRX + 0.55;
        const px = Math.cos(theta) * pr;
        const pz = Math.sin(theta) * pr * aspectZ;
        const rotY = -theta + Math.PI / 2;
        return (
          <group key={`wank-portal-${idx}`} position={[px, 0.85, pz]} rotation={[0, rotY, 0]}>
            {/* Recessed portal tunnel opening */}
            <mesh material={resources.portalVoidMat} position={[0, 3.2, -0.35]}>
              <boxGeometry args={[10.5, 6.4, 2.2]} />
            </mesh>
            {/* Projecting entrance steel canopy hood */}
            <mesh material={resources.portalHoodMat} position={[0, 6.8, 1.8]} castShadow>
              <boxGeometry args={[12.8, 0.72, 4.6]} />
            </mesh>
            {/* Flanking concrete piers */}
            <mesh material={resources.bandConcreteMat} position={[-5.9, 3.4, 0.6]} castShadow>
              <boxGeometry args={[1.35, 6.8, 2.4]} />
            </mesh>
            <mesh material={resources.bandConcreteMat} position={[5.9, 3.4, 0.6]} castShadow>
              <boxGeometry args={[1.35, 6.8, 2.4]} />
            </mesh>
            {/* Warm amber gate fascia beacon strip */}
            <mesh material={resources.gateAccentMat} position={[0, 6.95, 4.15]}>
              <boxGeometry args={[11.2, 0.34, 0.2]} />
            </mesh>
          </group>
        );
      })}

      {/* Distinct stepped Garware Pavilion / MCA Clubhouse exterior massing */}
      <group position={[pavX, 0.8, pavZ]} rotation={[0, pavRotY, 0]} name="garware-mca-pavilion-massing">
        {/* Lower club podium block */}
        <mesh material={resources.bandConcreteMat} position={[0, 8.5, 3.2]} castShadow receiveShadow>
          <boxGeometry args={[62, 17, 13.5]} />
        </mesh>
        {/* Mid stepped corporate hospitality tier */}
        <mesh material={resources.apronMat} position={[0, 22.8, 1.4]} castShadow receiveShadow>
          <boxGeometry args={[56, 11.6, 11.5]} />
        </mesh>
        {/* Upper MCA Clubhouse & President's Box penthouse block */}
        <mesh material={resources.bandConcreteMat} position={[0, 32.8, -0.4]} castShadow receiveShadow>
          <boxGeometry args={[42, 8.4, 9.8]} />
        </mesh>
        {/* Cantilevered brise-soleil penthouse roof visor */}
        <mesh material={resources.ribSlateMat} position={[0, 37.6, 0.8]} castShadow>
          <boxGeometry args={[46.5, 1.1, 13.2]} />
        </mesh>
        {/* Panoramic glazed curtain-wall bands on exterior facade */}
        <mesh material={resources.glassMat} position={[0, 12.2, 10.05]}>
          <boxGeometry args={[56, 4.4, 0.35]} />
        </mesh>
        <mesh material={resources.glassMat} position={[0, 23.0, 7.25]}>
          <boxGeometry args={[50, 5.2, 0.35]} />
        </mesh>
        <mesh material={resources.glassMat} position={[0, 33.2, 4.6]}>
          <boxGeometry args={[36, 4.2, 0.35]} />
        </mesh>
        {/* Vertical slate mullion fins framing the Garware glazing */}
        {[-21, -14, -7, 0, 7, 14, 21].map((mx) => (
          <mesh key={mx} material={resources.ribSlateMat} position={[mx, 23.2, 7.45]}>
            <boxGeometry args={[0.7, 25.5, 0.85]} />
          </mesh>
        ))}
        {/* Amber MCA / Garware crown accent trim */}
        <mesh material={resources.gateAccentMat} position={[0, 37.65, 7.45]}>
          <boxGeometry args={[44, 0.42, 0.2]} />
        </mesh>
      </group>
    </group>
  );
}

/**
 * High-detail Eden Gardens exterior architectural shell (Kolkata):
 * 1. Three genuinely stepped concentric facade rings (lower / middle / upper
 *    setbacks) with heritage-cream bays, recessed deep-blue galleries, rhythmic
 *    vertical structural ribs, and grounded two-step concourse plinth/portals.
 * 2. Segmented curved canopy arcs (shallow radial overhang) with diagonal steel
 *    strut/rib supports so all 3 open-air bowl tiers remain clearly visible from aerial views.
 * 3. Prominent Dr. B.C. Roy Club House curtain-wall facade with blue-glazed tiers,
 *    full vertical/horizontal mullion grid, and disposable CanvasTexture banner/fascia panels.
 *
 * Uses batched BufferGeometries & InstancedMeshes and explicitly disposes every
 * geometry, material, and CanvasTexture on unmount.
 */
function EdenGardensExteriorShell({
  spec,
  isNight,
}: {
  spec: StadiumArchitecturalSpec;
  isNight: boolean;
}) {
  const ribMeshRef = useRef<THREE.InstancedMesh>(null);
  const lowBayMeshRef = useRef<THREE.InstancedMesh>(null);
  const midBayMeshRef = useRef<THREE.InstancedMesh>(null);
  const upBayMeshRef = useRef<THREE.InstancedMesh>(null);
  const galleryMeshRef = useRef<THREE.InstancedMesh>(null);
  const aspectZ = spec.aspectZ;

  const layout = useMemo(() => {
    const lowR = 114.0;
    const midR = 123.5;
    const upR = 133.4;
    const totalBays = 80;

    const ribs: Array<{ theta: number; x: number; z: number; h: number }> = [];
    const lowBays: Array<{ theta: number; x: number; z: number; w: number; color: string }> = [];
    const midBays: Array<{ theta: number; x: number; z: number; w: number; color: string }> = [];
    const upBays: Array<{ theta: number; x: number; z: number; w: number; color: string }> = [];
    const galleries: Array<{ theta: number; x: number; z: number; w: number; y: number }> = [];

    const portalAngles = [0, Math.PI * 0.25, Math.PI * 0.5, Math.PI * 0.75, Math.PI, Math.PI * 1.25, Math.PI * 1.5, Math.PI * 1.75];
    const isPortalAngle = (theta: number) =>
      portalAngles.some((p) => {
        const diff = Math.abs(Math.atan2(Math.sin(theta - p), Math.cos(theta - p)));
        return diff < 0.04;
      });

    for (let i = 0; i < totalBays; i++) {
      const theta = (i / totalBays) * Math.PI * 2;
      const cos = Math.cos(theta);
      const sin = Math.sin(theta) * aspectZ;
      const isClubHouse = theta > Math.PI * 1.32 && theta < Math.PI * 1.68;
      ribs.push({ theta, x: cos * (upR + 1.4), z: sin * (upR + 1.4), h: isClubHouse ? 14.2 : 12.6 });

      const midTheta = ((i + 0.5) / totalBays) * Math.PI * 2;
      const mCos = Math.cos(midTheta);
      const mSin = Math.sin(midTheta) * aspectZ;
      const lowW = ((2 * Math.PI * lowR) / totalBays) * 0.9;
      const midW = ((2 * Math.PI * midR) / totalBays) * 0.9;
      const upW = ((2 * Math.PI * upR) / totalBays) * 0.91;
      const toneA = i % 3 === 0 ? '#DCD6CB' : i % 3 === 1 ? '#CFC8BA' : '#C4BEB0';
      const toneB = i % 2 === 0 ? '#D8D2C6' : '#CBC4B6';

      if (!isPortalAngle(midTheta)) {
        lowBays.push({ theta: midTheta, x: mCos * lowR, z: mSin * lowR, w: lowW, color: toneA });
      }
      midBays.push({ theta: midTheta, x: mCos * midR, z: mSin * midR, w: midW, color: toneB });
      upBays.push({ theta: midTheta, x: mCos * upR, z: mSin * upR, w: upW, color: toneA });
      galleries.push({ theta: midTheta, x: mCos * (midR - 1.0), z: mSin * (midR - 1.0), w: midW * 0.94, y: 18.8 });
      galleries.push({ theta: midTheta, x: mCos * (upR - 1.1), z: mSin * (upR - 1.1), w: upW * 0.94, y: 29.0 });
    }

    return { ribs, lowBays, midBays, upBays, galleries, portalAngles, lowR, midR, upR };
  }, [aspectZ]);

  const resources = useMemo(() => {
    const buildRing = (innerR: number, outerR: number, height: number) => {
      const shape = new THREE.Shape();
      shape.absellipse(0, 0, outerR, outerR * aspectZ, 0, Math.PI * 2, false, 0);
      const hole = new THREE.Path();
      hole.absellipse(0, 0, innerR, innerR * aspectZ, 0, Math.PI * 2, true, 0);
      shape.holes.push(hole);
      const geo = new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false, curveSegments: 96 });
      geo.rotateX(-Math.PI / 2);
      return geo;
    };

    const makeBannerTexture = (title: string, subtitle: string, accent: string) => {
      if (typeof document === 'undefined') return null;
      const canvas = document.createElement('canvas');
      canvas.width = 1024;
      canvas.height = 160;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;

      ctx.fillStyle = '#0F172A';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = accent;
      ctx.fillRect(0, 0, canvas.width, 12);
      ctx.fillRect(0, canvas.height - 12, canvas.width, 12);

      ctx.font = 'bold 58px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillStyle = '#F8FAFC';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(title, canvas.width / 2, subtitle ? 68 : 82);

      if (subtitle) {
        ctx.font = '600 28px "JetBrains Mono", ui-monospace, monospace';
        ctx.fillStyle = '#FCD34D';
        ctx.fillText(subtitle, canvas.width / 2, 122);
      }

      const tex = new THREE.CanvasTexture(canvas);
      tex.anisotropy = 4;
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.needsUpdate = true;
      return tex;
    };

    // Stepped concentric plinth & setback ring slabs (lower -> middle -> upper)
    const plinthLowGeo = buildRing(104, 152, 0.58);
    const plinthHighGeo = buildRing(106, 141, 0.88);
    const slabLowGeo = buildRing(111.5, 117.5, 1.35);
    const slabMidGeo = buildRing(120.5, 127.0, 1.5);
    const slabCrownGeo = buildRing(130.5, 136.8, 1.75);

    // Segmented curved canopy arcs (shallow radial overhang keeping open-air bowl tiers visible!)
    const canopyPositions: number[] = [];
    const strutPositions: number[] = [];
    const canopyArcs: Array<{ start: number; end: number; innerR: number; outerR: number; innerY: number; outerY: number; segs: number }> = [
      // Dr. B.C. Roy Club House arched canopy
      { start: Math.PI * 1.36, end: Math.PI * 1.64, innerR: 118.5, outerR: 136.0, innerY: 36.8, outerY: 34.4, segs: 12 },
      // Blocks B–D / Sourav Ganguly segmented arc (with visible sky gap between ends)
      { start: Math.PI * 1.76, end: Math.PI * 2.16, innerR: 121.0, outerR: 136.0, innerY: 38.0, outerY: 35.6, segs: 14 },
      // High Court End segmented arc
      { start: Math.PI * 0.34, end: Math.PI * 0.66, innerR: 121.5, outerR: 136.0, innerY: 38.0, outerY: 35.6, segs: 12 },
      // Blocks J–L / Jagmohan Dalmiya segmented arc
      { start: Math.PI * 0.84, end: Math.PI * 1.24, innerR: 121.0, outerR: 136.0, innerY: 38.0, outerY: 35.6, segs: 14 },
    ];

    const arcPt = (theta: number, r: number, y: number): [number, number, number] => [
      Math.cos(theta) * r,
      y,
      Math.sin(theta) * r * aspectZ,
    ];

    for (const arc of canopyArcs) {
      const sweep = arc.end - arc.start;
      for (let i = 0; i < arc.segs; i++) {
        const t0 = arc.start + (i / arc.segs) * sweep;
        const tm = arc.start + ((i + 0.5) / arc.segs) * sweep;
        const t1 = arc.start + ((i + 1) / arc.segs) * sweep;
        const crown = 0.85; // subtle vaulted arch per bay

        const i0 = arcPt(t0, arc.innerR, arc.innerY - 0.25);
        const im = arcPt(tm, arc.innerR, arc.innerY + crown);
        const i1 = arcPt(t1, arc.innerR, arc.innerY - 0.25);
        const o0 = arcPt(t0, arc.outerR, arc.outerY - 0.2);
        const om = arcPt(tm, arc.outerR, arc.outerY + crown * 0.6);
        const o1 = arcPt(t1, arc.outerR, arc.outerY - 0.2);

        canopyPositions.push(...i0, ...im, ...om, ...i0, ...om, ...o0);
        canopyPositions.push(...im, ...i1, ...o1, ...im, ...o1, ...om);

        // Diagonal steel strut & radial rib support back to upper facade cornice
        const ribBase = arcPt(t0, 134.8, 32.8);
        const ribBack = arcPt(t0, 134.8, 25.0);
        const ribMid = arcPt(t0, (arc.innerR + arc.outerR) * 0.5, (arc.innerY + arc.outerY) * 0.5 - 0.15);
        const ribTip = arcPt(t0, arc.innerR, arc.innerY - 0.25);
        const ribOuter = arcPt(t0, arc.outerR, arc.outerY - 0.2);

        strutPositions.push(...ribOuter, ...ribTip); // main radial rafter
        strutPositions.push(...ribBase, ...ribOuter); // rear upright tie
        strutPositions.push(...ribBase, ...ribMid); // forward diagonal knee strut
        strutPositions.push(...ribBack, ...ribOuter); // lower back diagonal brace
      }
      // Close final bay rib
      const te = arc.end;
      strutPositions.push(...arcPt(te, arc.outerR, arc.outerY - 0.2), ...arcPt(te, arc.innerR, arc.innerY - 0.25));
      strutPositions.push(...arcPt(te, 134.8, 32.8), ...arcPt(te, (arc.innerR + arc.outerR) * 0.5, (arc.innerY + arc.outerY) * 0.5 - 0.15));
    }

    const canopyGeo = new THREE.BufferGeometry();
    canopyGeo.setAttribute('position', new THREE.Float32BufferAttribute(canopyPositions, 3));
    canopyGeo.computeVertexNormals();

    const strutsGeo = new THREE.BufferGeometry();
    strutsGeo.setAttribute('position', new THREE.Float32BufferAttribute(strutPositions, 3));

    const ribGeo = new THREE.BoxGeometry(1.15, 1, 2.8);
    const lowBayGeo = new THREE.BoxGeometry(1, 9.2, 1.4);
    const midBayGeo = new THREE.BoxGeometry(1, 6.2, 1.4);
    const upBayGeo = new THREE.BoxGeometry(1, 5.4, 1.4);
    const galleryGeo = new THREE.BoxGeometry(1, 3.8, 0.85);

    const clubBannerTex = makeBannerTexture('DR. B.C. ROY CLUB HOUSE', 'MEMBERS & HOSPITALITY', '#D97706');
    const crownBannerTex = makeBannerTexture('EDEN GARDENS', 'KOLKATA • CAB', '#0D9488');

    const plinthMat = new THREE.MeshStandardMaterial({ color: '#94A3B8', roughness: 0.9 });
    const apronMat = new THREE.MeshStandardMaterial({ color: '#CBD5E1', roughness: 0.82 });
    const slabMat = new THREE.MeshStandardMaterial({ color: '#DDD7CB', roughness: 0.76 });
    const ribMat = new THREE.MeshStandardMaterial({ color: '#64748B', roughness: 0.56, metalness: 0.36 });
    const bayMat = new THREE.MeshStandardMaterial({ roughness: 0.78, metalness: 0.06 });
    const galleryMat = new THREE.MeshStandardMaterial({ color: '#172554', roughness: 0.62, metalness: 0.3 });
    const edenBlueMat = new THREE.MeshStandardMaterial({ color: '#1E3A8A', roughness: 0.4, metalness: 0.36 });
    const canopyMat = new THREE.MeshStandardMaterial({
      color: isNight ? '#E2E8F0' : '#F8FAFC',
      roughness: 0.38,
      metalness: 0.14,
      side: THREE.DoubleSide,
    });
    const strutMat = new THREE.LineBasicMaterial({ color: '#64748B' });
    const portalVoidMat = new THREE.MeshStandardMaterial({ color: '#080C14', roughness: 0.95 });
    const goldTrimMat = new THREE.MeshStandardMaterial({
      color: '#D97706',
      emissive: '#D97706',
      emissiveIntensity: isNight ? 0.85 : 0.16,
      roughness: 0.32,
    });
    const curtainGlassMat = new THREE.MeshStandardMaterial({
      color: isNight ? '#93C5FD' : '#1D4ED8',
      emissive: isNight ? '#1D4ED8' : '#0284C7',
      emissiveIntensity: isNight ? 0.72 : 0.22,
      roughness: 0.12,
      metalness: 0.82,
    });
    const warmWindowMat = new THREE.MeshStandardMaterial({
      color: isNight ? '#FEF3C7' : '#38BDF8',
      emissive: isNight ? '#F59E0B' : '#0369A1',
      emissiveIntensity: isNight ? 0.85 : 0.18,
      roughness: 0.14,
      metalness: 0.76,
    });
    const clubBannerMat = clubBannerTex ? new THREE.MeshBasicMaterial({ map: clubBannerTex }) : null;
    const crownBannerMat = crownBannerTex ? new THREE.MeshBasicMaterial({ map: crownBannerTex }) : null;

    return {
      plinthLowGeo,
      plinthHighGeo,
      slabLowGeo,
      slabMidGeo,
      slabCrownGeo,
      canopyGeo,
      strutsGeo,
      ribGeo,
      lowBayGeo,
      midBayGeo,
      upBayGeo,
      galleryGeo,
      clubBannerTex,
      crownBannerTex,
      plinthMat,
      apronMat,
      slabMat,
      ribMat,
      bayMat,
      galleryMat,
      edenBlueMat,
      canopyMat,
      strutMat,
      portalVoidMat,
      goldTrimMat,
      curtainGlassMat,
      warmWindowMat,
      clubBannerMat,
      crownBannerMat,
    };
  }, [aspectZ, isNight]);

  useEffect(() => {
    return () => {
      resources.plinthLowGeo.dispose();
      resources.plinthHighGeo.dispose();
      resources.slabLowGeo.dispose();
      resources.slabMidGeo.dispose();
      resources.slabCrownGeo.dispose();
      resources.canopyGeo.dispose();
      resources.strutsGeo.dispose();
      resources.ribGeo.dispose();
      resources.lowBayGeo.dispose();
      resources.midBayGeo.dispose();
      resources.upBayGeo.dispose();
      resources.galleryGeo.dispose();
      resources.clubBannerTex?.dispose();
      resources.crownBannerTex?.dispose();
      resources.plinthMat.dispose();
      resources.apronMat.dispose();
      resources.slabMat.dispose();
      resources.ribMat.dispose();
      resources.bayMat.dispose();
      resources.galleryMat.dispose();
      resources.edenBlueMat.dispose();
      resources.canopyMat.dispose();
      resources.strutMat.dispose();
      resources.portalVoidMat.dispose();
      resources.goldTrimMat.dispose();
      resources.curtainGlassMat.dispose();
      resources.warmWindowMat.dispose();
      resources.clubBannerMat?.dispose();
      resources.crownBannerMat?.dispose();
    };
  }, [resources]);

  useEffect(() => {
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    if (ribMeshRef.current) {
      layout.ribs.forEach((r, i) => {
        dummy.position.set(r.x, 22.0 + r.h * 0.5, r.z);
        dummy.rotation.set(0, -r.theta + Math.PI / 2, 0);
        dummy.scale.set(1, r.h, 1);
        dummy.updateMatrix();
        ribMeshRef.current!.setMatrixAt(i, dummy.matrix);
      });
      ribMeshRef.current.instanceMatrix.needsUpdate = true;
    }

    const populateBays = (
      mesh: THREE.InstancedMesh | null,
      items: Array<{ theta: number; x: number; z: number; w: number; color: string }>,
      centerY: number,
    ) => {
      if (!mesh) return;
      items.forEach((b, i) => {
        dummy.position.set(b.x, centerY, b.z);
        dummy.rotation.set(0, -b.theta + Math.PI / 2, 0);
        dummy.scale.set(b.w, 1, 1);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        color.set(b.color);
        mesh.setColorAt(i, color);
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    };

    populateBays(lowBayMeshRef.current, layout.lowBays, 5.4);
    populateBays(midBayMeshRef.current, layout.midBays, 14.2);
    populateBays(upBayMeshRef.current, layout.upBays, 25.0);

    if (galleryMeshRef.current) {
      layout.galleries.forEach((g, i) => {
        dummy.position.set(g.x, g.y, g.z);
        dummy.rotation.set(0, -g.theta + Math.PI / 2, 0);
        dummy.scale.set(g.w, 1, 1);
        dummy.updateMatrix();
        galleryMeshRef.current!.setMatrixAt(i, dummy.matrix);
      });
      galleryMeshRef.current.instanceMatrix.needsUpdate = true;
    }
  }, [layout]);

  const pavTheta = Math.PI * 1.5;
  const pavR = 133.5;
  const pavX = Math.cos(pavTheta) * pavR;
  const pavZ = Math.sin(pavTheta) * pavR * aspectZ;
  const pavRotY = -pavTheta + Math.PI / 2;

  return (
    <group name="eden-gardens-exterior-shell">
      {/* Grounded two-step concourse plinth & broad pedestrian apron */}
      <mesh geometry={resources.plinthLowGeo} material={resources.plinthMat} position={[0, 0.02, 0]} receiveShadow />
      <mesh geometry={resources.plinthHighGeo} material={resources.apronMat} position={[0, 0.04, 0]} receiveShadow />

      {/* Three visibly stepped concentric setback ring slabs (lower 114 -> mid 123.5 -> upper 133.4) */}
      <mesh geometry={resources.slabLowGeo} material={resources.slabMat} position={[0, 10.6, 0]} castShadow receiveShadow />
      <mesh geometry={resources.slabMidGeo} material={resources.slabMat} position={[0, 21.4, 0]} castShadow receiveShadow />
      <mesh geometry={resources.slabCrownGeo} material={resources.slabMat} position={[0, 32.8, 0]} castShadow receiveShadow />

      {/* Stepped precast facade bays, upper vertical structural ribs & recessed Eden-blue galleries */}
      <instancedMesh
        ref={lowBayMeshRef}
        geometry={resources.lowBayGeo}
        material={resources.bayMat}
        args={[undefined, undefined, layout.lowBays.length]}
        castShadow
        receiveShadow
      />
      <instancedMesh
        ref={midBayMeshRef}
        geometry={resources.midBayGeo}
        material={resources.bayMat}
        args={[undefined, undefined, layout.midBays.length]}
        castShadow
        receiveShadow
      />
      <instancedMesh
        ref={upBayMeshRef}
        geometry={resources.upBayGeo}
        material={resources.bayMat}
        args={[undefined, undefined, layout.upBays.length]}
        castShadow
        receiveShadow
      />
      <instancedMesh
        ref={ribMeshRef}
        geometry={resources.ribGeo}
        material={resources.ribMat}
        args={[undefined, undefined, layout.ribs.length]}
        castShadow
        receiveShadow
      />
      <instancedMesh
        ref={galleryMeshRef}
        geometry={resources.galleryGeo}
        material={resources.galleryMat}
        args={[undefined, undefined, layout.galleries.length]}
        receiveShadow
      />

      {/* Segmented curved canopy arcs & diagonal strut/rib supports (open-air tiers stay visible!) */}
      <mesh geometry={resources.canopyGeo} material={resources.canopyMat} castShadow receiveShadow />
      <lineSegments geometry={resources.strutsGeo} material={resources.strutMat} />

      {/* 8 Recessed perimeter gate portals aligned cleanly with the lower setback ring */}
      {layout.portalAngles.map((theta, idx) => {
        const pr = layout.lowR + 0.8;
        const px = Math.cos(theta) * pr;
        const pz = Math.sin(theta) * pr * aspectZ;
        const rotY = -theta + Math.PI / 2;
        return (
          <group key={`eden-portal-${idx}`} position={[px, 0.88, pz]} rotation={[0, rotY, 0]}>
            <mesh material={resources.portalVoidMat} position={[0, 3.6, -0.4]}>
              <boxGeometry args={[11.2, 7.2, 2.4]} />
            </mesh>
            <mesh material={resources.edenBlueMat} position={[0, 7.6, 2.1]} castShadow>
              <boxGeometry args={[13.6, 0.88, 5.2]} />
            </mesh>
            <mesh material={resources.slabMat} position={[-6.3, 3.8, 0.7]} castShadow>
              <boxGeometry args={[1.4, 7.6, 2.6]} />
            </mesh>
            <mesh material={resources.slabMat} position={[6.3, 3.8, 0.7]} castShadow>
              <boxGeometry args={[1.4, 7.6, 2.6]} />
            </mesh>
            <mesh material={resources.goldTrimMat} position={[0, 7.85, 4.75]}>
              <boxGeometry args={[12.0, 0.34, 0.22]} />
            </mesh>
          </group>
        );
      })}

      {/* Prominent Dr. B.C. Roy Club House: blue-glazed curtain wall, mullion grid & fascia banners */}
      <group position={[pavX, 0.88, pavZ]} rotation={[0, pavRotY, 0]} name="bc-roy-club-house-massing">
        {/* Stepped heritage concrete side wings & base */}
        <mesh material={resources.slabMat} position={[0, 9.8, 3.2]} castShadow receiveShadow>
          <boxGeometry args={[78, 19.6, 14.4]} />
        </mesh>
        <mesh material={resources.apronMat} position={[0, 25.0, 1.4]} castShadow receiveShadow>
          <boxGeometry args={[70, 11.4, 12.2]} />
        </mesh>
        <mesh material={resources.slabMat} position={[0, 34.8, -0.4]} castShadow receiveShadow>
          <boxGeometry args={[56, 8.2, 10.0]} />
        </mesh>

        {/* Prominent full-width blue-glazed curtain-wall facade */}
        <mesh material={resources.curtainGlassMat} position={[0, 13.8, 10.6]}>
          <boxGeometry args={[70, 10.8, 0.45]} />
        </mesh>
        <mesh material={resources.curtainGlassMat} position={[0, 25.4, 7.7]}>
          <boxGeometry args={[64, 9.4, 0.45]} />
        </mesh>
        <mesh material={resources.warmWindowMat} position={[0, 35.0, 4.8]}>
          <boxGeometry args={[50, 5.2, 0.45]} />
        </mesh>

        {/* Crisp vertical aluminum mullion grid */}
        {[-32, -25.6, -19.2, -12.8, -6.4, 0, 6.4, 12.8, 19.2, 25.6, 32].map((mx) => (
          <mesh key={`mull-v-${mx}`} material={resources.ribMat} position={[mx, 21.8, 10.85]}>
            <boxGeometry args={[0.55, 29.0, 0.65]} />
          </mesh>
        ))}
        {/* Horizontal spandrel mullions dividing curtain wall */}
        {[11.0, 16.4, 20.6, 25.4, 30.2].map((my) => (
          <mesh key={`mull-h-${my}`} material={resources.edenBlueMat} position={[0, my, 10.75]}>
            <boxGeometry args={[71.5, 0.72, 0.7]} />
          </mesh>
        ))}

        {/* Projecting cornice & roof overhang */}
        <mesh material={resources.edenBlueMat} position={[0, 39.5, 1.2]} castShadow>
          <boxGeometry args={[60, 1.5, 14.5]} />
        </mesh>
        <mesh material={resources.goldTrimMat} position={[0, 39.75, 8.55]}>
          <boxGeometry args={[56, 0.48, 0.25]} />
        </mesh>

        {/* Crisp CanvasTexture Club House & Crown Fascia Banner Panels */}
        {resources.clubBannerMat && (
          <mesh material={resources.clubBannerMat} position={[0, 19.9, 11.2]}>
            <planeGeometry args={[50, 4.0]} />
          </mesh>
        )}
        {resources.crownBannerMat && (
          <mesh material={resources.crownBannerMat} position={[0, 37.8, 8.65]}>
            <planeGeometry args={[36, 3.2]} />
          </mesh>
        )}
      </group>
    </group>
  );
}

/**
 * Tapered 4-chord lattice floodlight mast with angled multi-panel LED heads
 * specifically for Eden Gardens' 4 iconic high-mast towers.
 */
function EdenTaperedFloodlightMast({
  position,
  rotationY,
  height,
  isNight,
}: {
  position: readonly [number, number, number];
  rotationY: number;
  height: number;
  isNight: boolean;
}) {
  const resources = useMemo(() => {
    const pts: number[] = [];
    const baseHalf = 3.2;
    const topHalf = 1.15;
    const levels = 12;

    const corner = (level: number, sx: number, sz: number): [number, number, number] => {
      const f = level / levels;
      const half = THREE.MathUtils.lerp(baseHalf, topHalf, f);
      return [sx * half, f * height, sz * half];
    };

    const signs: Array<[number, number]> = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ];

    // 4 tapered corner chords
    for (const [sx, sz] of signs) {
      pts.push(...corner(0, sx, sz), ...corner(levels, sx, sz));
    }
    // Horizontal girts & alternating X-bracing diagonals on all 4 faces
    for (let i = 0; i < levels; i++) {
      for (let f = 0; f < 4; f++) {
        const [ax, az] = signs[f];
        const [bx, bz] = signs[(f + 1) % 4];
        pts.push(...corner(i + 1, ax, az), ...corner(i + 1, bx, bz));
        pts.push(...corner(i, ax, az), ...corner(i + 1, bx, bz));
        pts.push(...corner(i, bx, bz), ...corner(i + 1, ax, az));
      }
    }

    const latticeGeo = new THREE.BufferGeometry();
    latticeGeo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    const latticeMat = new THREE.LineBasicMaterial({ color: '#94A3B8' });
    const steelMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.42, metalness: 0.82 });
    const concreteMat = new THREE.MeshStandardMaterial({ color: '#94A3B8', roughness: 0.88 });
    const ledMat = new THREE.MeshStandardMaterial({
      color: '#F8FAFC',
      emissive: '#E0F2FE',
      emissiveIntensity: isNight ? 3.4 : 0.2,
      toneMapped: false,
    });

    return { latticeGeo, latticeMat, steelMat, concreteMat, ledMat };
  }, [height, isNight]);

  useEffect(() => {
    return () => {
      resources.latticeGeo.dispose();
      resources.latticeMat.dispose();
      resources.steelMat.dispose();
      resources.concreteMat.dispose();
      resources.ledMat.dispose();
    };
  }, [resources]);

  return (
    <group position={[position[0], position[1], position[2]]} rotation={[0, rotationY, 0]}>
      {/* Grounded concrete pier pedestal */}
      <mesh material={resources.concreteMat} position={[0, 1.4, 0]} castShadow receiveShadow>
        <boxGeometry args={[7.4, 2.8, 7.4]} />
      </mesh>
      {/* Tapered 4-chord cross-braced lattice shaft */}
      <lineSegments geometry={resources.latticeGeo} material={resources.latticeMat} />
      {/* Mid-height & top maintenance catwalk collars */}
      <mesh material={resources.steelMat} position={[0, height * 0.56, 0]}>
        <boxGeometry args={[4.4, 0.45, 4.4]} />
      </mesh>
      <mesh material={resources.steelMat} position={[0, height + 0.3, 0]}>
        <boxGeometry args={[6.4, 0.6, 3.8]} />
      </mesh>

      {/* Angled multi-panel LED head array tilted downward toward the pitch */}
      <group position={[0, height + 3.4, 1.2]} rotation={[0.38, 0, 0]}>
        {/* Center steel backing frame */}
        <mesh material={resources.steelMat} position={[0, 0, -0.5]}>
          <boxGeometry args={[14.8, 7.6, 0.7]} />
        </mesh>
        {/* 3 stacked rows x 2 angled wings of LED luminaire banks */}
        {[-2.2, 0, 2.2].map((ry, rIdx) => (
          <group key={rIdx} position={[0, ry, 0]}>
            <mesh material={resources.ledMat} position={[-3.4, 0, 0.1]} rotation={[0, 0.12, 0]}>
              <boxGeometry args={[6.2, 1.7, 0.6]} />
            </mesh>
            <mesh material={resources.ledMat} position={[3.4, 0, 0.1]} rotation={[0, -0.12, 0]}>
              <boxGeometry args={[6.2, 1.7, 0.6]} />
            </mesh>
          </group>
        ))}
      </group>

      {isNight && (
        <mesh position={[0, height * 0.52, -26]} rotation={[0.92, 0, 0]}>
          <coneGeometry args={[25, 76, 14, 1, true]} />
          <meshBasicMaterial
            color="#CFE7FF"
            transparent
            opacity={0.048}
            side={THREE.DoubleSide}
            depthWrite={false}
          />
        </mesh>
      )}
    </group>
  );
}

/**
 * Refined M. Chinnaswamy Stadium exterior shell (Bengaluru):
 * 1. Prominent wide 400 kW angled rooftop solar PV canopy across the East / Boat Club
 *    upper stand arc using a high-res disposable CanvasTexture (deep indigo/navy
 *    monocrystalline cells, metallic busbar/frame lines, specular sheen) + frame ribs.
 * 2. Tighter organic bowl silhouette (3 stepped scalloped rings) with recessed
 *    crimson concourse galleries, Cubbon Park / MG-Road greenery apron beds, and
 *    cleanly framed gate portals.
 * 3. Z-fighting-free stepped KSCA Pavilion facade with crisp layered glazing,
 *    mullions, and recessed banner panels.
 *
 * Explicitly disposes every geometry, material, and CanvasTexture on unmount.
 */
function ChinnaswamyExteriorShell({
  spec,
  isNight,
  solarTexture,
}: {
  spec: StadiumArchitecturalSpec;
  isNight: boolean;
  solarTexture: THREE.Texture | null;
}) {
  const ribMeshRef = useRef<THREE.InstancedMesh>(null);
  const lowBayMeshRef = useRef<THREE.InstancedMesh>(null);
  const midBayMeshRef = useRef<THREE.InstancedMesh>(null);
  const upBayMeshRef = useRef<THREE.InstancedMesh>(null);
  const galleryMeshRef = useRef<THREE.InstancedMesh>(null);
  const planterMeshRef = useRef<THREE.InstancedMesh>(null);
  const shrubMeshRef = useRef<THREE.InstancedMesh>(null);
  const aspectZ = spec.aspectZ;

  // Gentle organic bowl modulation (tighter flanks, sculpted pavilion/corner shoulders)
  const organicR = (baseR: number, theta: number) =>
    baseR + Math.cos(theta * 2) * 1.15 + Math.cos(theta * 4) * 0.75;

  const layout = useMemo(() => {
    const lowR = 101.8;
    const midR = 111.2;
    const upR = 120.5;
    const totalBays = 72;

    const ribs: Array<{ theta: number; x: number; z: number; h: number }> = [];
    const lowBays: Array<{ theta: number; x: number; z: number; w: number; color: string }> = [];
    const midBays: Array<{ theta: number; x: number; z: number; w: number; color: string }> = [];
    const upBays: Array<{ theta: number; x: number; z: number; w: number; color: string }> = [];
    const galleries: Array<{ theta: number; x: number; z: number; w: number; y: number }> = [];
    const planters: Array<{ theta: number; x: number; z: number }> = [];

    const portalAngles = [0, Math.PI * 0.25, Math.PI * 0.5, Math.PI * 0.75, Math.PI, Math.PI * 1.25, Math.PI * 1.5, Math.PI * 1.75];
    const isPortalAngle = (theta: number) =>
      portalAngles.some((p) => {
        const diff = Math.abs(Math.atan2(Math.sin(theta - p), Math.cos(theta - p)));
        return diff < 0.048;
      });

    for (let i = 0; i < totalBays; i++) {
      const theta = (i / totalBays) * Math.PI * 2;
      const rUp = organicR(upR, theta);
      const isPavilion = theta > Math.PI * 1.28 && theta < Math.PI * 1.72;
      ribs.push({ theta, x: Math.cos(theta) * (rUp + 1.35), z: Math.sin(theta) * (rUp + 1.35) * aspectZ, h: isPavilion ? 12.6 : 11.4 });

      const midTheta = ((i + 0.5) / totalBays) * Math.PI * 2;
      const rLow = organicR(lowR, midTheta);
      const rMid = organicR(midR, midTheta);
      const rUpMid = organicR(upR, midTheta);
      const lowW = ((2 * Math.PI * rLow) / totalBays) * 0.91;
      const midW = ((2 * Math.PI * rMid) / totalBays) * 0.91;
      const upW = ((2 * Math.PI * rUpMid) / totalBays) * 0.91;
      const stone = i % 3 === 0 ? '#D6D3D1' : i % 3 === 1 ? '#A8A29E' : '#475569';
      const dark = i % 2 === 0 ? '#334155' : '#475569';

      if (!isPortalAngle(midTheta)) {
        lowBays.push({ theta: midTheta, x: Math.cos(midTheta) * rLow, z: Math.sin(midTheta) * rLow * aspectZ, w: lowW, color: stone });
        // Cubbon Park / MG-Road greenery planter beds tucked cleanly along the outer apron
        if (i % 3 === 0) {
          const pr = rMid + 17.5;
          planters.push({ theta: midTheta, x: Math.cos(midTheta) * pr, z: Math.sin(midTheta) * pr * aspectZ });
        }
      }
      midBays.push({ theta: midTheta, x: Math.cos(midTheta) * rMid, z: Math.sin(midTheta) * rMid * aspectZ, w: midW, color: dark });
      upBays.push({ theta: midTheta, x: Math.cos(midTheta) * rUpMid, z: Math.sin(midTheta) * rUpMid * aspectZ, w: upW, color: stone });
      galleries.push({ theta: midTheta, x: Math.cos(midTheta) * (rMid - 1.1), z: Math.sin(midTheta) * (rMid - 1.1) * aspectZ, w: midW * 0.94, y: 17.6 });
      galleries.push({ theta: midTheta, x: Math.cos(midTheta) * (rUpMid - 1.15), z: Math.sin(midTheta) * (rUpMid - 1.15) * aspectZ, w: upW * 0.94, y: 26.8 });
    }

    return { ribs, lowBays, midBays, upBays, galleries, planters, portalAngles, lowR, midR, upR };
  }, [aspectZ]);

  const resources = useMemo(() => {
    // Organic elliptical ring matching bowl scallop modulation
    const buildOrganicRing = (innerBase: number, outerBase: number, height: number, segs = 96) => {
      const shape = new THREE.Shape();
      for (let i = 0; i <= segs; i++) {
        const t = (i / segs) * Math.PI * 2;
        const r = organicR(outerBase, t);
        const x = Math.cos(t) * r;
        const y = Math.sin(t) * r * aspectZ;
        if (i === 0) shape.moveTo(x, y);
        else shape.lineTo(x, y);
      }
      const hole = new THREE.Path();
      for (let i = segs; i >= 0; i--) {
        const t = (i / segs) * Math.PI * 2;
        const r = organicR(innerBase, t);
        const x = Math.cos(t) * r;
        const y = Math.sin(t) * r * aspectZ;
        if (i === segs) hole.moveTo(x, y);
        else hole.lineTo(x, y);
      }
      shape.holes.push(hole);
      const geo = new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false, curveSegments: 1 });
      geo.rotateX(-Math.PI / 2);
      return geo;
    };

    const makeSolarPvTexture = () => {
      if (typeof document === 'undefined') return null;
      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 512;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;

      // Deep indigo/navy photovoltaic silicon cell backdrop
      ctx.fillStyle = '#0F1B3D';
      ctx.fillRect(0, 0, 512, 512);

      const cols = 4;
      const rows = 8;
      const cw = 512 / cols;
      const ch = 512 / rows;

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const g = ctx.createLinearGradient(c * cw, r * ch, (c + 1) * cw, (r + 1) * ch);
          g.addColorStop(0, '#1E3A8A');
          g.addColorStop(0.45, '#172554');
          g.addColorStop(1, '#0F172A');
          ctx.fillStyle = g;
          ctx.fillRect(c * cw + 4, r * ch + 4, cw - 8, ch - 8);

          // Fine metallic silver micro-busbars
          ctx.strokeStyle = 'rgba(203, 213, 225, 0.35)';
          ctx.lineWidth = 1.2;
          for (let b = 1; b <= 3; b++) {
            const bx = c * cw + (cw / 4) * b;
            ctx.beginPath();
            ctx.moveTo(bx, r * ch + 4);
            ctx.lineTo(bx, (r + 1) * ch - 4);
            ctx.stroke();
          }
        }
      }

      // Crisp metallic aluminum frame borders
      ctx.strokeStyle = '#CBD5E1';
      ctx.lineWidth = 4;
      for (let c = 0; c <= cols; c++) {
        ctx.beginPath();
        ctx.moveTo(c * cw, 0);
        ctx.lineTo(c * cw, 512);
        ctx.stroke();
      }
      for (let r = 0; r <= rows; r++) {
        ctx.beginPath();
        ctx.moveTo(0, r * ch);
        ctx.lineTo(512, r * ch);
        ctx.stroke();
      }

      const tex = new THREE.CanvasTexture(canvas);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(5, 2);
      tex.anisotropy = 4;
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.needsUpdate = true;
      return tex;
    };

    const makeBannerTexture = (title: string, subtitle: string, accent: string) => {
      if (typeof document === 'undefined') return null;
      const canvas = document.createElement('canvas');
      canvas.width = 1024;
      canvas.height = 160;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;

      ctx.fillStyle = '#18181B';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = accent;
      ctx.fillRect(0, 0, canvas.width, 12);
      ctx.fillRect(0, canvas.height - 12, canvas.width, 12);

      ctx.font = 'bold 54px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillStyle = '#FAF8F5';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(title, canvas.width / 2, 68);

      ctx.font = '600 28px "JetBrains Mono", ui-monospace, monospace';
      ctx.fillStyle = '#FCD34D';
      ctx.fillText(subtitle, canvas.width / 2, 122);

      const tex = new THREE.CanvasTexture(canvas);
      tex.anisotropy = 4;
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.needsUpdate = true;
      return tex;
    };

    const buildArcGeometry = (
      start: number,
      end: number,
      innerR: number,
      outerR: number,
      innerY: number,
      outerY: number,
      segs: number,
      withUvs = false,
      ridgeLift = 0.72,
    ) => {
      const positions: number[] = [];
      const uvs: number[] = [];
      const pt = (theta: number, r: number, y: number): [number, number, number] => [
        Math.cos(theta) * r,
        y,
        Math.sin(theta) * r * aspectZ,
      ];
      const sweep = end - start;
      for (let i = 0; i < segs; i++) {
        const t0 = start + (i / segs) * sweep;
        const tm = start + ((i + 0.5) / segs) * sweep;
        const t1 = start + ((i + 1) / segs) * sweep;

        const i0 = pt(t0, innerR, innerY - 0.2);
        const im = pt(tm, innerR, innerY + ridgeLift);
        const i1 = pt(t1, innerR, innerY - 0.2);
        const o0 = pt(t0, outerR, outerY - 0.15);
        const om = pt(tm, outerR, outerY + ridgeLift * 0.55);
        const o1 = pt(t1, outerR, outerY - 0.15);

        positions.push(...i0, ...im, ...om, ...i0, ...om, ...o0);
        positions.push(...im, ...i1, ...o1, ...im, ...o1, ...om);

        if (withUvs) {
          const u0 = i / segs;
          const um = (i + 0.5) / segs;
          const u1 = (i + 1) / segs;
          uvs.push(u0, 0, um, 0, um, 1, u0, 0, um, 1, u0, 1);
          uvs.push(um, 0, u1, 0, u1, 1, um, 0, u1, 1, um, 1);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      if (withUvs) {
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      }
      geo.computeVertexNormals();
      return geo;
    };

    const plinthLowGeo = buildOrganicRing(91, 138.5, 0.55);
    const plinthHighGeo = buildOrganicRing(93, 127.5, 0.85);
    const slabLowGeo = buildOrganicRing(99.5, 105.0, 1.3);
    const slabMidGeo = buildOrganicRing(108.5, 114.6, 1.45);
    const slabCrownGeo = buildOrganicRing(117.6, 124.2, 1.65);

    // Wide unmistakable 400 kW solar PV canopy across the East / Boat Club stand arc (23.5m radial span!)
    const pavArcGeo = buildArcGeometry(Math.PI * 1.34, Math.PI * 1.66, 107.5, 123.5, 34.4, 32.0, 12);
    const dravidArcGeo = buildArcGeometry(Math.PI * 0.34, Math.PI * 0.66, 108.5, 123.5, 35.0, 32.6, 12);
    const westArcGeo = buildArcGeometry(Math.PI * 0.82, Math.PI * 1.20, 108.0, 123.5, 35.0, 32.6, 14);
    const solarArcGeo = buildArcGeometry(Math.PI * 1.74, Math.PI * 2.24, 103.0, 126.5, 36.2, 31.8, 20, true, 0.45);

    // Batched diagonal canopy strut ribs + metallic solar PV frame busbars
    const strutPts: number[] = [];
    const solarFramePts: number[] = [];
    const p3 = (t: number, r: number, y: number): [number, number, number] => [
      Math.cos(t) * r,
      y,
      Math.sin(t) * r * aspectZ,
    ];

    const whiteArcs = [
      { start: Math.PI * 1.34, end: Math.PI * 1.66, innerR: 107.5, outerR: 123.5, innerY: 34.4, outerY: 32.0, segs: 12 },
      { start: Math.PI * 0.34, end: Math.PI * 0.66, innerR: 108.5, outerR: 123.5, innerY: 35.0, outerY: 32.6, segs: 12 },
      { start: Math.PI * 0.82, end: Math.PI * 1.20, innerR: 108.0, outerR: 123.5, innerY: 35.0, outerY: 32.6, segs: 14 },
    ];
    for (const a of whiteArcs) {
      for (let i = 0; i <= a.segs; i++) {
        const t = a.start + (i / a.segs) * (a.end - a.start);
        strutPts.push(...p3(t, a.outerR, a.outerY - 0.15), ...p3(t, a.innerR, a.innerY - 0.2));
        strutPts.push(...p3(t, 122.0, 29.8), ...p3(t, (a.innerR + a.outerR) * 0.5, (a.innerY + a.outerY) * 0.5 - 0.15));
        strutPts.push(...p3(t, 122.0, 23.0), ...p3(t, a.outerR, a.outerY - 0.15));
      }
    }

    // Prominent solar PV support trusses + crisp top metallic frame grid
    const sStart = Math.PI * 1.74;
    const sEnd = Math.PI * 2.24;
    const sSegs = 20;
    for (let i = 0; i <= sSegs; i++) {
      const t = sStart + (i / sSegs) * (sEnd - sStart);
      strutPts.push(...p3(t, 126.5, 31.65), ...p3(t, 103.0, 36.0));
      strutPts.push(...p3(t, 122.2, 29.8), ...p3(t, 114.8, 33.8));
      strutPts.push(...p3(t, 122.2, 22.8), ...p3(t, 126.5, 31.65));
      // Raised silver frame rafters right on top of the PV glass
      solarFramePts.push(...p3(t, 126.5, 32.02), ...p3(t, 103.0, 36.42));
      if (i < sSegs) {
        const tn = sStart + ((i + 1) / sSegs) * (sEnd - sStart);
        for (const frac of [0, 0.33, 0.66, 1]) {
          const rf = THREE.MathUtils.lerp(103.0, 126.5, frac);
          const yf = THREE.MathUtils.lerp(36.45, 32.05, frac);
          solarFramePts.push(...p3(t, rf, yf), ...p3(tn, rf, yf));
        }
      }
    }

    const strutsGeo = new THREE.BufferGeometry();
    strutsGeo.setAttribute('position', new THREE.Float32BufferAttribute(strutPts, 3));
    const solarFrameGeo = new THREE.BufferGeometry();
    solarFrameGeo.setAttribute('position', new THREE.Float32BufferAttribute(solarFramePts, 3));

    const ribGeo = new THREE.BoxGeometry(1.1, 1, 2.55);
    const lowBayGeo = new THREE.BoxGeometry(1, 8.6, 1.35);
    const midBayGeo = new THREE.BoxGeometry(1, 5.8, 1.35);
    const upBayGeo = new THREE.BoxGeometry(1, 5.0, 1.35);
    const galleryGeo = new THREE.BoxGeometry(1, 3.6, 0.8);
    const planterGeo = new THREE.BoxGeometry(7.2, 0.85, 3.2);
    const shrubGeo = new THREE.DodecahedronGeometry(1.65, 0);

    const solarPvTex = makeSolarPvTexture();
    const kscaBannerTex = makeBannerTexture('KSCA PAVILION • P1–P4', 'M. CHINNASWAMY STADIUM', '#DC2626');
    const crownBannerTex = makeBannerTexture('CHINNASWAMY • BENGALURU', '400 kW SOLAR ARENA', '#F59E0B');

    const plinthMat = new THREE.MeshStandardMaterial({ color: '#64748B', roughness: 0.9 });
    const apronMat = new THREE.MeshStandardMaterial({ color: '#94A3B8', roughness: 0.84 });
    const slabMat = new THREE.MeshStandardMaterial({ color: '#D6D3D1', roughness: 0.78 });
    const ribMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.5, metalness: 0.48 });
    const bayMat = new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0.08 });
    const galleryMat = new THREE.MeshStandardMaterial({ color: '#7F1D1D', roughness: 0.62, metalness: 0.25 });
    const crimsonMat = new THREE.MeshStandardMaterial({ color: '#991B1B', roughness: 0.42, metalness: 0.3 });
    const portalVoidMat = new THREE.MeshStandardMaterial({ color: '#090D16', roughness: 0.95 });
    const planterMat = new THREE.MeshStandardMaterial({ color: '#CBD5E1', roughness: 0.86 });
    const shrubMat = new THREE.MeshStandardMaterial({ color: isNight ? '#14532D' : '#15803D', roughness: 0.88 });
    const goldMat = new THREE.MeshStandardMaterial({
      color: '#F59E0B',
      emissive: '#D97706',
      emissiveIntensity: isNight ? 0.9 : 0.18,
      roughness: 0.3,
    });
    const canopyMat = new THREE.MeshStandardMaterial({
      color: isNight ? '#E2E8F0' : '#F8FAFC',
      roughness: 0.38,
      metalness: 0.14,
      side: THREE.DoubleSide,
    });
    const solarMat = new THREE.MeshStandardMaterial({
      map: solarPvTex ?? solarTexture ?? undefined,
      color: '#FFFFFF',
      roughness: 0.16,
      metalness: 0.86,
      emissive: '#0F172A',
      emissiveIntensity: isNight ? 0.18 : 0.04,
      side: THREE.DoubleSide,
    });
    const strutMat = new THREE.LineBasicMaterial({ color: '#64748B' });
    const solarFrameMat = new THREE.LineBasicMaterial({ color: '#CBD5E1' });
    const glassMat = new THREE.MeshStandardMaterial({
      color: isNight ? '#FEF3C7' : '#94A3B8',
      emissive: isNight ? '#F59E0B' : '#991B1B',
      emissiveIntensity: isNight ? 0.72 : 0.12,
      roughness: 0.14,
      metalness: 0.8,
    });
    const kscaBannerMat = kscaBannerTex ? new THREE.MeshBasicMaterial({ map: kscaBannerTex }) : null;
    const crownBannerMat = crownBannerTex ? new THREE.MeshBasicMaterial({ map: crownBannerTex }) : null;

    return {
      plinthLowGeo,
      plinthHighGeo,
      slabLowGeo,
      slabMidGeo,
      slabCrownGeo,
      pavArcGeo,
      dravidArcGeo,
      westArcGeo,
      solarArcGeo,
      strutsGeo,
      solarFrameGeo,
      ribGeo,
      lowBayGeo,
      midBayGeo,
      upBayGeo,
      galleryGeo,
      planterGeo,
      shrubGeo,
      solarPvTex,
      kscaBannerTex,
      crownBannerTex,
      plinthMat,
      apronMat,
      slabMat,
      ribMat,
      bayMat,
      galleryMat,
      crimsonMat,
      portalVoidMat,
      planterMat,
      shrubMat,
      goldMat,
      canopyMat,
      solarMat,
      strutMat,
      solarFrameMat,
      glassMat,
      kscaBannerMat,
      crownBannerMat,
    };
  }, [aspectZ, isNight, solarTexture]);

  useEffect(() => {
    return () => {
      resources.plinthLowGeo.dispose();
      resources.plinthHighGeo.dispose();
      resources.slabLowGeo.dispose();
      resources.slabMidGeo.dispose();
      resources.slabCrownGeo.dispose();
      resources.pavArcGeo.dispose();
      resources.dravidArcGeo.dispose();
      resources.westArcGeo.dispose();
      resources.solarArcGeo.dispose();
      resources.strutsGeo.dispose();
      resources.solarFrameGeo.dispose();
      resources.ribGeo.dispose();
      resources.lowBayGeo.dispose();
      resources.midBayGeo.dispose();
      resources.upBayGeo.dispose();
      resources.galleryGeo.dispose();
      resources.planterGeo.dispose();
      resources.shrubGeo.dispose();
      resources.solarPvTex?.dispose();
      resources.kscaBannerTex?.dispose();
      resources.crownBannerTex?.dispose();
      resources.plinthMat.dispose();
      resources.apronMat.dispose();
      resources.slabMat.dispose();
      resources.ribMat.dispose();
      resources.bayMat.dispose();
      resources.galleryMat.dispose();
      resources.crimsonMat.dispose();
      resources.portalVoidMat.dispose();
      resources.planterMat.dispose();
      resources.shrubMat.dispose();
      resources.goldMat.dispose();
      resources.canopyMat.dispose();
      resources.solarMat.dispose();
      resources.strutMat.dispose();
      resources.solarFrameMat.dispose();
      resources.glassMat.dispose();
      resources.kscaBannerMat?.dispose();
      resources.crownBannerMat?.dispose();
    };
  }, [resources]);

  useEffect(() => {
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    if (ribMeshRef.current) {
      layout.ribs.forEach((r, i) => {
        dummy.position.set(r.x, 19.6 + r.h * 0.5, r.z);
        dummy.rotation.set(0, -r.theta + Math.PI / 2, 0);
        dummy.scale.set(1, r.h, 1);
        dummy.updateMatrix();
        ribMeshRef.current!.setMatrixAt(i, dummy.matrix);
      });
      ribMeshRef.current.instanceMatrix.needsUpdate = true;
    }

    const fill = (
      mesh: THREE.InstancedMesh | null,
      items: Array<{ theta: number; x: number; z: number; w: number; color: string }>,
      y: number,
    ) => {
      if (!mesh) return;
      items.forEach((b, i) => {
        dummy.position.set(b.x, y, b.z);
        dummy.rotation.set(0, -b.theta + Math.PI / 2, 0);
        dummy.scale.set(b.w, 1, 1);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        color.set(b.color);
        mesh.setColorAt(i, color);
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    };

    fill(lowBayMeshRef.current, layout.lowBays, 5.1);
    fill(midBayMeshRef.current, layout.midBays, 13.4);
    fill(upBayMeshRef.current, layout.upBays, 23.0);

    if (galleryMeshRef.current) {
      layout.galleries.forEach((g, i) => {
        dummy.position.set(g.x, g.y, g.z);
        dummy.rotation.set(0, -g.theta + Math.PI / 2, 0);
        dummy.scale.set(g.w, 1, 1);
        dummy.updateMatrix();
        galleryMeshRef.current!.setMatrixAt(i, dummy.matrix);
      });
      galleryMeshRef.current.instanceMatrix.needsUpdate = true;
    }

    if (planterMeshRef.current && shrubMeshRef.current) {
      layout.planters.forEach((p, i) => {
        dummy.position.set(p.x, 0.98, p.z);
        dummy.rotation.set(0, -p.theta + Math.PI / 2, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        planterMeshRef.current!.setMatrixAt(i, dummy.matrix);

        dummy.position.set(p.x, 2.15, p.z);
        dummy.scale.set(1.6, 0.85, 0.95);
        dummy.updateMatrix();
        shrubMeshRef.current!.setMatrixAt(i, dummy.matrix);
      });
      planterMeshRef.current.instanceMatrix.needsUpdate = true;
      shrubMeshRef.current.instanceMatrix.needsUpdate = true;
    }
  }, [layout]);

  const pavTheta = Math.PI * 1.5;
  const pavR = organicR(121.0, pavTheta);
  const pavX = Math.cos(pavTheta) * pavR;
  const pavZ = Math.sin(pavTheta) * pavR * aspectZ;
  const pavRotY = -pavTheta + Math.PI / 2;

  return (
    <group name="chinnaswamy-exterior-shell">
      <mesh geometry={resources.plinthLowGeo} material={resources.plinthMat} position={[0, 0.02, 0]} receiveShadow />
      <mesh geometry={resources.plinthHighGeo} material={resources.apronMat} position={[0, 0.04, 0]} receiveShadow />

      <mesh geometry={resources.slabLowGeo} material={resources.slabMat} position={[0, 9.8, 0]} castShadow receiveShadow />
      <mesh geometry={resources.slabMidGeo} material={resources.slabMat} position={[0, 19.8, 0]} castShadow receiveShadow />
      <mesh geometry={resources.slabCrownGeo} material={resources.slabMat} position={[0, 29.8, 0]} castShadow receiveShadow />

      <instancedMesh ref={lowBayMeshRef} geometry={resources.lowBayGeo} material={resources.bayMat} args={[undefined, undefined, layout.lowBays.length]} castShadow receiveShadow />
      <instancedMesh ref={midBayMeshRef} geometry={resources.midBayGeo} material={resources.bayMat} args={[undefined, undefined, layout.midBays.length]} castShadow receiveShadow />
      <instancedMesh ref={upBayMeshRef} geometry={resources.upBayGeo} material={resources.bayMat} args={[undefined, undefined, layout.upBays.length]} castShadow receiveShadow />
      <instancedMesh ref={ribMeshRef} geometry={resources.ribGeo} material={resources.ribMat} args={[undefined, undefined, layout.ribs.length]} castShadow receiveShadow />
      <instancedMesh ref={galleryMeshRef} geometry={resources.galleryGeo} material={resources.galleryMat} args={[undefined, undefined, layout.galleries.length]} receiveShadow />

      {/* Cubbon Park / MG-Road greenery planter apron accents */}
      <instancedMesh ref={planterMeshRef} geometry={resources.planterGeo} material={resources.planterMat} args={[undefined, undefined, layout.planters.length]} receiveShadow />
      <instancedMesh ref={shrubMeshRef} geometry={resources.shrubGeo} material={resources.shrubMat} args={[undefined, undefined, layout.planters.length]} castShadow />

      {/* Segmented curved canopies + prominent 400 kW indigo solar PV array + metallic busbar frame */}
      <mesh geometry={resources.pavArcGeo} material={resources.canopyMat} castShadow receiveShadow />
      <mesh geometry={resources.dravidArcGeo} material={resources.canopyMat} castShadow receiveShadow />
      <mesh geometry={resources.westArcGeo} material={resources.canopyMat} castShadow receiveShadow />
      <mesh geometry={resources.solarArcGeo} material={resources.solarMat} castShadow receiveShadow />
      <lineSegments geometry={resources.strutsGeo} material={resources.strutMat} />
      <lineSegments geometry={resources.solarFrameGeo} material={resources.solarFrameMat} />

      {/* 8 Recessed perimeter gate portals */}
      {layout.portalAngles.map((theta, idx) => {
        const pr = organicR(layout.lowR, theta) + 0.8;
        const px = Math.cos(theta) * pr;
        const pz = Math.sin(theta) * pr * aspectZ;
        const rotY = -theta + Math.PI / 2;
        return (
          <group key={`ksca-portal-${idx}`} position={[px, 0.85, pz]} rotation={[0, rotY, 0]}>
            <mesh material={resources.portalVoidMat} position={[0, 3.2, -0.35]}>
              <boxGeometry args={[10.4, 6.4, 2.2]} />
            </mesh>
            <mesh material={resources.crimsonMat} position={[0, 6.9, 1.9]} castShadow>
              <boxGeometry args={[12.8, 0.82, 4.6]} />
            </mesh>
            <mesh material={resources.slabMat} position={[-5.9, 3.45, 0.6]} castShadow>
              <boxGeometry args={[1.3, 6.9, 2.4]} />
            </mesh>
            <mesh material={resources.slabMat} position={[5.9, 3.45, 0.6]} castShadow>
              <boxGeometry args={[1.3, 6.9, 2.4]} />
            </mesh>
            <mesh material={resources.goldMat} position={[0, 7.15, 4.28]}>
              <boxGeometry args={[11.4, 0.34, 0.2]} />
            </mesh>
          </group>
        );
      })}

      {/* Stepped KSCA Pavilion / Clubhouse block (clean non-overlapping Z layers to prevent z-fighting) */}
      <group position={[pavX, 0.85, pavZ]} rotation={[0, pavRotY, 0]} name="ksca-pavilion-massing">
        {/* Concrete stepped structural core: front faces at z = 9.5, 7.1, 4.3 */}
        <mesh material={resources.slabMat} position={[0, 8.8, 3.0]} castShadow receiveShadow>
          <boxGeometry args={[66, 17.6, 13.0]} />
        </mesh>
        <mesh material={resources.apronMat} position={[0, 22.8, 1.4]} castShadow receiveShadow>
          <boxGeometry args={[58, 10.6, 11.4]} />
        </mesh>
        <mesh material={resources.slabMat} position={[0, 31.8, -0.4]} castShadow receiveShadow>
          <boxGeometry args={[46, 7.6, 9.4]} />
        </mesh>

        {/* Smoked glazed curtain-wall bays cleanly proud of concrete faces */}
        <mesh material={resources.glassMat} position={[0, 12.6, 9.75]}>
          <boxGeometry args={[58, 8.4, 0.32]} />
        </mesh>
        <mesh material={resources.glassMat} position={[0, 23.0, 7.35]}>
          <boxGeometry args={[52, 7.8, 0.32]} />
        </mesh>
        <mesh material={resources.glassMat} position={[0, 32.0, 4.55]}>
          <boxGeometry args={[40, 4.8, 0.32]} />
        </mesh>

        {/* Vertical charcoal mullion grid positioned per tier (front clears glass cleanly) */}
        {[-25, -18.75, -12.5, -6.25, 0, 6.25, 12.5, 18.75, 25].map((mx) => (
          <mesh key={`ksca-mvl-${mx}`} material={resources.ribMat} position={[mx, 12.6, 10.06]}>
            <boxGeometry args={[0.48, 8.6, 0.24]} />
          </mesh>
        ))}
        {[-22, -14.6, -7.3, 0, 7.3, 14.6, 22].map((mx) => (
          <mesh key={`ksca-mvm-${mx}`} material={resources.ribMat} position={[mx, 23.0, 7.66]}>
            <boxGeometry args={[0.48, 8.0, 0.24]} />
          </mesh>
        ))}

        {/* Crimson horizontal spandrel fascia beams cleanly proud of mullions */}
        <mesh material={resources.crimsonMat} position={[0, 17.8, 9.95]}>
          <boxGeometry args={[66.8, 1.4, 1.05]} />
        </mesh>
        <mesh material={resources.crimsonMat} position={[0, 28.2, 7.65]}>
          <boxGeometry args={[58.8, 1.15, 0.95]} />
        </mesh>

        {/* Projecting crown cornice + gold beacon */}
        <mesh material={resources.crimsonMat} position={[0, 36.2, 1.0]} castShadow>
          <boxGeometry args={[50, 1.4, 13.4]} />
        </mesh>
        <mesh material={resources.goldMat} position={[0, 36.4, 7.95]}>
          <boxGeometry args={[46, 0.44, 0.24]} />
        </mesh>

        {/* Crisp banner panels seated 0.25–0.4m proud of their supporting fascias (zero z-fighting) */}
        {resources.kscaBannerMat && (
          <mesh material={resources.kscaBannerMat} position={[0, 18.0, 10.65]}>
            <planeGeometry args={[44, 3.6]} />
          </mesh>
        )}
        {resources.crownBannerMat && (
          <mesh material={resources.crownBannerMat} position={[0, 34.4, 8.28]}>
            <planeGeometry args={[32, 2.8]} />
          </mesh>
        )}
      </group>
    </group>
  );
}

/**
 * Crisp tapered 4-chord steel-lattice floodlight tower with visible X-bracing
 * and angled 3x2 multi-panel LED heads for M. Chinnaswamy Stadium.
 */
function ChinnaswamyFloodlightMast({
  position,
  rotationY,
  height,
  isNight,
}: {
  position: readonly [number, number, number];
  rotationY: number;
  height: number;
  isNight: boolean;
}) {
  const resources = useMemo(() => {
    const pts: number[] = [];
    const baseHalf = 2.95;
    const topHalf = 1.0;
    const levels = 11;

    const corner = (level: number, sx: number, sz: number): [number, number, number] => {
      const f = level / levels;
      const half = THREE.MathUtils.lerp(baseHalf, topHalf, f);
      return [sx * half, f * height, sz * half];
    };

    const signs: Array<[number, number]> = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ];

    for (const [sx, sz] of signs) {
      pts.push(...corner(0, sx, sz), ...corner(levels, sx, sz));
    }
    for (let i = 0; i < levels; i++) {
      for (let f = 0; f < 4; f++) {
        const [ax, az] = signs[f];
        const [bx, bz] = signs[(f + 1) % 4];
        pts.push(...corner(i + 1, ax, az), ...corner(i + 1, bx, bz));
        pts.push(...corner(i, ax, az), ...corner(i + 1, bx, bz));
        pts.push(...corner(i, bx, bz), ...corner(i + 1, ax, az));
      }
    }

    const latticeGeo = new THREE.BufferGeometry();
    latticeGeo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    const latticeMat = new THREE.LineBasicMaterial({ color: '#94A3B8' });
    const steelMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.4, metalness: 0.82 });
    const concreteMat = new THREE.MeshStandardMaterial({ color: '#94A3B8', roughness: 0.88 });
    const ledMat = new THREE.MeshStandardMaterial({
      color: '#FFFBEB',
      emissive: '#FEF3C7',
      emissiveIntensity: isNight ? 3.3 : 0.2,
      toneMapped: false,
    });
    return { latticeGeo, latticeMat, steelMat, concreteMat, ledMat };
  }, [height, isNight]);

  useEffect(() => {
    return () => {
      resources.latticeGeo.dispose();
      resources.latticeMat.dispose();
      resources.steelMat.dispose();
      resources.concreteMat.dispose();
      resources.ledMat.dispose();
    };
  }, [resources]);

  return (
    <group position={[position[0], position[1], position[2]]} rotation={[0, rotationY, 0]}>
      <mesh material={resources.concreteMat} position={[0, 1.3, 0]} castShadow receiveShadow>
        <boxGeometry args={[6.8, 2.6, 6.8]} />
      </mesh>
      <lineSegments geometry={resources.latticeGeo} material={resources.latticeMat} />
      <mesh material={resources.steelMat} position={[0, height * 0.55, 0]}>
        <boxGeometry args={[4.1, 0.45, 4.1]} />
      </mesh>
      <mesh material={resources.steelMat} position={[0, height + 0.35, 0]}>
        <boxGeometry args={[6.6, 0.55, 3.6]} />
      </mesh>
      <group position={[0, height + 3.2, 1.1]} rotation={[0.36, 0, 0]}>
        <mesh material={resources.steelMat} position={[0, 0, -0.48]}>
          <boxGeometry args={[14.2, 7.2, 0.65]} />
        </mesh>
        {[-2.1, 0, 2.1].map((ry, idx) => (
          <group key={idx} position={[0, ry, 0]}>
            <mesh material={resources.ledMat} position={[-3.3, 0, 0.1]} rotation={[0, 0.1, 0]}>
              <boxGeometry args={[5.8, 1.6, 0.55]} />
            </mesh>
            <mesh material={resources.ledMat} position={[3.3, 0, 0.1]} rotation={[0, -0.1, 0]}>
              <boxGeometry args={[5.8, 1.6, 0.55]} />
            </mesh>
          </group>
        ))}
      </group>
      {isNight && (
        <mesh position={[0, height * 0.52, -24]} rotation={[0.92, 0, 0]}>
          <coneGeometry args={[22, 68, 14, 1, true]} />
          <meshBasicMaterial color="#FEF3C7" transparent opacity={0.042} side={THREE.DoubleSide} depthWrite={false} />
        </mesh>
      )}
    </group>
  );
}

/**
 * HPCA Dharamshala exterior shell matching real-world ground proportions:
 * - Broad, low-slung red/crimson pitched Main Pavilion roof topped by 3 distinct
 *   cupolas/turrets (1 taller center + 2 flanking smaller) with golden dome
 *   finials overlooking a glazed viewing deck & dark-green/slate balcony framing.
 * - Airy, low-rise open-air amphitheater bowl (no bulky side-stand roofs or high
 *   continuous drum walls) so yellow, teal, and blue seating blocks stay open to
 *   the sky.
 * - Grounded contoured hillside apron with instanced deodar/pine conifer clusters
 *   framing forested slopes directly behind the red-roofed pavilion (-Z).
 */
function HpcaDharamshalaExteriorShell({
  spec,
  isNight,
}: {
  spec: StadiumArchitecturalSpec;
  isNight: boolean;
}) {
  const aspectZ = spec.aspectZ;
  const lowWallMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const pierMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const pineTrunkRef = useRef<THREE.InstancedMesh | null>(null);
  const pineLowRef = useRef<THREE.InstancedMesh | null>(null);
  const pineMidRef = useRef<THREE.InstancedMesh | null>(null);
  const pineTopRef = useRef<THREE.InstancedMesh | null>(null);

  const layout = useMemo(() => {
    const lowR = 96.6;
    const segCount = 64;
    const lowWalls: Array<{ x: number; z: number; theta: number; w: number; h: number; color: string }> = [];
    const piers: Array<{ x: number; z: number; theta: number; h: number }> = [];

    const isOpenNorthBank = (theta: number) => theta > Math.PI * 0.25 && theta < Math.PI * 0.75;
    const isPavilionZone = (theta: number) => theta > Math.PI * 1.28 && theta < Math.PI * 1.72;

    for (let i = 0; i < segCount; i++) {
      const theta = ((i + 0.5) / segCount) * Math.PI * 2;
      if (isPavilionZone(theta)) continue;
      const openNorth = isOpenNorthBank(theta);
      const rLow = openNorth ? 94.6 : lowR;
      const segW = ((2 * Math.PI) / segCount) * rLow * 1.02;
      const h = openNorth ? 5.6 : 8.2;
      lowWalls.push({
        x: Math.cos(theta) * rLow,
        z: Math.sin(theta) * rLow * aspectZ,
        theta,
        w: segW,
        h,
        color: i % 3 === 0 ? '#F8F5EE' : i % 2 === 0 ? '#EDE8DC' : '#E2E8F0',
      });
      if (i % 2 === 0) {
        piers.push({
          x: Math.cos(theta) * (rLow + 0.8),
          z: Math.sin(theta) * (rLow + 0.8) * aspectZ,
          theta,
          h: h + 1.1,
        });
      }
    }

    // Forested deodar/pine conifer clusters framing the hillside behind the red-roofed pavilion (-Z)
    const pines: Array<{ x: number; y: number; z: number; scale: number; rotY: number; color: string }> = [];
    const pinePalette = ['#123724', '#18442C', '#205237', '#0E2C1D'];
    const clusterCount = 22;
    for (let c = 0; c < clusterCount; c++) {
      const baseTheta = (c / clusterCount) * Math.PI * 2 + 0.08;
      // Keep north-east scoreboard sightline & immediate pavilion apron clean
      if (baseTheta > Math.PI * 1.44 && baseTheta < Math.PI * 1.56) continue;
      const behindPavilion = baseTheta > Math.PI * 1.08 && baseTheta < Math.PI * 1.92;
      const members = behindPavilion ? 8 : 4;
      const clusterR = behindPavilion ? 156 + (c % 3) * 20 : 148 + (c % 2) * 18;
      for (let m = 0; m < members; m++) {
        const seed = c * 19 + m * 31;
        const dTheta = (((seed % 11) - 5) / 5) * 0.068;
        const dR = ((seed % 7) - 3) * 5.8;
        const theta = baseTheta + dTheta;
        const rad = clusterR + dR;
        const southRidgeWeight = Math.max(0, -Math.sin(theta));
        const groundY = Math.max(0, (rad - 126) * (0.095 * southRidgeWeight + 0.025));
        pines.push({
          x: Math.cos(theta) * rad,
          y: groundY - 0.25,
          z: Math.sin(theta) * rad * aspectZ,
          scale: 0.8 + ((seed % 5) * 0.15),
          rotY: (seed * 0.7) % (Math.PI * 2),
          color: pinePalette[seed % pinePalette.length],
        });
      }
    }

    const portalAngles = [
      Math.PI * 0.12,
      Math.PI * 0.40,
      Math.PI * 0.60,
      Math.PI * 0.88,
      Math.PI * 1.12,
      Math.PI * 1.88,
    ];

    return { lowR, lowWalls, piers, pines, portalAngles };
  }, [aspectZ]);

  const resources = useMemo(() => {
    const buildEllipticalRing = (innerR: number, outerR: number, h: number, segs = 96) => {
      const shape = new THREE.Shape();
      shape.absellipse(0, 0, outerR, outerR * aspectZ, 0, Math.PI * 2, false, 0);
      const hole = new THREE.Path();
      hole.absellipse(0, 0, innerR, innerR * aspectZ, 0, Math.PI * 2, true, 0);
      shape.holes.push(hole);
      const geo = new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false, curveSegments: segs });
      geo.rotateX(-Math.PI / 2);
      return geo;
    };

    const buildPartialRing = (
      innerR: number,
      outerR: number,
      h: number,
      start: number,
      end: number,
      segs = 64,
    ) => {
      const shape = new THREE.Shape();
      for (let i = 0; i <= segs; i++) {
        const t = start + (i / segs) * (end - start);
        const x = Math.cos(t) * outerR;
        const y = -Math.sin(t) * outerR * aspectZ;
        if (i === 0) shape.moveTo(x, y);
        else shape.lineTo(x, y);
      }
      for (let i = segs; i >= 0; i--) {
        const t = start + (i / segs) * (end - start);
        shape.lineTo(Math.cos(t) * innerR, -Math.sin(t) * innerR * aspectZ);
      }
      shape.closePath();
      const geo = new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false, curveSegments: segs });
      geo.rotateX(-Math.PI / 2);
      return geo;
    };

    // Contoured hillside apron sloping up behind the red-roofed pavilion (-Z) toward Dhauladhar foothills
    const buildHillsideApron = () => {
      const radialSegs = 6;
      const angularSegs = 80;
      const innerR = 110;
      const outerR = 256;
      const positions: number[] = [];
      const colors: number[] = [];
      const indices: number[] = [];
      const cInner = new THREE.Color(isNight ? '#10241A' : '#2C5A3A');
      const cOuter = new THREE.Color(isNight ? '#0A1913' : '#1B3B26');
      const tmp = new THREE.Color();

      for (let r = 0; r <= radialSegs; r++) {
        const vf = r / radialSegs;
        const rad = THREE.MathUtils.lerp(innerR, outerR, vf);
        for (let a = 0; a <= angularSegs; a++) {
          const theta = (a / angularSegs) * Math.PI * 2;
          const behindPavilionWeight = Math.max(0, -Math.sin(theta));
          const undulate =
            Math.sin(theta * 5 + 0.5) * 1.15 + Math.cos(theta * 9 - 0.6) * 0.65;
          const elev =
            r === 0
              ? -0.05
              : vf * (behindPavilionWeight * 15.0 + (1 - behindPavilionWeight) * 2.4) + vf * undulate;
          positions.push(Math.cos(theta) * rad, elev, Math.sin(theta) * rad * aspectZ);
          tmp.copy(cInner).lerp(cOuter, vf * 0.8 + behindPavilionWeight * 0.2);
          colors.push(tmp.r, tmp.g, tmp.b);
        }
      }

      const stride = angularSegs + 1;
      for (let r = 0; r < radialSegs; r++) {
        for (let a = 0; a < angularSegs; a++) {
          const i0 = r * stride + a;
          const i1 = (r + 1) * stride + a;
          const i2 = (r + 1) * stride + (a + 1);
          const i3 = r * stride + (a + 1);
          indices.push(i0, i1, i3, i1, i2, i3);
        }
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      return geo;
    };

    // Broad, low-slung pitched red/crimson hip roof (iconic real HPCA Dharamshala pavilion profile!)
    const buildLowSlungHipRoof = (
      width: number,
      depth: number,
      ridgeHeight: number,
      ridgeFrac = 0.72,
    ) => {
      const hw = width * 0.5;
      const hd = depth * 0.5;
      const rhw = hw * ridgeFrac;
      const positions: number[] = [];
      const uvs: number[] = [];

      const fl: [number, number, number] = [-hw, 0, hd];
      const fr: [number, number, number] = [hw, 0, hd];
      const bl: [number, number, number] = [-hw, 0, -hd];
      const br: [number, number, number] = [hw, 0, -hd];
      const rl: [number, number, number] = [-rhw, ridgeHeight, 0];
      const rr: [number, number, number] = [rhw, ridgeHeight, 0];

      // Front slope (+Z)
      positions.push(...fl, ...fr, ...rr, ...fl, ...rr, ...rl);
      uvs.push(0, 0, 1, 0, 0.86, 1, 0, 0, 0.86, 1, 0.14, 1);
      // Back slope (-Z)
      positions.push(...br, ...bl, ...rl, ...br, ...rl, ...rr);
      uvs.push(0, 0, 1, 0, 0.86, 1, 0, 0, 0.86, 1, 0.14, 1);
      // Left hip (-X)
      positions.push(...bl, ...fl, ...rl);
      uvs.push(0, 0, 1, 0, 0.5, 1);
      // Right hip (+X)
      positions.push(...fr, ...br, ...rr);
      uvs.push(0, 0, 1, 0, 0.5, 1);

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.computeVertexNormals();
      return geo;
    };

    const makeRoofTileTexture = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 256;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      const grad = ctx.createLinearGradient(0, 0, 0, 256);
      grad.addColorStop(0, '#7F1D1D');
      grad.addColorStop(0.5, '#A61C1C');
      grad.addColorStop(0.92, '#C82323');
      grad.addColorStop(1, '#7F1D1D');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 512, 256);
      for (let x = 0; x < 512; x += 18) {
        ctx.fillStyle = 'rgba(20, 4, 4, 0.25)';
        ctx.fillRect(x, 0, 3, 256);
        ctx.fillStyle = 'rgba(255, 224, 180, 0.14)';
        ctx.fillRect(x + 3, 0, 2, 256);
      }
      ctx.fillStyle = '#F59E0B';
      ctx.fillRect(0, 242, 512, 7);
      ctx.fillStyle = '#FAF8F5';
      ctx.fillRect(0, 249, 512, 7);
      const tex = new THREE.CanvasTexture(canvas);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.repeat.set(5, 1);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      tex.needsUpdate = true;
      return tex;
    };

    const makeBannerTexture = (title: string, subtitle: string, accent: string) => {
      const canvas = document.createElement('canvas');
      canvas.width = 1024;
      canvas.height = 148;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.fillStyle = '#14532D';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = accent;
      ctx.fillRect(0, 0, canvas.width, 10);
      ctx.fillRect(0, canvas.height - 10, canvas.width, 10);
      ctx.font = 'bold 48px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillStyle = '#FAF8F5';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(title, canvas.width / 2, 58);
      ctx.font = '600 26px "JetBrains Mono", ui-monospace, monospace';
      ctx.fillStyle = '#FCD34D';
      ctx.fillText(subtitle, canvas.width / 2, 108);
      const tex = new THREE.CanvasTexture(canvas);
      tex.anisotropy = 4;
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.needsUpdate = true;
      return tex;
    };

    const plinthLowGeo = buildEllipticalRing(90.5, 126.0, 0.55);
    const plinthHighGeo = buildEllipticalRing(92.5, 117.0, 0.85);
    const hillsideApronGeo = buildHillsideApron();
    const northBankCapGeo = buildPartialRing(93.2, 97.4, 0.8, Math.PI * 0.25, Math.PI * 0.75, 28);
    // Low-rise coping cap on East/West open-air amphitheater bowl (no upper drum wall!)
    const lowCapEastGeo = buildPartialRing(95.4, 98.4, 0.75, Math.PI * 1.72, Math.PI * 2.25, 32);
    const lowCapWestGeo = buildPartialRing(95.4, 98.4, 0.75, Math.PI * 0.75, Math.PI * 1.28, 32);

    // Broad, low-slung red/crimson hip roof for Main Pavilion
    const mainPavRoofGeo = buildLowSlungHipRoof(84, 21.5, 4.9, 0.74);

    // Turret cupola roofs (center taller + 2 flanking smaller)
    const centerCupolaRoofGeo = new THREE.ConeGeometry(6.8, 3.6, 8);
    centerCupolaRoofGeo.rotateY(Math.PI / 8);
    const sideCupolaRoofGeo = new THREE.ConeGeometry(4.8, 2.7, 8);
    sideCupolaRoofGeo.rotateY(Math.PI / 8);

    const lowWallGeo = new THREE.BoxGeometry(1, 1, 1.15);
    const pierGeo = new THREE.BoxGeometry(0.95, 1, 1.85);
    const pineTrunkGeo = new THREE.CylinderGeometry(0.42, 0.68, 6.2, 6);
    const pineLowGeo = new THREE.ConeGeometry(4.4, 10.2, 7);
    const pineMidGeo = new THREE.ConeGeometry(3.2, 9.0, 7);
    const pineTopGeo = new THREE.ConeGeometry(2.0, 7.2, 7);

    const roofTex = makeRoofTileTexture();
    const pavBannerTex = makeBannerTexture('HPCA PAVILION • DHARAMSHALA', 'HIMACHAL PRADESH CRICKET ASSN.', '#F59E0B');

    const plinthMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.92 });
    const apronMat = new THREE.MeshStandardMaterial({ color: '#94A3B8', roughness: 0.85 });
    const hillsideMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, side: THREE.DoubleSide });
    const stuccoWhiteMat = new THREE.MeshStandardMaterial({ color: '#F8F5EE', roughness: 0.82 });
    const lowWallMat = new THREE.MeshStandardMaterial({ roughness: 0.84, metalness: 0.04 });
    const darkGreenMat = new THREE.MeshStandardMaterial({ color: '#14532D', roughness: 0.56, metalness: 0.18 });
    const slateMat = new THREE.MeshStandardMaterial({ color: '#1E293B', roughness: 0.48, metalness: 0.46 });
    const crimsonRoofMat = new THREE.MeshStandardMaterial({
      map: roofTex ?? undefined,
      color: '#FFFFFF',
      roughness: 0.44,
      metalness: 0.2,
      side: THREE.DoubleSide,
    });
    const crimsonMat = new THREE.MeshStandardMaterial({ color: '#A61C1C', roughness: 0.44, metalness: 0.22 });
    const whiteTrimMat = new THREE.MeshStandardMaterial({ color: '#FAF8F5', roughness: 0.55 });
    const goldMat = new THREE.MeshStandardMaterial({
      color: '#F59E0B',
      roughness: 0.26,
      metalness: 0.84,
      emissive: isNight ? '#D97706' : '#000000',
      emissiveIntensity: isNight ? 0.35 : 0,
    });
    const portalVoidMat = new THREE.MeshStandardMaterial({ color: '#090D16', roughness: 0.95 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: isNight ? '#FEF3C7' : '#BAE6FD',
      emissive: isNight ? '#F59E0B' : '#0284C7',
      emissiveIntensity: isNight ? 0.72 : 0.14,
      roughness: 0.14,
      metalness: 0.78,
    });
    const pineTrunkMat = new THREE.MeshStandardMaterial({ color: '#4A3728', roughness: 0.96 });
    const pineLeafMat = new THREE.MeshStandardMaterial({ roughness: 0.92 });
    const pavBannerMat = pavBannerTex
      ? new THREE.MeshStandardMaterial({
          map: pavBannerTex,
          roughness: 0.42,
          emissive: isNight ? '#FFFFFF' : '#000000',
          emissiveMap: isNight ? pavBannerTex : null,
          emissiveIntensity: isNight ? 0.3 : 0,
        })
      : null;

    return {
      plinthLowGeo,
      plinthHighGeo,
      hillsideApronGeo,
      northBankCapGeo,
      lowCapEastGeo,
      lowCapWestGeo,
      mainPavRoofGeo,
      centerCupolaRoofGeo,
      sideCupolaRoofGeo,
      lowWallGeo,
      pierGeo,
      pineTrunkGeo,
      pineLowGeo,
      pineMidGeo,
      pineTopGeo,
      roofTex,
      pavBannerTex,
      plinthMat,
      apronMat,
      hillsideMat,
      stuccoWhiteMat,
      lowWallMat,
      darkGreenMat,
      slateMat,
      crimsonRoofMat,
      crimsonMat,
      whiteTrimMat,
      goldMat,
      portalVoidMat,
      glassMat,
      pineTrunkMat,
      pineLeafMat,
      pavBannerMat,
    };
  }, [aspectZ, isNight]);

  useEffect(() => {
    return () => {
      resources.plinthLowGeo.dispose();
      resources.plinthHighGeo.dispose();
      resources.hillsideApronGeo.dispose();
      resources.northBankCapGeo.dispose();
      resources.lowCapEastGeo.dispose();
      resources.lowCapWestGeo.dispose();
      resources.mainPavRoofGeo.dispose();
      resources.centerCupolaRoofGeo.dispose();
      resources.sideCupolaRoofGeo.dispose();
      resources.lowWallGeo.dispose();
      resources.pierGeo.dispose();
      resources.pineTrunkGeo.dispose();
      resources.pineLowGeo.dispose();
      resources.pineMidGeo.dispose();
      resources.pineTopGeo.dispose();
      resources.roofTex?.dispose();
      resources.pavBannerTex?.dispose();
      resources.plinthMat.dispose();
      resources.apronMat.dispose();
      resources.hillsideMat.dispose();
      resources.stuccoWhiteMat.dispose();
      resources.lowWallMat.dispose();
      resources.darkGreenMat.dispose();
      resources.slateMat.dispose();
      resources.crimsonRoofMat.dispose();
      resources.crimsonMat.dispose();
      resources.whiteTrimMat.dispose();
      resources.goldMat.dispose();
      resources.portalVoidMat.dispose();
      resources.glassMat.dispose();
      resources.pineTrunkMat.dispose();
      resources.pineLeafMat.dispose();
      resources.pavBannerMat?.dispose();
    };
  }, [resources]);

  useEffect(() => {
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    if (lowWallMeshRef.current) {
      layout.lowWalls.forEach((b, i) => {
        dummy.position.set(b.x, b.h * 0.5 + 0.55, b.z);
        dummy.rotation.set(0, -b.theta + Math.PI / 2, 0);
        dummy.scale.set(b.w, b.h, 1);
        dummy.updateMatrix();
        lowWallMeshRef.current!.setMatrixAt(i, dummy.matrix);
        lowWallMeshRef.current!.setColorAt(i, color.set(b.color));
      });
      lowWallMeshRef.current.instanceMatrix.needsUpdate = true;
      if (lowWallMeshRef.current.instanceColor) lowWallMeshRef.current.instanceColor.needsUpdate = true;
    }

    if (pierMeshRef.current) {
      layout.piers.forEach((r, i) => {
        dummy.position.set(r.x, r.h * 0.5 + 0.5, r.z);
        dummy.rotation.set(0, -r.theta + Math.PI / 2, 0);
        dummy.scale.set(1, r.h, 1);
        dummy.updateMatrix();
        pierMeshRef.current!.setMatrixAt(i, dummy.matrix);
      });
      pierMeshRef.current.instanceMatrix.needsUpdate = true;
    }

    if (pineTrunkRef.current && pineLowRef.current && pineMidRef.current && pineTopRef.current) {
      layout.pines.forEach((p, i) => {
        const s = p.scale;
        dummy.position.set(p.x, p.y + 3.0 * s, p.z);
        dummy.rotation.set(0, p.rotY, 0);
        dummy.scale.setScalar(s);
        dummy.updateMatrix();
        pineTrunkRef.current!.setMatrixAt(i, dummy.matrix);

        dummy.position.set(p.x, p.y + 8.6 * s, p.z);
        dummy.updateMatrix();
        pineLowRef.current!.setMatrixAt(i, dummy.matrix);
        pineLowRef.current!.setColorAt(i, color.set(p.color));

        dummy.position.set(p.x, p.y + 13.8 * s, p.z);
        dummy.updateMatrix();
        pineMidRef.current!.setMatrixAt(i, dummy.matrix);
        pineMidRef.current!.setColorAt(i, color.set(p.color).offsetHSL(0, 0, 0.03));

        dummy.position.set(p.x, p.y + 18.0 * s, p.z);
        dummy.updateMatrix();
        pineTopRef.current!.setMatrixAt(i, dummy.matrix);
        pineTopRef.current!.setColorAt(i, color.set(p.color).offsetHSL(0, 0, 0.05));
      });
      pineTrunkRef.current.instanceMatrix.needsUpdate = true;
      pineLowRef.current.instanceMatrix.needsUpdate = true;
      pineMidRef.current.instanceMatrix.needsUpdate = true;
      pineTopRef.current.instanceMatrix.needsUpdate = true;
      if (pineLowRef.current.instanceColor) pineLowRef.current.instanceColor.needsUpdate = true;
      if (pineMidRef.current.instanceColor) pineMidRef.current.instanceColor.needsUpdate = true;
      if (pineTopRef.current.instanceColor) pineTopRef.current.instanceColor.needsUpdate = true;
    }
  }, [layout]);

  const pavTheta = Math.PI * 1.5;
  const pavX = Math.cos(pavTheta) * 112.0;
  const pavZ = Math.sin(pavTheta) * 112.0 * aspectZ;
  // Face pitch (+Z inside local pavilion group points toward stadium center)
  const pavRotY = 0;

  return (
    <group name="hpca-dharamshala-exterior-shell">
      <mesh geometry={resources.hillsideApronGeo} material={resources.hillsideMat} receiveShadow />
      <mesh geometry={resources.plinthLowGeo} material={resources.plinthMat} position={[0, 0.02, 0]} receiveShadow />
      <mesh geometry={resources.plinthHighGeo} material={resources.apronMat} position={[0, 0.04, 0]} receiveShadow />

      {/* Low-rise open-air amphitheater coping caps (no bulky upper drum wall or side roofs!) */}
      <mesh geometry={resources.northBankCapGeo} material={resources.stuccoWhiteMat} position={[0, 5.9, 0]} receiveShadow />
      <mesh geometry={resources.lowCapEastGeo} material={resources.stuccoWhiteMat} position={[0, 8.5, 0]} receiveShadow />
      <mesh geometry={resources.lowCapWestGeo} material={resources.stuccoWhiteMat} position={[0, 8.5, 0]} receiveShadow />

      <instancedMesh ref={lowWallMeshRef} geometry={resources.lowWallGeo} material={resources.lowWallMat} args={[undefined, undefined, layout.lowWalls.length]} castShadow receiveShadow />
      <instancedMesh ref={pierMeshRef} geometry={resources.pierGeo} material={resources.slateMat} args={[undefined, undefined, layout.piers.length]} castShadow receiveShadow />

      {/* Forested deodar/pine conifer clusters framing the hillside behind the pavilion */}
      <instancedMesh ref={pineTrunkRef} geometry={resources.pineTrunkGeo} material={resources.pineTrunkMat} args={[undefined, undefined, layout.pines.length]} />
      <instancedMesh ref={pineLowRef} geometry={resources.pineLowGeo} material={resources.pineLeafMat} args={[undefined, undefined, layout.pines.length]} castShadow receiveShadow />
      <instancedMesh ref={pineMidRef} geometry={resources.pineMidGeo} material={resources.pineLeafMat} args={[undefined, undefined, layout.pines.length]} castShadow />
      <instancedMesh ref={pineTopRef} geometry={resources.pineTopGeo} material={resources.pineLeafMat} args={[undefined, undefined, layout.pines.length]} castShadow />

      {/* 6 Low-rise perimeter entry gate portals */}
      {layout.portalAngles.map((theta, idx) => {
        const isNorth = theta > Math.PI * 0.25 && theta < Math.PI * 0.75;
        const pr = (isNorth ? 95.4 : layout.lowR) + 0.8;
        const px = Math.cos(theta) * pr;
        const pz = Math.sin(theta) * pr * aspectZ;
        const rotY = -theta + Math.PI / 2;
        return (
          <group key={`hpca-portal-${idx}`} position={[px, 0.75, pz]} rotation={[0, rotY, 0]}>
            <mesh material={resources.portalVoidMat} position={[0, 2.5, -0.3]}>
              <boxGeometry args={[8.8, 5.0, 2.0]} />
            </mesh>
            <mesh material={resources.crimsonMat} position={[0, 5.4, 1.5]} castShadow>
              <boxGeometry args={[11.4, 0.72, 3.8]} />
            </mesh>
            <mesh material={resources.whiteTrimMat} position={[0, 4.95, 3.1]}>
              <boxGeometry args={[11.0, 0.3, 0.42]} />
            </mesh>
            <mesh material={resources.stuccoWhiteMat} position={[-5.0, 2.65, 0.5]} castShadow>
              <boxGeometry args={[1.15, 5.3, 2.2]} />
            </mesh>
            <mesh material={resources.stuccoWhiteMat} position={[5.0, 2.65, 0.5]} castShadow>
              <boxGeometry args={[1.15, 5.3, 2.2]} />
            </mesh>
          </group>
        );
      })}

      {/* Authentic HPCA Main Pavilion: broad low-slung red pitched roof + 3 cupolas/turrets + dark-green/slate balcony */}
      <group position={[pavX, 0.8, pavZ]} rotation={[0, pavRotY, 0]} name="hpca-main-pavilion">
        {/* Lower white/cream stucco structural block + stone plinth */}
        <mesh material={resources.plinthMat} position={[0, 1.5, 0]} castShadow receiveShadow>
          <boxGeometry args={[80, 3.0, 17.5]} />
        </mesh>
        <mesh material={resources.stuccoWhiteMat} position={[0, 11.4, 0]} castShadow receiveShadow>
          <boxGeometry args={[78, 17.0, 16.5]} />
        </mesh>

        {/* Glazed viewing deck overlooking the pitch (+Z side) + dark-green/slate balcony framing */}
        <mesh material={resources.darkGreenMat} position={[0, 10.6, 8.75]}>
          <boxGeometry args={[76, 1.25, 1.1]} />
        </mesh>
        <mesh material={resources.slateMat} position={[0, 11.45, 9.05]}>
          <boxGeometry args={[76.4, 0.36, 0.65]} />
        </mesh>
        <mesh material={resources.glassMat} position={[0, 15.2, 8.45]}>
          <boxGeometry args={[70, 6.2, 0.3]} />
        </mesh>
        {/* Also glaze exterior rear face (-Z) so orbiting behind the pavilion reads cleanly */}
        <mesh material={resources.glassMat} position={[0, 15.2, -8.45]}>
          <boxGeometry args={[70, 6.2, 0.3]} />
        </mesh>

        {/* Dark-slate vertical balcony columns & mullions proud of glazing on front & rear */}
        {[-33, -24.75, -16.5, -8.25, 0, 8.25, 16.5, 24.75, 33].map((mx) => (
          <group key={`hpca-pcol-${mx}`}>
            <mesh material={resources.slateMat} position={[mx, 15.2, 8.8]}>
              <boxGeometry args={[0.56, 7.6, 0.36]} />
            </mesh>
            <mesh material={resources.slateMat} position={[mx, 15.2, -8.8]}>
              <boxGeometry args={[0.56, 7.6, 0.36]} />
            </mesh>
          </group>
        ))}

        {/* Dark-green upper eave fascia + crisp white stucco cornice trim */}
        <mesh material={resources.darkGreenMat} position={[0, 19.6, 8.7]}>
          <boxGeometry args={[81.2, 1.2, 1.4]} />
        </mesh>
        <mesh material={resources.darkGreenMat} position={[0, 19.6, -8.7]}>
          <boxGeometry args={[81.2, 1.2, 1.4]} />
        </mesh>
        <mesh material={resources.whiteTrimMat} position={[0, 18.8, 8.95]}>
          <boxGeometry args={[80.6, 0.36, 0.5]} />
        </mesh>

        {/* Clean proud banner fascia on pitch-facing front balcony */}
        {resources.pavBannerMat && (
          <mesh material={resources.pavBannerMat} position={[0, 10.7, 9.6]}>
            <planeGeometry args={[42, 2.8]} />
          </mesh>
        )}

        {/* Broad, low-slung red/crimson pitched roof (NOT a tall temple/pagoda!) */}
        <group position={[0, 20.1, 0]}>
          <mesh geometry={resources.mainPavRoofGeo} material={resources.crimsonRoofMat} castShadow receiveShadow />
          <mesh material={resources.goldMat} position={[0, 4.98, 0]}>
            <boxGeometry args={[62.5, 0.34, 0.68]} />
          </mesh>

          {/* Center Cupola / Turret (TALLER) with golden/metallic dome finial */}
          <group position={[0, 4.4, 0]} name="hpca-center-cupola">
            <mesh material={resources.stuccoWhiteMat} position={[0, 2.6, 0]} castShadow>
              <cylinderGeometry args={[4.8, 5.2, 5.2, 8]} />
            </mesh>
            <mesh material={resources.darkGreenMat} position={[0, 1.6, 0]}>
              <cylinderGeometry args={[5.35, 5.35, 0.9, 8]} />
            </mesh>
            <mesh material={resources.glassMat} position={[0, 3.2, 0]}>
              <cylinderGeometry args={[4.95, 4.95, 2.0, 8]} />
            </mesh>
            <mesh geometry={resources.centerCupolaRoofGeo} material={resources.crimsonRoofMat} position={[0, 6.8, 0]} castShadow />
            <mesh material={resources.goldMat} position={[0, 8.65, 0]}>
              <sphereGeometry args={[0.92, 12, 10]} />
            </mesh>
            <mesh material={resources.goldMat} position={[0, 10.1, 0]}>
              <cylinderGeometry args={[0.12, 0.38, 2.4, 8]} />
            </mesh>
          </group>

          {/* 2 Flanking Smaller Cupolas / Turrets with golden/metallic dome finials */}
          {[-21.5, 21.5].map((tx) => (
            <group key={`hpca-turret-${tx}`} position={[tx, 4.0, 0]} name={`hpca-side-cupola-${tx < 0 ? 'west' : 'east'}`}>
              <mesh material={resources.stuccoWhiteMat} position={[0, 1.85, 0]} castShadow>
                <cylinderGeometry args={[3.4, 3.7, 3.7, 8]} />
              </mesh>
              <mesh material={resources.darkGreenMat} position={[0, 1.1, 0]}>
                <cylinderGeometry args={[3.85, 3.85, 0.72, 8]} />
              </mesh>
              <mesh material={resources.glassMat} position={[0, 2.3, 0]}>
                <cylinderGeometry args={[3.52, 3.52, 1.45, 8]} />
              </mesh>
              <mesh geometry={resources.sideCupolaRoofGeo} material={resources.crimsonRoofMat} position={[0, 4.9, 0]} castShadow />
              <mesh material={resources.goldMat} position={[0, 6.28, 0]}>
                <sphereGeometry args={[0.68, 10, 10]} />
              </mesh>
              <mesh material={resources.goldMat} position={[0, 7.35, 0]}>
                <cylinderGeometry args={[0.09, 0.28, 1.8, 8]} />
              </mesh>
            </group>
          ))}
        </group>
      </group>
    </group>
  );
}

/**
 * Sleek tall cylindrical steel pole floodlight mast with compact collar rings
 * and rectangular angled LED bank for HPCA Dharamshala.
 */
function HpcaFloodlightMast({
  position,
  rotationY,
  height,
  isNight,
}: {
  position: readonly [number, number, number];
  rotationY: number;
  height: number;
  isNight: boolean;
}) {
  const resources = useMemo(() => {
    const poleGeo = new THREE.CylinderGeometry(0.42, 1.05, height, 12);
    const poleMat = new THREE.MeshStandardMaterial({ color: '#64748B', roughness: 0.36, metalness: 0.82 });
    const steelMat = new THREE.MeshStandardMaterial({ color: '#1E293B', roughness: 0.42, metalness: 0.85 });
    const concreteMat = new THREE.MeshStandardMaterial({ color: '#94A3B8', roughness: 0.88 });
    const ledMat = new THREE.MeshStandardMaterial({
      color: '#F8FAFC',
      emissive: '#E0F2FE',
      emissiveIntensity: isNight ? 3.2 : 0.18,
      toneMapped: false,
    });
    return { poleGeo, poleMat, steelMat, concreteMat, ledMat };
  }, [height, isNight]);

  useEffect(() => {
    return () => {
      resources.poleGeo.dispose();
      resources.poleMat.dispose();
      resources.steelMat.dispose();
      resources.concreteMat.dispose();
      resources.ledMat.dispose();
    };
  }, [resources]);

  return (
    <group position={[position[0], position[1], position[2]]} rotation={[0, rotationY, 0]}>
      <mesh material={resources.concreteMat} position={[0, 1.0, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[1.8, 2.2, 2.0, 10]} />
      </mesh>
      <mesh geometry={resources.poleGeo} material={resources.poleMat} position={[0, height * 0.5, 0]} castShadow />
      {/* Subtle maintenance collar rings */}
      <mesh material={resources.steelMat} position={[0, height * 0.62, 0]}>
        <cylinderGeometry args={[0.92, 0.92, 0.32, 12]} />
      </mesh>
      <mesh material={resources.steelMat} position={[0, height + 0.1, 0]}>
        <boxGeometry args={[12.8, 0.5, 1.4]} />
      </mesh>
      {/* Rectangular angled LED head bank */}
      <group position={[0, height + 2.8, 0.85]} rotation={[0.38, 0, 0]}>
        <mesh material={resources.steelMat} position={[0, 0, -0.35]}>
          <boxGeometry args={[13.6, 5.6, 0.45]} />
        </mesh>
        {[-1.5, 1.5].map((ry, idx) => (
          <group key={idx} position={[0, ry, 0.08]}>
            <mesh material={resources.ledMat} position={[-3.2, 0, 0]}>
              <boxGeometry args={[5.8, 2.1, 0.34]} />
            </mesh>
            <mesh material={resources.ledMat} position={[3.2, 0, 0]}>
              <boxGeometry args={[5.8, 2.1, 0.34]} />
            </mesh>
          </group>
        ))}
      </group>
      {isNight && (
        <mesh position={[0, height * 0.52, -23]} rotation={[0.92, 0, 0]}>
          <coneGeometry args={[21, 64, 14, 1, true]} />
          <meshBasicMaterial color="#CFE7FF" transparent opacity={0.045} side={THREE.DoubleSide} depthWrite={false} />
        </mesh>
      )}
    </group>
  );
}

/**
 * M. A. Chidambaram Stadium (Chepauk, Chennai) exterior shell:
 * - Hopkins-style scalloped tensile membrane roof bays (alternating high radial
 *   peaks and curved valley dips) supported by inclined steel masts & tension cables.
 * - White/stone multi-tier facade with vertical structural ribs, recessed
 *   Marina-blue/teal concourse bands, and 8 gold/blue accented gate portals.
 * - Stepped M.A. Chidambaram / Anna Pavilion & Club House exterior massing with
 *   non-overlapping glazing, mullions, and disposable CanvasTexture banners.
 */
function ChepaukExteriorShell({
  spec,
  isNight,
}: {
  spec: StadiumArchitecturalSpec;
  isNight: boolean;
}) {
  const aspectZ = spec.aspectZ;
  const lowBayMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const upBayMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const ribMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const galleryMeshRef = useRef<THREE.InstancedMesh | null>(null);

  const layout = useMemo(() => {
    const lowR = 95.0;
    const upR = 113.2;
    const segCount = 68;
    const lowBays: Array<{ x: number; z: number; theta: number; w: number; color: string }> = [];
    const upBays: Array<{ x: number; z: number; theta: number; w: number; color: string }> = [];
    const ribs: Array<{ x: number; z: number; theta: number; h: number }> = [];
    const galleries: Array<{ x: number; y: number; z: number; theta: number; w: number }> = [];

    for (let i = 0; i < segCount; i++) {
      const theta = ((i + 0.5) / segCount) * Math.PI * 2;
      const segWLow = ((2 * Math.PI) / segCount) * lowR * 1.03;
      const segWUp = ((2 * Math.PI) / segCount) * upR * 1.03;

      lowBays.push({
        x: Math.cos(theta) * lowR,
        z: Math.sin(theta) * lowR * aspectZ,
        theta,
        w: segWLow,
        color: i % 3 === 0 ? '#F8FAFC' : i % 2 === 0 ? '#F1F5F9' : '#E2E8F0',
      });
      upBays.push({
        x: Math.cos(theta) * upR,
        z: Math.sin(theta) * upR * aspectZ,
        theta,
        w: segWUp,
        color: i % 2 === 0 ? '#F8FAFC' : '#E8ECF2',
      });
      ribs.push({
        x: Math.cos(theta) * (upR + 1.05),
        z: Math.sin(theta) * (upR + 1.05) * aspectZ,
        theta,
        h: 26.8,
      });
      galleries.push({
        x: Math.cos(theta) * (lowR + 0.65),
        y: 12.1,
        z: Math.sin(theta) * (lowR + 0.65) * aspectZ,
        theta,
        w: segWLow * 0.94,
      });
    }

    const portalAngles = Array.from({ length: 8 }, (_, i) => (i / 8) * Math.PI * 2 + Math.PI / 8);

    // 4 Hopkins-style scalloped tensile canopy arcs matching the 4 upper stand sweeps
    const canopyArcs = [
      { start: Math.PI * 1.30, end: Math.PI * 1.70, innerR: 90.0, outerR: 118.0, baseY: 28.4, peakLift: 5.4, valleyDip: 2.1, bays: 8 },
      { start: Math.PI * 1.74, end: Math.PI * 2.22, innerR: 89.5, outerR: 118.5, baseY: 28.8, peakLift: 5.6, valleyDip: 2.2, bays: 10 },
      { start: Math.PI * 0.26, end: Math.PI * 0.74, innerR: 89.5, outerR: 118.5, baseY: 28.8, peakLift: 5.6, valleyDip: 2.2, bays: 10 },
      { start: Math.PI * 0.78, end: Math.PI * 1.26, innerR: 89.5, outerR: 118.5, baseY: 28.8, peakLift: 5.6, valleyDip: 2.2, bays: 10 },
    ];

    return { lowR, upR, lowBays, upBays, ribs, galleries, portalAngles, canopyArcs };
  }, [aspectZ]);

  const resources = useMemo(() => {
    const buildEllipticalRing = (innerR: number, outerR: number, h: number, segs = 96) => {
      const shape = new THREE.Shape();
      shape.absellipse(0, 0, outerR, outerR * aspectZ, 0, Math.PI * 2, false, 0);
      const hole = new THREE.Path();
      hole.absellipse(0, 0, innerR, innerR * aspectZ, 0, Math.PI * 2, true, 0);
      shape.holes.push(hole);
      const geo = new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false, curveSegments: segs });
      geo.rotateX(-Math.PI / 2);
      return geo;
    };

    // Hopkins-style scalloped peak/valley tensile PTFE membrane bays
    const buildHopkinsCanopy = (arc: (typeof layout.canopyArcs)[number]) => {
      const positions: number[] = [];
      const uvs: number[] = [];
      const radialSteps = 4;
      const subPerBay = 4;
      const totalSegs = arc.bays * subPerBay;
      const pt = (theta: number, r: number, y: number): [number, number, number] => [
        Math.cos(theta) * r,
        y,
        Math.sin(theta) * r * aspectZ,
      ];

      const evalSurface = (u: number, v: number): [number, number, number] => {
        const theta = THREE.MathUtils.lerp(arc.start, arc.end, u);
        const r = THREE.MathUtils.lerp(arc.innerR, arc.outerR, v);
        // Alternating sharp peak ridges & graceful sagging fabric valleys per bay
        const bayPhase = (u * arc.bays) % 1;
        const arch = Math.sin(bayPhase * Math.PI); // 0 at ridge seam, 1 at bay valley center
        const peakAtSeam = Math.pow(1 - arch, 1.35) * arc.peakLift;
        const valleySag = arch * arc.valleyDip;
        // Rise slightly toward the inner tip (Hopkins dramatic tilted petal profile)
        const radialTilt = (1 - v) * 2.2;
        // Outer scalloped edge pullback inside bays
        const scallopOut = v > 0.85 ? -arch * 1.4 : 0;
        const y = arc.baseY + peakAtSeam * (1 - v * 0.48) - valleySag * Math.sin(v * Math.PI) + radialTilt;
        return pt(theta, r + scallopOut, y);
      };

      for (let i = 0; i < totalSegs; i++) {
        const u0 = i / totalSegs;
        const u1 = (i + 1) / totalSegs;
        for (let j = 0; j < radialSteps; j++) {
          const v0 = j / radialSteps;
          const v1 = (j + 1) / radialSteps;
          const p00 = evalSurface(u0, v0);
          const p10 = evalSurface(u1, v0);
          const p01 = evalSurface(u0, v1);
          const p11 = evalSurface(u1, v1);
          positions.push(...p00, ...p10, ...p11, ...p00, ...p11, ...p01);
          uvs.push(u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1);
        }
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.computeVertexNormals();
      return geo;
    };

    const makeMembraneTexture = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 256;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      const grad = ctx.createLinearGradient(0, 0, 0, 256);
      grad.addColorStop(0, '#FFFFFF');
      grad.addColorStop(0.75, '#F1F5F9');
      grad.addColorStop(1, '#DCE8F5');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 512, 256);
      // Translucent radial PTFE seam ribs
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.14)';
      ctx.lineWidth = 3;
      for (let x = 0; x < 512; x += 64) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, 256);
        ctx.stroke();
      }
      // Subtle CSK gold & Marina blue fascia inner edge stripe
      ctx.fillStyle = '#0284C7';
      ctx.fillRect(0, 240, 512, 8);
      ctx.fillStyle = '#FACC15';
      ctx.fillRect(0, 248, 512, 8);
      const tex = new THREE.CanvasTexture(canvas);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.repeat.set(4, 1);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      tex.needsUpdate = true;
      return tex;
    };

    const makeBannerTexture = (title: string, subtitle: string, accent: string) => {
      const canvas = document.createElement('canvas');
      canvas.width = 1024;
      canvas.height = 156;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = accent;
      ctx.fillRect(0, 0, canvas.width, 12);
      ctx.fillRect(0, canvas.height - 12, canvas.width, 12);
      ctx.font = 'bold 50px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillStyle = '#FAF8F5';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(title, canvas.width / 2, 64);
      ctx.font = '600 27px "JetBrains Mono", ui-monospace, monospace';
      ctx.fillStyle = '#FACC15';
      ctx.fillText(subtitle, canvas.width / 2, 118);
      const tex = new THREE.CanvasTexture(canvas);
      tex.anisotropy = 4;
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.needsUpdate = true;
      return tex;
    };

    const plinthLowGeo = buildEllipticalRing(89, 134, 0.55);
    const plinthHighGeo = buildEllipticalRing(91, 122, 0.85);
    const slabLowGeo = buildEllipticalRing(93.8, 99.6, 1.45);
    const slabUpperGeo = buildEllipticalRing(111.0, 117.4, 1.65);
    const canopyGeos = layout.canopyArcs.map(buildHopkinsCanopy);

    // Batched steel mast stays, ridge spine ribs & back-stay cables for Hopkins canopies
    const cablePts: number[] = [];
    const mastTops: Array<{ x: number; y: number; z: number; baseX: number; baseZ: number }> = [];
    const p3 = (theta: number, r: number, y: number): [number, number, number] => [
      Math.cos(theta) * r,
      y,
      Math.sin(theta) * r * aspectZ,
    ];
    for (const arc of layout.canopyArcs) {
      for (let b = 0; b <= arc.bays; b++) {
        const u = b / arc.bays;
        const theta = THREE.MathUtils.lerp(arc.start, arc.end, u);
        const innerTip = p3(theta, arc.innerR, arc.baseY + arc.peakLift + 2.2);
        const outerEdge = p3(theta, arc.outerR, arc.baseY + arc.peakLift * 0.52);
        const mastBase = p3(theta, arc.outerR + 1.5, 25.4);
        const mastHead = p3(theta, arc.outerR + 3.2, arc.baseY + arc.peakLift + 7.2);
        const anchor = p3(theta, arc.outerR + 7.5, 0.9);
        // Radial spine beam from inner tip to outer edge
        cablePts.push(...innerTip, ...outerEdge);
        // Forward tension cable from masthead to inner peak tip
        cablePts.push(...mastHead, ...innerTip);
        // Mid-span stabilizer stay
        cablePts.push(...mastHead, ...p3(theta, (arc.innerR + arc.outerR) * 0.5, arc.baseY + arc.peakLift * 0.78 + 1.1));
        // Rear tie-down cable to concrete plinth anchor
        cablePts.push(...mastHead, ...anchor);
        if (b % 2 === 0 || b === arc.bays) {
          mastTops.push({
            x: mastHead[0],
            y: mastHead[1],
            z: mastHead[2],
            baseX: mastBase[0],
            baseZ: mastBase[2],
          });
        }
      }
    }
    const cableGeo = new THREE.BufferGeometry();
    cableGeo.setAttribute('position', new THREE.Float32BufferAttribute(cablePts, 3));

    const ribGeo = new THREE.BoxGeometry(1.15, 1, 2.35);
    const lowBayGeo = new THREE.BoxGeometry(1, 9.8, 1.32);
    const upBayGeo = new THREE.BoxGeometry(1, 11.4, 1.35);
    const galleryGeo = new THREE.BoxGeometry(1, 3.2, 0.8);

    const membraneTex = makeMembraneTexture();
    const pavBannerTex = makeBannerTexture('ANNA PAVILION • CHEPAUK', 'M. A. CHIDAMBARAM STADIUM • TNCA', '#0284C7');
    const crownBannerTex = makeBannerTexture('CHEPAUK • CHENNAI', 'ESTIMATED 3D DIGITAL TWIN', '#FACC15');

    const plinthMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.92 });
    const apronMat = new THREE.MeshStandardMaterial({ color: '#94A3B8', roughness: 0.84 });
    const slabMat = new THREE.MeshStandardMaterial({ color: '#E2E8F0', roughness: 0.78 });
    const bayMat = new THREE.MeshStandardMaterial({ roughness: 0.82, metalness: 0.06 });
    const ribMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.48, metalness: 0.52 });
    const galleryMat = new THREE.MeshStandardMaterial({ color: '#0369A1', roughness: 0.56, metalness: 0.28 });
    const membraneMat = new THREE.MeshStandardMaterial({
      map: membraneTex ?? undefined,
      color: '#FFFFFF',
      roughness: 0.34,
      metalness: 0.08,
      emissive: isNight ? '#E0F2FE' : '#000000',
      emissiveIntensity: isNight ? 0.18 : 0,
      side: THREE.DoubleSide,
    });
    const cableMat = new THREE.LineBasicMaterial({ color: isNight ? '#94A3B8' : '#475569' });
    const mastMat = new THREE.MeshStandardMaterial({ color: '#64748B', roughness: 0.36, metalness: 0.78 });
    const goldMat = new THREE.MeshStandardMaterial({
      color: '#FACC15',
      roughness: 0.32,
      metalness: 0.6,
      emissive: isNight ? '#EAB308' : '#000000',
      emissiveIntensity: isNight ? 0.32 : 0,
    });
    const marinaBlueMat = new THREE.MeshStandardMaterial({ color: '#0284C7', roughness: 0.42, metalness: 0.35 });
    const portalVoidMat = new THREE.MeshStandardMaterial({ color: '#090D16', roughness: 0.95 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: isNight ? '#FEF3C7' : '#BAE6FD',
      emissive: isNight ? '#F59E0B' : '#0284C7',
      emissiveIntensity: isNight ? 0.74 : 0.16,
      roughness: 0.14,
      metalness: 0.78,
    });
    const pavBannerMat = pavBannerTex
      ? new THREE.MeshStandardMaterial({
          map: pavBannerTex,
          roughness: 0.42,
          emissive: isNight ? '#FFFFFF' : '#000000',
          emissiveMap: isNight ? pavBannerTex : null,
          emissiveIntensity: isNight ? 0.32 : 0,
        })
      : null;
    const crownBannerMat = crownBannerTex
      ? new THREE.MeshStandardMaterial({
          map: crownBannerTex,
          roughness: 0.4,
          emissive: isNight ? '#FFFFFF' : '#000000',
          emissiveMap: isNight ? crownBannerTex : null,
          emissiveIntensity: isNight ? 0.35 : 0,
        })
      : null;

    return {
      plinthLowGeo,
      plinthHighGeo,
      slabLowGeo,
      slabUpperGeo,
      canopyGeos,
      cableGeo,
      mastTops,
      ribGeo,
      lowBayGeo,
      upBayGeo,
      galleryGeo,
      membraneTex,
      pavBannerTex,
      crownBannerTex,
      plinthMat,
      apronMat,
      slabMat,
      bayMat,
      ribMat,
      galleryMat,
      membraneMat,
      cableMat,
      mastMat,
      goldMat,
      marinaBlueMat,
      portalVoidMat,
      glassMat,
      pavBannerMat,
      crownBannerMat,
    };
  }, [aspectZ, isNight, layout]);

  useEffect(() => {
    return () => {
      resources.plinthLowGeo.dispose();
      resources.plinthHighGeo.dispose();
      resources.slabLowGeo.dispose();
      resources.slabUpperGeo.dispose();
      resources.canopyGeos.forEach((g) => g.dispose());
      resources.cableGeo.dispose();
      resources.ribGeo.dispose();
      resources.lowBayGeo.dispose();
      resources.upBayGeo.dispose();
      resources.galleryGeo.dispose();
      resources.membraneTex?.dispose();
      resources.pavBannerTex?.dispose();
      resources.crownBannerTex?.dispose();
      resources.plinthMat.dispose();
      resources.apronMat.dispose();
      resources.slabMat.dispose();
      resources.bayMat.dispose();
      resources.ribMat.dispose();
      resources.galleryMat.dispose();
      resources.membraneMat.dispose();
      resources.cableMat.dispose();
      resources.mastMat.dispose();
      resources.goldMat.dispose();
      resources.marinaBlueMat.dispose();
      resources.portalVoidMat.dispose();
      resources.glassMat.dispose();
      resources.pavBannerMat?.dispose();
      resources.crownBannerMat?.dispose();
    };
  }, [resources]);

  useEffect(() => {
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    if (lowBayMeshRef.current) {
      layout.lowBays.forEach((b, i) => {
        dummy.position.set(b.x, 5.4, b.z);
        dummy.rotation.set(0, -b.theta + Math.PI / 2, 0);
        dummy.scale.set(b.w, 1, 1);
        dummy.updateMatrix();
        lowBayMeshRef.current!.setMatrixAt(i, dummy.matrix);
        lowBayMeshRef.current!.setColorAt(i, color.set(b.color));
      });
      lowBayMeshRef.current.instanceMatrix.needsUpdate = true;
      if (lowBayMeshRef.current.instanceColor) lowBayMeshRef.current.instanceColor.needsUpdate = true;
    }

    if (upBayMeshRef.current) {
      layout.upBays.forEach((b, i) => {
        dummy.position.set(b.x, 19.6, b.z);
        dummy.rotation.set(0, -b.theta + Math.PI / 2, 0);
        dummy.scale.set(b.w, 1, 1);
        dummy.updateMatrix();
        upBayMeshRef.current!.setMatrixAt(i, dummy.matrix);
        upBayMeshRef.current!.setColorAt(i, color.set(b.color));
      });
      upBayMeshRef.current.instanceMatrix.needsUpdate = true;
      if (upBayMeshRef.current.instanceColor) upBayMeshRef.current.instanceColor.needsUpdate = true;
    }

    if (ribMeshRef.current) {
      layout.ribs.forEach((r, i) => {
        dummy.position.set(r.x, r.h * 0.5 + 0.5, r.z);
        dummy.rotation.set(0, -r.theta + Math.PI / 2, 0);
        dummy.scale.set(1, r.h, 1);
        dummy.updateMatrix();
        ribMeshRef.current!.setMatrixAt(i, dummy.matrix);
      });
      ribMeshRef.current.instanceMatrix.needsUpdate = true;
    }

    if (galleryMeshRef.current) {
      layout.galleries.forEach((g, i) => {
        dummy.position.set(g.x, g.y, g.z);
        dummy.rotation.set(0, -g.theta + Math.PI / 2, 0);
        dummy.scale.set(g.w, 1, 1);
        dummy.updateMatrix();
        galleryMeshRef.current!.setMatrixAt(i, dummy.matrix);
      });
      galleryMeshRef.current.instanceMatrix.needsUpdate = true;
    }
  }, [layout]);

  const pavTheta = Math.PI * 1.5;
  const pavX = Math.cos(pavTheta) * 114.2;
  const pavZ = Math.sin(pavTheta) * 114.2 * aspectZ;
  const pavRotY = 0;

  return (
    <group name="chepauk-exterior-shell">
      <mesh geometry={resources.plinthLowGeo} material={resources.plinthMat} position={[0, 0.02, 0]} receiveShadow />
      <mesh geometry={resources.plinthHighGeo} material={resources.apronMat} position={[0, 0.04, 0]} receiveShadow />
      <mesh geometry={resources.slabLowGeo} material={resources.slabMat} position={[0, 11.4, 0]} castShadow receiveShadow />
      <mesh geometry={resources.slabUpperGeo} material={resources.slabMat} position={[0, 25.8, 0]} castShadow receiveShadow />

      <instancedMesh ref={lowBayMeshRef} geometry={resources.lowBayGeo} material={resources.bayMat} args={[undefined, undefined, layout.lowBays.length]} castShadow receiveShadow />
      <instancedMesh ref={upBayMeshRef} geometry={resources.upBayGeo} material={resources.bayMat} args={[undefined, undefined, layout.upBays.length]} castShadow receiveShadow />
      <instancedMesh ref={ribMeshRef} geometry={resources.ribGeo} material={resources.ribMat} args={[undefined, undefined, layout.ribs.length]} castShadow receiveShadow />
      <instancedMesh ref={galleryMeshRef} geometry={resources.galleryGeo} material={resources.galleryMat} args={[undefined, undefined, layout.galleries.length]} receiveShadow />

      {/* Hopkins-style scalloped tensile membrane canopies + tubular steel masts & tension cables */}
      {resources.canopyGeos.map((geo, idx) => (
        <mesh key={`chepauk-canopy-${idx}`} geometry={geo} material={resources.membraneMat} castShadow receiveShadow />
      ))}
      <lineSegments geometry={resources.cableGeo} material={resources.cableMat} />
      {resources.mastTops.map((m, idx) => (
        <mesh
          key={`chepauk-mast-${idx}`}
          material={resources.mastMat}
          position={[(m.x + m.baseX) * 0.5, (m.y + 25.4) * 0.5, (m.z + m.baseZ) * 0.5]}
          castShadow
        >
          <cylinderGeometry args={[0.26, 0.42, m.y - 25.4, 8]} />
        </mesh>
      ))}

      {/* 8 Perimeter gate portals with CSK gold & Marina blue fascia accents */}
      {layout.portalAngles.map((theta, idx) => {
        const pr = layout.lowR + 0.9;
        const px = Math.cos(theta) * pr;
        const pz = Math.sin(theta) * pr * aspectZ;
        const rotY = -theta + Math.PI / 2;
        return (
          <group key={`chepauk-portal-${idx}`} position={[px, 0.85, pz]} rotation={[0, rotY, 0]}>
            <mesh material={resources.portalVoidMat} position={[0, 3.0, -0.35]}>
              <boxGeometry args={[10.4, 6.0, 2.2]} />
            </mesh>
            <mesh material={resources.marinaBlueMat} position={[0, 6.6, 1.85]} castShadow>
              <boxGeometry args={[13.2, 0.85, 4.6]} />
            </mesh>
            <mesh material={resources.goldMat} position={[0, 7.12, 4.2]}>
              <boxGeometry args={[12.0, 0.34, 0.24]} />
            </mesh>
            <mesh material={resources.slabMat} position={[-5.9, 3.3, 0.6]} castShadow>
              <boxGeometry args={[1.3, 6.6, 2.4]} />
            </mesh>
            <mesh material={resources.slabMat} position={[5.9, 3.3, 0.6]} castShadow>
              <boxGeometry args={[1.3, 6.6, 2.4]} />
            </mesh>
          </group>
        );
      })}

      {/* Stepped M.A. Chidambaram / Anna Pavilion & Club House massing (clean layered Z offsets) */}
      <group position={[pavX, 0.85, pavZ]} rotation={[0, pavRotY, 0]} name="chepauk-anna-pavilion">
        <mesh material={resources.slabMat} position={[0, 9.6, 0]} castShadow receiveShadow>
          <boxGeometry args={[70, 19.2, 13.6]} />
        </mesh>
        <mesh material={resources.apronMat} position={[0, 23.0, -1.2]} castShadow receiveShadow>
          <boxGeometry args={[58, 9.6, 11.4]} />
        </mesh>

        {/* Glazed hospitality decks proud of concrete cores (front + rear) */}
        <mesh material={resources.glassMat} position={[0, 13.2, 7.05]}>
          <boxGeometry args={[62, 7.6, 0.3]} />
        </mesh>
        <mesh material={resources.glassMat} position={[0, 13.2, -7.05]}>
          <boxGeometry args={[62, 7.6, 0.3]} />
        </mesh>
        <mesh material={resources.glassMat} position={[0, 23.2, 4.75]}>
          <boxGeometry args={[50, 6.4, 0.3]} />
        </mesh>
        <mesh material={resources.glassMat} position={[0, 23.2, -7.15]}>
          <boxGeometry args={[50, 6.4, 0.3]} />
        </mesh>

        {/* Vertical slate mullion grid proud of glazing */}
        {[-26, -19.5, -13, -6.5, 0, 6.5, 13, 19.5, 26].map((mx) => (
          <group key={`chepauk-mvl-${mx}`}>
            <mesh material={resources.ribMat} position={[mx, 13.2, 7.36]}>
              <boxGeometry args={[0.48, 7.8, 0.24]} />
            </mesh>
            <mesh material={resources.ribMat} position={[mx, 13.2, -7.36]}>
              <boxGeometry args={[0.48, 7.8, 0.24]} />
            </mesh>
          </group>
        ))}

        {/* Marina blue & CSK gold horizontal spandrel beams */}
        <mesh material={resources.marinaBlueMat} position={[0, 18.6, 7.4]}>
          <boxGeometry args={[71.2, 1.4, 1.0]} />
        </mesh>
        <mesh material={resources.goldMat} position={[0, 19.45, 7.68]}>
          <boxGeometry args={[70.6, 0.42, 0.42]} />
        </mesh>
        <mesh material={resources.marinaBlueMat} position={[0, 27.6, 5.1]}>
          <boxGeometry args={[59.2, 1.2, 0.95]} />
        </mesh>

        {/* Disposable CanvasTexture banners seated cleanly proud of fascias (zero z-fighting) */}
        {resources.pavBannerMat && (
          <mesh material={resources.pavBannerMat} position={[0, 18.9, 8.2]}>
            <planeGeometry args={[46, 3.4]} />
          </mesh>
        )}
        {resources.crownBannerMat && (
          <mesh material={resources.crownBannerMat} position={[0, 27.8, 5.9]}>
            <planeGeometry args={[32, 2.5]} />
          </mesh>
        )}
      </group>
    </group>
  );
}

/**
 * Tall tapered 4-chord steel-lattice floodlight tower with X-bracing
 * and angled 3x2 LED head bank for M. A. Chidambaram Stadium (Chepauk).
 */
function ChepaukFloodlightMast({
  position,
  rotationY,
  height,
  isNight,
}: {
  position: readonly [number, number, number];
  rotationY: number;
  height: number;
  isNight: boolean;
}) {
  const resources = useMemo(() => {
    const pts: number[] = [];
    const baseHalf = 2.85;
    const topHalf = 0.95;
    const levels = 11;

    const corner = (level: number, sx: number, sz: number): [number, number, number] => {
      const f = level / levels;
      const half = THREE.MathUtils.lerp(baseHalf, topHalf, f);
      return [sx * half, f * height, sz * half];
    };

    const signs: Array<[number, number]> = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ];

    for (const [sx, sz] of signs) {
      pts.push(...corner(0, sx, sz), ...corner(levels, sx, sz));
    }
    for (let i = 0; i < levels; i++) {
      for (let f = 0; f < 4; f++) {
        const [ax, az] = signs[f];
        const [bx, bz] = signs[(f + 1) % 4];
        pts.push(...corner(i + 1, ax, az), ...corner(i + 1, bx, bz));
        pts.push(...corner(i, ax, az), ...corner(i + 1, bx, bz));
        pts.push(...corner(i, bx, bz), ...corner(i + 1, ax, az));
      }
    }

    const latticeGeo = new THREE.BufferGeometry();
    latticeGeo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    const latticeMat = new THREE.LineBasicMaterial({ color: '#94A3B8' });
    const steelMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.4, metalness: 0.82 });
    const concreteMat = new THREE.MeshStandardMaterial({ color: '#94A3B8', roughness: 0.88 });
    const ledMat = new THREE.MeshStandardMaterial({
      color: '#FFFBEB',
      emissive: '#FEF3C7',
      emissiveIntensity: isNight ? 3.3 : 0.2,
      toneMapped: false,
    });
    return { latticeGeo, latticeMat, steelMat, concreteMat, ledMat };
  }, [height, isNight]);

  useEffect(() => {
    return () => {
      resources.latticeGeo.dispose();
      resources.latticeMat.dispose();
      resources.steelMat.dispose();
      resources.concreteMat.dispose();
      resources.ledMat.dispose();
    };
  }, [resources]);

  return (
    <group position={[position[0], position[1], position[2]]} rotation={[0, rotationY, 0]}>
      <mesh material={resources.concreteMat} position={[0, 1.3, 0]} castShadow receiveShadow>
        <boxGeometry args={[6.6, 2.6, 6.6]} />
      </mesh>
      <lineSegments geometry={resources.latticeGeo} material={resources.latticeMat} />
      <mesh material={resources.steelMat} position={[0, height * 0.56, 0]}>
        <boxGeometry args={[3.9, 0.45, 3.9]} />
      </mesh>
      <mesh material={resources.steelMat} position={[0, height + 0.35, 0]}>
        <boxGeometry args={[6.6, 0.55, 3.6]} />
      </mesh>
      <group position={[0, height + 3.1, 1.05]} rotation={[0.36, 0, 0]}>
        <mesh material={resources.steelMat} position={[0, 0, -0.45]}>
          <boxGeometry args={[14.0, 7.0, 0.65]} />
        </mesh>
        {[-2.05, 0, 2.05].map((ry, idx) => (
          <group key={idx} position={[0, ry, 0]}>
            <mesh material={resources.ledMat} position={[-3.25, 0, 0.1]} rotation={[0, 0.08, 0]}>
              <boxGeometry args={[5.7, 1.56, 0.52]} />
            </mesh>
            <mesh material={resources.ledMat} position={[3.25, 0, 0.1]} rotation={[0, -0.08, 0]}>
              <boxGeometry args={[5.7, 1.56, 0.52]} />
            </mesh>
          </group>
        ))}
      </group>
      {isNight && (
        <mesh position={[0, height * 0.52, -24]} rotation={[0.92, 0, 0]}>
          <coneGeometry args={[22, 68, 14, 1, true]} />
          <meshBasicMaterial color="#FEF3C7" transparent opacity={0.044} side={THREE.DoubleSide} depthWrite={false} />
        </mesh>
      )}
    </group>
  );
}

/**
 * Arun Jaitley Stadium (Feroz Shah Kotla, New Delhi) exterior shell:
 * - Compact, steeply raked 3-tier precast concrete facade bays with dense
 *   vertical structural ribs and recessed horizontal concourse strips.
 * - Crisp cantilevered flat/slightly pitched steel roof segments over upper
 *   blocks with diagonal underside truss struts and metal-sheet edge fascia.
 * - Distinct stepped Old Club House glazed pavilion block with non-overlapping
 *   mullions and proud CanvasTexture banners, plus 8 perimeter gate portals.
 */
function ArunJaitleyExteriorShell({
  spec,
  isNight,
}: {
  spec: StadiumArchitecturalSpec;
  isNight: boolean;
}) {
  const aspectZ = spec.aspectZ;
  const lowBayMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const midBayMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const upBayMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const ribMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const galleryMeshRef = useRef<THREE.InstancedMesh | null>(null);

  const layout = useMemo(() => {
    const lowR = 87.2;
    const midR = 100.2;
    const upR = 114.2;
    const segCount = 64;
    const lowBays: Array<{ x: number; z: number; theta: number; w: number; color: string }> = [];
    const midBays: Array<{ x: number; z: number; theta: number; w: number; color: string }> = [];
    const upBays: Array<{ x: number; z: number; theta: number; w: number; color: string }> = [];
    const ribs: Array<{ x: number; z: number; theta: number; h: number }> = [];
    const galleries: Array<{ x: number; y: number; z: number; theta: number; w: number }> = [];

    for (let i = 0; i < segCount; i++) {
      const theta = ((i + 0.5) / segCount) * Math.PI * 2;
      const segWLow = ((2 * Math.PI) / segCount) * lowR * 1.03;
      const segWMid = ((2 * Math.PI) / segCount) * midR * 1.03;
      const segWUp = ((2 * Math.PI) / segCount) * upR * 1.03;

      lowBays.push({
        x: Math.cos(theta) * lowR,
        z: Math.sin(theta) * lowR * aspectZ,
        theta,
        w: segWLow,
        color: i % 3 === 0 ? '#CBD5E1' : i % 2 === 0 ? '#B8C1CC' : '#D6DCE3',
      });
      midBays.push({
        x: Math.cos(theta) * midR,
        z: Math.sin(theta) * midR * aspectZ,
        theta,
        w: segWMid,
        color: i % 2 === 0 ? '#E2E8F0' : '#CBD5E1',
      });
      upBays.push({
        x: Math.cos(theta) * upR,
        z: Math.sin(theta) * upR * aspectZ,
        theta,
        w: segWUp,
        color: i % 3 === 0 ? '#F1F5F9' : '#CBD5E1',
      });
      ribs.push({
        x: Math.cos(theta) * (upR + 1.05),
        z: Math.sin(theta) * (upR + 1.05) * aspectZ,
        theta,
        h: 35.0,
      });
      galleries.push({
        x: Math.cos(theta) * (lowR + 0.65),
        y: 12.2,
        z: Math.sin(theta) * (lowR + 0.65) * aspectZ,
        theta,
        w: segWLow * 0.94,
      });
      galleries.push({
        x: Math.cos(theta) * (midR + 0.65),
        y: 23.2,
        z: Math.sin(theta) * (midR + 0.65) * aspectZ,
        theta,
        w: segWMid * 0.94,
      });
    }

    const portalAngles = Array.from({ length: 8 }, (_, i) => (i / 8) * Math.PI * 2 + Math.PI / 8);

    const roofArcs = [
      { start: Math.PI * 1.30, end: Math.PI * 1.70, innerR: 94.5, outerR: 117.5, innerY: 36.2, outerY: 34.8, segs: 16 },
      { start: Math.PI * 1.74, end: Math.PI * 2.22, innerR: 94.5, outerR: 117.5, innerY: 36.4, outerY: 35.0, segs: 18 },
      { start: Math.PI * 0.26, end: Math.PI * 0.74, innerR: 94.5, outerR: 117.5, innerY: 36.4, outerY: 35.0, segs: 18 },
      { start: Math.PI * 0.78, end: Math.PI * 1.26, innerR: 94.5, outerR: 117.5, innerY: 36.4, outerY: 35.0, segs: 18 },
    ];

    return { lowR, midR, upR, lowBays, midBays, upBays, ribs, galleries, portalAngles, roofArcs };
  }, [aspectZ]);

  const resources = useMemo(() => {
    const buildEllipticalRing = (innerR: number, outerR: number, h: number, segs = 96) => {
      const shape = new THREE.Shape();
      shape.absellipse(0, 0, outerR, outerR * aspectZ, 0, Math.PI * 2, false, 0);
      const hole = new THREE.Path();
      hole.absellipse(0, 0, innerR, innerR * aspectZ, 0, Math.PI * 2, true, 0);
      shape.holes.push(hole);
      const geo = new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false, curveSegments: segs });
      geo.rotateX(-Math.PI / 2);
      return geo;
    };

    // Crisp flat / slightly pitched cantilevered Kotla steel canopy segment
    const buildCantileverSlabArc = (arc: (typeof layout.roofArcs)[number]) => {
      const positions: number[] = [];
      const uvs: number[] = [];
      const pt = (theta: number, r: number, y: number): [number, number, number] => [
        Math.cos(theta) * r,
        y,
        Math.sin(theta) * r * aspectZ,
      ];
      for (let i = 0; i < arc.segs; i++) {
        const u0 = i / arc.segs;
        const u1 = (i + 1) / arc.segs;
        const t0 = THREE.MathUtils.lerp(arc.start, arc.end, u0);
        const t1 = THREE.MathUtils.lerp(arc.start, arc.end, u1);
        const i0 = pt(t0, arc.innerR, arc.innerY);
        const i1 = pt(t1, arc.innerR, arc.innerY);
        const o0 = pt(t0, arc.outerR, arc.outerY);
        const o1 = pt(t1, arc.outerR, arc.outerY);
        positions.push(...i0, ...i1, ...o1, ...i0, ...o1, ...o0);
        uvs.push(u0, 1, u1, 1, u1, 0, u0, 1, u1, 0, u0, 0);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.computeVertexNormals();
      return geo;
    };

    const makeSteelSheetTexture = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 256;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      const grad = ctx.createLinearGradient(0, 0, 0, 256);
      grad.addColorStop(0, '#CBD5E1');
      grad.addColorStop(0.5, '#E2E8F0');
      grad.addColorStop(1, '#94A3B8');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 512, 256);
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.16)';
      ctx.lineWidth = 3;
      for (let x = 0; x < 512; x += 24) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, 256);
        ctx.stroke();
      }
      // Subtle DC royal blue & crimson leading fascia stripe
      ctx.fillStyle = '#1D4ED8';
      ctx.fillRect(0, 0, 512, 10);
      ctx.fillStyle = '#DC2626';
      ctx.fillRect(0, 10, 512, 6);
      const tex = new THREE.CanvasTexture(canvas);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.repeat.set(5, 1);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      tex.needsUpdate = true;
      return tex;
    };

    const makeBannerTexture = (title: string, subtitle: string, accent: string) => {
      const canvas = document.createElement('canvas');
      canvas.width = 1024;
      canvas.height = 156;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = accent;
      ctx.fillRect(0, 0, canvas.width, 12);
      ctx.fillRect(0, canvas.height - 12, canvas.width, 12);
      ctx.font = 'bold 50px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillStyle = '#FAF8F5';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(title, canvas.width / 2, 64);
      ctx.font = '600 27px "JetBrains Mono", ui-monospace, monospace';
      ctx.fillStyle = '#E2E8F0';
      ctx.fillText(subtitle, canvas.width / 2, 118);
      const tex = new THREE.CanvasTexture(canvas);
      tex.anisotropy = 4;
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.needsUpdate = true;
      return tex;
    };

    const plinthLowGeo = buildEllipticalRing(82, 134, 0.55);
    const plinthHighGeo = buildEllipticalRing(84, 123, 0.85);
    const slabLowGeo = buildEllipticalRing(85.8, 90.4, 1.4);
    const slabMidGeo = buildEllipticalRing(98.4, 103.6, 1.45);
    const slabUpGeo = buildEllipticalRing(112.0, 118.0, 1.65);
    const canopyGeos = layout.roofArcs.map(buildCantileverSlabArc);

    // Batched diagonal steel cantilever trusses beneath upper Kotla roof slabs
    const strutPts: number[] = [];
    const p3 = (theta: number, r: number, y: number): [number, number, number] => [
      Math.cos(theta) * r,
      y,
      Math.sin(theta) * r * aspectZ,
    ];
    for (const arc of layout.roofArcs) {
      for (let i = 0; i <= arc.segs; i++) {
        const t = THREE.MathUtils.lerp(arc.start, arc.end, i / arc.segs);
        strutPts.push(...p3(t, arc.innerR, arc.innerY - 0.15), ...p3(t, arc.outerR, arc.outerY - 0.15));
        strutPts.push(...p3(t, 115.2, 33.4), ...p3(t, (arc.innerR + arc.outerR) * 0.5, (arc.innerY + arc.outerY) * 0.5 - 0.18));
        strutPts.push(...p3(t, 115.2, 27.6), ...p3(t, arc.outerR, arc.outerY - 0.2));
      }
    }
    const strutsGeo = new THREE.BufferGeometry();
    strutsGeo.setAttribute('position', new THREE.Float32BufferAttribute(strutPts, 3));

    const ribGeo = new THREE.BoxGeometry(1.12, 1, 2.35);
    const lowBayGeo = new THREE.BoxGeometry(1, 9.8, 1.32);
    const midBayGeo = new THREE.BoxGeometry(1, 8.8, 1.32);
    const upBayGeo = new THREE.BoxGeometry(1, 10.2, 1.32);
    const galleryGeo = new THREE.BoxGeometry(1, 2.8, 0.78);

    const roofTex = makeSteelSheetTexture();
    const pavBannerTex = makeBannerTexture('OLD CLUB HOUSE • KOTLA', 'ARUN JAITLEY STADIUM • DDCA', '#1D4ED8');
    const crownBannerTex = makeBannerTexture('FEROZ SHAH KOTLA • NEW DELHI', 'ESTIMATED 3D DIGITAL TWIN', '#DC2626');

    const plinthMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.92 });
    const apronMat = new THREE.MeshStandardMaterial({ color: '#94A3B8', roughness: 0.85 });
    const slabMat = new THREE.MeshStandardMaterial({ color: '#CBD5E1', roughness: 0.8 });
    const bayMat = new THREE.MeshStandardMaterial({ roughness: 0.84, metalness: 0.06 });
    const ribMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.5, metalness: 0.48 });
    const galleryMat = new THREE.MeshStandardMaterial({ color: '#7F1D1D', roughness: 0.62, metalness: 0.22 });
    const roofMat = new THREE.MeshStandardMaterial({
      map: roofTex ?? undefined,
      color: '#FFFFFF',
      roughness: 0.42,
      metalness: 0.36,
      side: THREE.DoubleSide,
    });
    const strutMat = new THREE.LineBasicMaterial({ color: isNight ? '#94A3B8' : '#475569' });
    const royalBlueMat = new THREE.MeshStandardMaterial({ color: '#1D4ED8', roughness: 0.42, metalness: 0.32 });
    const crimsonMat = new THREE.MeshStandardMaterial({ color: '#DC2626', roughness: 0.42, metalness: 0.28 });
    const portalVoidMat = new THREE.MeshStandardMaterial({ color: '#090D16', roughness: 0.95 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: isNight ? '#FEF3C7' : '#BAE6FD',
      emissive: isNight ? '#F59E0B' : '#0284C7',
      emissiveIntensity: isNight ? 0.72 : 0.14,
      roughness: 0.14,
      metalness: 0.78,
    });
    const pavBannerMat = pavBannerTex
      ? new THREE.MeshStandardMaterial({
          map: pavBannerTex,
          roughness: 0.42,
          emissive: isNight ? '#FFFFFF' : '#000000',
          emissiveMap: isNight ? pavBannerTex : null,
          emissiveIntensity: isNight ? 0.32 : 0,
        })
      : null;
    const crownBannerMat = crownBannerTex
      ? new THREE.MeshStandardMaterial({
          map: crownBannerTex,
          roughness: 0.4,
          emissive: isNight ? '#FFFFFF' : '#000000',
          emissiveMap: isNight ? crownBannerTex : null,
          emissiveIntensity: isNight ? 0.35 : 0,
        })
      : null;

    return {
      plinthLowGeo,
      plinthHighGeo,
      slabLowGeo,
      slabMidGeo,
      slabUpGeo,
      canopyGeos,
      strutsGeo,
      ribGeo,
      lowBayGeo,
      midBayGeo,
      upBayGeo,
      galleryGeo,
      roofTex,
      pavBannerTex,
      crownBannerTex,
      plinthMat,
      apronMat,
      slabMat,
      bayMat,
      ribMat,
      galleryMat,
      roofMat,
      strutMat,
      royalBlueMat,
      crimsonMat,
      portalVoidMat,
      glassMat,
      pavBannerMat,
      crownBannerMat,
    };
  }, [aspectZ, isNight, layout]);

  useEffect(() => {
    return () => {
      resources.plinthLowGeo.dispose();
      resources.plinthHighGeo.dispose();
      resources.slabLowGeo.dispose();
      resources.slabMidGeo.dispose();
      resources.slabUpGeo.dispose();
      resources.canopyGeos.forEach((g) => g.dispose());
      resources.strutsGeo.dispose();
      resources.ribGeo.dispose();
      resources.lowBayGeo.dispose();
      resources.midBayGeo.dispose();
      resources.upBayGeo.dispose();
      resources.galleryGeo.dispose();
      resources.roofTex?.dispose();
      resources.pavBannerTex?.dispose();
      resources.crownBannerTex?.dispose();
      resources.plinthMat.dispose();
      resources.apronMat.dispose();
      resources.slabMat.dispose();
      resources.bayMat.dispose();
      resources.ribMat.dispose();
      resources.galleryMat.dispose();
      resources.roofMat.dispose();
      resources.strutMat.dispose();
      resources.royalBlueMat.dispose();
      resources.crimsonMat.dispose();
      resources.portalVoidMat.dispose();
      resources.glassMat.dispose();
      resources.pavBannerMat?.dispose();
      resources.crownBannerMat?.dispose();
    };
  }, [resources]);

  useEffect(() => {
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    const fill = (mesh: THREE.InstancedMesh | null, list: typeof layout.lowBays, y: number) => {
      if (!mesh) return;
      list.forEach((b, i) => {
        dummy.position.set(b.x, y, b.z);
        dummy.rotation.set(0, -b.theta + Math.PI / 2, 0);
        dummy.scale.set(b.w, 1, 1);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        mesh.setColorAt(i, color.set(b.color));
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    };

    fill(lowBayMeshRef.current, layout.lowBays, 5.5);
    fill(midBayMeshRef.current, layout.midBays, 17.6);
    fill(upBayMeshRef.current, layout.upBays, 29.2);

    if (ribMeshRef.current) {
      layout.ribs.forEach((r, i) => {
        dummy.position.set(r.x, r.h * 0.5 + 0.5, r.z);
        dummy.rotation.set(0, -r.theta + Math.PI / 2, 0);
        dummy.scale.set(1, r.h, 1);
        dummy.updateMatrix();
        ribMeshRef.current!.setMatrixAt(i, dummy.matrix);
      });
      ribMeshRef.current.instanceMatrix.needsUpdate = true;
    }

    if (galleryMeshRef.current) {
      layout.galleries.forEach((g, i) => {
        dummy.position.set(g.x, g.y, g.z);
        dummy.rotation.set(0, -g.theta + Math.PI / 2, 0);
        dummy.scale.set(g.w, 1, 1);
        dummy.updateMatrix();
        galleryMeshRef.current!.setMatrixAt(i, dummy.matrix);
      });
      galleryMeshRef.current.instanceMatrix.needsUpdate = true;
    }
  }, [layout]);

  const pavTheta = Math.PI * 1.5;
  const pavX = Math.cos(pavTheta) * 115.0;
  const pavZ = Math.sin(pavTheta) * 115.0 * aspectZ;
  const pavRotY = 0;

  return (
    <group name="arun-jaitley-exterior-shell">
      <mesh geometry={resources.plinthLowGeo} material={resources.plinthMat} position={[0, 0.02, 0]} receiveShadow />
      <mesh geometry={resources.plinthHighGeo} material={resources.apronMat} position={[0, 0.04, 0]} receiveShadow />
      <mesh geometry={resources.slabLowGeo} material={resources.slabMat} position={[0, 11.4, 0]} castShadow receiveShadow />
      <mesh geometry={resources.slabMidGeo} material={resources.slabMat} position={[0, 22.4, 0]} castShadow receiveShadow />
      <mesh geometry={resources.slabUpGeo} material={resources.slabMat} position={[0, 34.4, 0]} castShadow receiveShadow />

      <instancedMesh ref={lowBayMeshRef} geometry={resources.lowBayGeo} material={resources.bayMat} args={[undefined, undefined, layout.lowBays.length]} castShadow receiveShadow />
      <instancedMesh ref={midBayMeshRef} geometry={resources.midBayGeo} material={resources.bayMat} args={[undefined, undefined, layout.midBays.length]} castShadow receiveShadow />
      <instancedMesh ref={upBayMeshRef} geometry={resources.upBayGeo} material={resources.bayMat} args={[undefined, undefined, layout.upBays.length]} castShadow receiveShadow />
      <instancedMesh ref={ribMeshRef} geometry={resources.ribGeo} material={resources.ribMat} args={[undefined, undefined, layout.ribs.length]} castShadow receiveShadow />
      <instancedMesh ref={galleryMeshRef} geometry={resources.galleryGeo} material={resources.galleryMat} args={[undefined, undefined, layout.galleries.length]} receiveShadow />

      {/* Crisp cantilevered horizontal Kotla steel roof segments + diagonal struts */}
      {resources.canopyGeos.map((geo, idx) => (
        <mesh key={`kotla-canopy-${idx}`} geometry={geo} material={resources.roofMat} castShadow receiveShadow />
      ))}
      <lineSegments geometry={resources.strutsGeo} material={resources.strutMat} />

      {/* 8 Perimeter gate portals (crimson/royal-blue hooded fascias) */}
      {layout.portalAngles.map((theta, idx) => {
        const pr = layout.lowR + 0.9;
        const px = Math.cos(theta) * pr;
        const pz = Math.sin(theta) * pr * aspectZ;
        const rotY = -theta + Math.PI / 2;
        return (
          <group key={`kotla-portal-${idx}`} position={[px, 0.85, pz]} rotation={[0, rotY, 0]}>
            <mesh material={resources.portalVoidMat} position={[0, 3.0, -0.35]}>
              <boxGeometry args={[10.0, 6.0, 2.2]} />
            </mesh>
            <mesh material={idx % 2 === 0 ? resources.royalBlueMat : resources.crimsonMat} position={[0, 6.5, 1.8]} castShadow>
              <boxGeometry args={[12.8, 0.85, 4.4]} />
            </mesh>
            <mesh material={resources.slabMat} position={[-5.7, 3.25, 0.6]} castShadow>
              <boxGeometry args={[1.3, 6.5, 2.4]} />
            </mesh>
            <mesh material={resources.slabMat} position={[5.7, 3.25, 0.6]} castShadow>
              <boxGeometry args={[1.3, 6.5, 2.4]} />
            </mesh>
          </group>
        );
      })}

      {/* Stepped Old Club House / Virat Kohli glass pavilion block (non-overlapping Z layers) */}
      <group position={[pavX, 0.85, pavZ]} rotation={[0, pavRotY, 0]} name="kotla-old-club-house">
        <mesh material={resources.slabMat} position={[0, 10.6, 0]} castShadow receiveShadow>
          <boxGeometry args={[68, 21.2, 13.8]} />
        </mesh>
        <mesh material={resources.apronMat} position={[0, 26.2, -1.0]} castShadow receiveShadow>
          <boxGeometry args={[58, 10.4, 11.8]} />
        </mesh>
        <mesh material={resources.slabMat} position={[0, 34.4, -2.0]} castShadow receiveShadow>
          <boxGeometry args={[46, 6.4, 9.6]} />
        </mesh>

        {/* Smoked glazed corporate decks proud of concrete cores (front + rear) */}
        <mesh material={resources.glassMat} position={[0, 14.2, 7.18]}>
          <boxGeometry args={[60, 7.8, 0.3]} />
        </mesh>
        <mesh material={resources.glassMat} position={[0, 14.2, -7.18]}>
          <boxGeometry args={[60, 7.8, 0.3]} />
        </mesh>
        <mesh material={resources.glassMat} position={[0, 26.2, 5.18]}>
          <boxGeometry args={[50, 6.6, 0.3]} />
        </mesh>
        <mesh material={resources.glassMat} position={[0, 26.2, -7.18]}>
          <boxGeometry args={[50, 6.6, 0.3]} />
        </mesh>

        {/* Vertical dark-slate mullions proud of glazing */}
        {[-25, -18.75, -12.5, -6.25, 0, 6.25, 12.5, 18.75, 25].map((mx) => (
          <group key={`kotla-mvl-${mx}`}>
            <mesh material={resources.ribMat} position={[mx, 14.2, 7.5]}>
              <boxGeometry args={[0.48, 8.0, 0.24]} />
            </mesh>
            <mesh material={resources.ribMat} position={[mx, 14.2, -7.5]}>
              <boxGeometry args={[0.48, 8.0, 0.24]} />
            </mesh>
          </group>
        ))}
        {[-20, -13.3, -6.7, 0, 6.7, 13.3, 20].map((mx) => (
          <mesh key={`kotla-mvu-${mx}`} material={resources.ribMat} position={[mx, 26.2, 5.5]}>
            <boxGeometry args={[0.48, 6.8, 0.24]} />
          </mesh>
        ))}

        {/* DC royal-blue & crimson horizontal spandrel beams */}
        <mesh material={resources.royalBlueMat} position={[0, 20.6, 7.6]}>
          <boxGeometry args={[69.2, 1.4, 1.0]} />
        </mesh>
        <mesh material={resources.crimsonMat} position={[0, 31.4, 5.6]}>
          <boxGeometry args={[59.2, 1.25, 0.95]} />
        </mesh>

        {/* Disposable CanvasTexture banners seated cleanly proud of fascias (zero z-fighting) */}
        {resources.pavBannerMat && (
          <mesh material={resources.pavBannerMat} position={[0, 20.9, 8.4]}>
            <planeGeometry args={[46, 3.4]} />
          </mesh>
        )}
        {resources.crownBannerMat && (
          <mesh material={resources.crownBannerMat} position={[0, 34.8, 3.6]}>
            <planeGeometry args={[32, 2.5]} />
          </mesh>
        )}
      </group>
    </group>
  );
}

/**
 * Tall tapered 4-chord steel-lattice floodlight tower with angled LED luminaire
 * grids for Arun Jaitley Stadium (Feroz Shah Kotla, New Delhi).
 */
function ArunJaitleyFloodlightMast({
  position,
  rotationY,
  height,
  isNight,
}: {
  position: readonly [number, number, number];
  rotationY: number;
  height: number;
  isNight: boolean;
}) {
  const resources = useMemo(() => {
    const pts: number[] = [];
    const baseHalf = 2.9;
    const topHalf = 0.95;
    const levels = 12;

    const corner = (level: number, sx: number, sz: number): [number, number, number] => {
      const f = level / levels;
      const half = THREE.MathUtils.lerp(baseHalf, topHalf, f);
      return [sx * half, f * height, sz * half];
    };

    const signs: Array<[number, number]> = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ];

    for (const [sx, sz] of signs) {
      pts.push(...corner(0, sx, sz), ...corner(levels, sx, sz));
    }
    for (let i = 0; i < levels; i++) {
      for (let f = 0; f < 4; f++) {
        const [ax, az] = signs[f];
        const [bx, bz] = signs[(f + 1) % 4];
        pts.push(...corner(i + 1, ax, az), ...corner(i + 1, bx, bz));
        pts.push(...corner(i, ax, az), ...corner(i + 1, bx, bz));
        pts.push(...corner(i, bx, bz), ...corner(i + 1, ax, az));
      }
    }

    const latticeGeo = new THREE.BufferGeometry();
    latticeGeo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    const latticeMat = new THREE.LineBasicMaterial({ color: '#94A3B8' });
    const steelMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.4, metalness: 0.82 });
    const concreteMat = new THREE.MeshStandardMaterial({ color: '#94A3B8', roughness: 0.88 });
    const ledMat = new THREE.MeshStandardMaterial({
      color: '#F8FAFC',
      emissive: '#E0F2FE',
      emissiveIntensity: isNight ? 3.3 : 0.2,
      toneMapped: false,
    });
    return { latticeGeo, latticeMat, steelMat, concreteMat, ledMat };
  }, [height, isNight]);

  useEffect(() => {
    return () => {
      resources.latticeGeo.dispose();
      resources.latticeMat.dispose();
      resources.steelMat.dispose();
      resources.concreteMat.dispose();
      resources.ledMat.dispose();
    };
  }, [resources]);

  return (
    <group position={[position[0], position[1], position[2]]} rotation={[0, rotationY, 0]}>
      <mesh material={resources.concreteMat} position={[0, 1.3, 0]} castShadow receiveShadow>
        <boxGeometry args={[6.6, 2.6, 6.6]} />
      </mesh>
      <lineSegments geometry={resources.latticeGeo} material={resources.latticeMat} />
      <mesh material={resources.steelMat} position={[0, height * 0.56, 0]}>
        <boxGeometry args={[4.0, 0.45, 4.0]} />
      </mesh>
      <mesh material={resources.steelMat} position={[0, height + 0.35, 0]}>
        <boxGeometry args={[6.6, 0.55, 3.6]} />
      </mesh>
      <group position={[0, height + 3.2, 1.1]} rotation={[0.38, 0, 0]}>
        <mesh material={resources.steelMat} position={[0, 0, -0.45]}>
          <boxGeometry args={[14.2, 7.2, 0.65]} />
        </mesh>
        {[-2.1, 0, 2.1].map((ry, idx) => (
          <group key={idx} position={[0, ry, 0]}>
            <mesh material={resources.ledMat} position={[-3.3, 0, 0.1]} rotation={[0, 0.09, 0]}>
              <boxGeometry args={[5.8, 1.6, 0.52]} />
            </mesh>
            <mesh material={resources.ledMat} position={[3.3, 0, 0.1]} rotation={[0, -0.09, 0]}>
              <boxGeometry args={[5.8, 1.6, 0.52]} />
            </mesh>
          </group>
        ))}
      </group>
      {isNight && (
        <mesh position={[0, height * 0.52, -24]} rotation={[0.92, 0, 0]}>
          <coneGeometry args={[22, 68, 14, 1, true]} />
          <meshBasicMaterial color="#CFE7FF" transparent opacity={0.044} side={THREE.DoubleSide} depthWrite={false} />
        </mesh>
      )}
    </group>
  );
}

/**
 * Rajiv Gandhi International Stadium (Uppal, Hyderabad) exterior shell:
 * - Wide concrete/stone stepped perimeter bays with recessed fiery-orange/charcoal
 *   concourse bands and 8 perimeter gate portals.
 * - Sweeping white curved wing canopy bays over the main upper stands supported
 *   by radial steel trusses with orange/amber leading edge accents.
 * - Distinct stepped VVS Laxman Pavilion / Corporate Box glass block with
 *   non-overlapping mullions and proud disposable CanvasTexture banners.
 */
function UppalExteriorShell({
  spec,
  isNight,
}: {
  spec: StadiumArchitecturalSpec;
  isNight: boolean;
}) {
  const aspectZ = spec.aspectZ;
  const lowBayMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const upBayMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const ribMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const galleryMeshRef = useRef<THREE.InstancedMesh | null>(null);

  const layout = useMemo(() => {
    const lowR = 97.0;
    const upR = 118.2;
    const segCount = 68;
    const lowBays: Array<{ x: number; z: number; theta: number; w: number; color: string }> = [];
    const upBays: Array<{ x: number; z: number; theta: number; w: number; color: string }> = [];
    const ribs: Array<{ x: number; z: number; theta: number; h: number }> = [];
    const galleries: Array<{ x: number; y: number; z: number; theta: number; w: number; color: string }> = [];

    for (let i = 0; i < segCount; i++) {
      const theta = ((i + 0.5) / segCount) * Math.PI * 2;
      const segWLow = ((2 * Math.PI) / segCount) * lowR * 1.03;
      const segWUp = ((2 * Math.PI) / segCount) * upR * 1.03;

      lowBays.push({
        x: Math.cos(theta) * lowR,
        z: Math.sin(theta) * lowR * aspectZ,
        theta,
        w: segWLow,
        color: i % 3 === 0 ? '#E2E8F0' : i % 2 === 0 ? '#CBD5E1' : '#D6DCE3',
      });
      upBays.push({
        x: Math.cos(theta) * upR,
        z: Math.sin(theta) * upR * aspectZ,
        theta,
        w: segWUp,
        color: i % 2 === 0 ? '#F1F5F9' : '#CBD5E1',
      });
      ribs.push({
        x: Math.cos(theta) * (upR + 1.05),
        z: Math.sin(theta) * (upR + 1.05) * aspectZ,
        theta,
        h: 28.4,
      });
      galleries.push({
        x: Math.cos(theta) * (lowR + 0.65),
        y: 12.6,
        z: Math.sin(theta) * (lowR + 0.65) * aspectZ,
        theta,
        w: segWLow * 0.94,
        color: i % 3 === 0 ? '#EA580C' : '#1E293B',
      });
    }

    const portalAngles = Array.from({ length: 8 }, (_, i) => (i / 8) * Math.PI * 2 + Math.PI / 8);

    // 4 sweeping white curved wing canopy bays over the main upper stands
    const wingArcs = [
      { start: Math.PI * 1.34, end: Math.PI * 1.66, innerR: 92.0, outerR: 122.5, baseY: 29.8, wingLift: 5.2, segs: 16 },
      { start: Math.PI * 1.74, end: Math.PI * 2.22, innerR: 92.0, outerR: 123.0, baseY: 30.2, wingLift: 5.8, segs: 20 },
      { start: Math.PI * 0.34, end: Math.PI * 0.66, innerR: 92.0, outerR: 122.5, baseY: 29.8, wingLift: 5.2, segs: 16 },
      { start: Math.PI * 0.78, end: Math.PI * 1.26, innerR: 92.0, outerR: 123.0, baseY: 30.2, wingLift: 5.8, segs: 20 },
    ];

    return { lowR, upR, lowBays, upBays, ribs, galleries, portalAngles, wingArcs };
  }, [aspectZ]);

  const resources = useMemo(() => {
    const buildEllipticalRing = (innerR: number, outerR: number, h: number, segs = 96) => {
      const shape = new THREE.Shape();
      shape.absellipse(0, 0, outerR, outerR * aspectZ, 0, Math.PI * 2, false, 0);
      const hole = new THREE.Path();
      hole.absellipse(0, 0, innerR, innerR * aspectZ, 0, Math.PI * 2, true, 0);
      shape.holes.push(hole);
      const geo = new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false, curveSegments: segs });
      geo.rotateX(-Math.PI / 2);
      return geo;
    };

    // Sweeping white curved wing canopy geometry (dramatic gentle lift at center & inner tip)
    const buildSweptWingCanopy = (arc: (typeof layout.wingArcs)[number]) => {
      const positions: number[] = [];
      const uvs: number[] = [];
      const radialSteps = 4;
      const pt = (theta: number, r: number, y: number): [number, number, number] => [
        Math.cos(theta) * r,
        y,
        Math.sin(theta) * r * aspectZ,
      ];
      const evalSurface = (u: number, v: number): [number, number, number] => {
        const theta = THREE.MathUtils.lerp(arc.start, arc.end, u);
        // Taper outer & inner reach cleanly toward ends like a swept wing
        const sweepArch = Math.sin(u * Math.PI);
        const rInner = arc.innerR + (1 - sweepArch) * 4.5;
        const rOuter = arc.outerR - (1 - sweepArch) * 2.5;
        const r = THREE.MathUtils.lerp(rInner, rOuter, v);
        const y = arc.baseY + sweepArch * arc.wingLift * (1 - v * 0.55) + (1 - v) * 2.4;
        return pt(theta, r, y);
      };

      for (let i = 0; i < arc.segs; i++) {
        const u0 = i / arc.segs;
        const u1 = (i + 1) / arc.segs;
        for (let j = 0; j < radialSteps; j++) {
          const v0 = j / radialSteps;
          const v1 = (j + 1) / radialSteps;
          const p00 = evalSurface(u0, v0);
          const p10 = evalSurface(u1, v0);
          const p01 = evalSurface(u0, v1);
          const p11 = evalSurface(u1, v1);
          positions.push(...p00, ...p10, ...p11, ...p00, ...p11, ...p01);
          uvs.push(u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1);
        }
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.computeVertexNormals();
      return geo;
    };

    const makeWingTexture = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 256;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      const grad = ctx.createLinearGradient(0, 0, 0, 256);
      grad.addColorStop(0, '#FFFFFF');
      grad.addColorStop(0.75, '#F1F5F9');
      grad.addColorStop(1, '#E2E8F0');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 512, 256);
      ctx.strokeStyle = 'rgba(30, 41, 59, 0.14)';
      ctx.lineWidth = 3;
      for (let x = 0; x < 512; x += 48) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, 256);
        ctx.stroke();
      }
      // Subtle Sunrisers orange & amber inner trim line
      ctx.fillStyle = '#F97316';
      ctx.fillRect(0, 0, 512, 10);
      ctx.fillStyle = '#F59E0B';
      ctx.fillRect(0, 10, 512, 6);
      const tex = new THREE.CanvasTexture(canvas);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.repeat.set(4, 1);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      tex.needsUpdate = true;
      return tex;
    };

    const makeBannerTexture = (title: string, subtitle: string, accent: string) => {
      const canvas = document.createElement('canvas');
      canvas.width = 1024;
      canvas.height = 156;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.fillStyle = '#111827';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = accent;
      ctx.fillRect(0, 0, canvas.width, 12);
      ctx.fillRect(0, canvas.height - 12, canvas.width, 12);
      ctx.font = 'bold 50px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillStyle = '#FAF8F5';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(title, canvas.width / 2, 64);
      ctx.font = '600 27px "JetBrains Mono", ui-monospace, monospace';
      ctx.fillStyle = '#FDBA74';
      ctx.fillText(subtitle, canvas.width / 2, 118);
      const tex = new THREE.CanvasTexture(canvas);
      tex.anisotropy = 4;
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.needsUpdate = true;
      return tex;
    };

    const plinthLowGeo = buildEllipticalRing(91, 138, 0.55);
    const plinthHighGeo = buildEllipticalRing(93, 126, 0.85);
    const slabLowGeo = buildEllipticalRing(95.6, 101.0, 1.45);
    const slabUpGeo = buildEllipticalRing(116.2, 122.4, 1.65);
    const canopyGeos = layout.wingArcs.map(buildSweptWingCanopy);

    // Batched radial steel trusses supporting sweeping wing canopies
    const strutPts: number[] = [];
    const p3 = (theta: number, r: number, y: number): [number, number, number] => [
      Math.cos(theta) * r,
      y,
      Math.sin(theta) * r * aspectZ,
    ];
    for (const arc of layout.wingArcs) {
      for (let i = 0; i <= arc.segs; i++) {
        const u = i / arc.segs;
        const t = THREE.MathUtils.lerp(arc.start, arc.end, u);
        const sweepArch = Math.sin(u * Math.PI);
        const rInner = arc.innerR + (1 - sweepArch) * 4.5;
        const rOuter = arc.outerR - (1 - sweepArch) * 2.5;
        const innerY = arc.baseY + sweepArch * arc.wingLift + 2.2;
        const outerY = arc.baseY + sweepArch * arc.wingLift * 0.45 - 0.15;
        strutPts.push(...p3(t, rInner, innerY - 0.2), ...p3(t, rOuter, outerY));
        strutPts.push(...p3(t, 119.2, 27.6), ...p3(t, (rInner + rOuter) * 0.5, (innerY + outerY) * 0.5 - 0.2));
        strutPts.push(...p3(t, 119.2, 21.8), ...p3(t, rOuter, outerY));
      }
    }
    const strutsGeo = new THREE.BufferGeometry();
    strutsGeo.setAttribute('position', new THREE.Float32BufferAttribute(strutPts, 3));

    const ribGeo = new THREE.BoxGeometry(1.18, 1, 2.35);
    const lowBayGeo = new THREE.BoxGeometry(1, 10.4, 1.35);
    const upBayGeo = new THREE.BoxGeometry(1, 12.6, 1.35);
    const galleryGeo = new THREE.BoxGeometry(1, 3.0, 0.8);

    const wingTex = makeWingTexture();
    const pavBannerTex = makeBannerTexture('VVS LAXMAN PAVILION • UPPAL', 'RAJIV GANDHI STADIUM • HYDERABAD', '#F97316');
    const crownBannerTex = makeBannerTexture('HYDERABAD • TELANGANA', 'ESTIMATED 3D DIGITAL TWIN', '#F59E0B');

    const plinthMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.92 });
    const apronMat = new THREE.MeshStandardMaterial({ color: '#94A3B8', roughness: 0.85 });
    const slabMat = new THREE.MeshStandardMaterial({ color: '#E2E8F0', roughness: 0.78 });
    const bayMat = new THREE.MeshStandardMaterial({ roughness: 0.82, metalness: 0.06 });
    const ribMat = new THREE.MeshStandardMaterial({ color: '#1E293B', roughness: 0.48, metalness: 0.52 });
    const galleryMat = new THREE.MeshStandardMaterial({ roughness: 0.62, metalness: 0.22 });
    const wingMat = new THREE.MeshStandardMaterial({
      map: wingTex ?? undefined,
      color: '#FFFFFF',
      roughness: 0.34,
      metalness: 0.14,
      emissive: isNight ? '#FEF3C7' : '#000000',
      emissiveIntensity: isNight ? 0.12 : 0,
      side: THREE.DoubleSide,
    });
    const strutMat = new THREE.LineBasicMaterial({ color: isNight ? '#94A3B8' : '#475569' });
    const orangeMat = new THREE.MeshStandardMaterial({
      color: '#F97316',
      roughness: 0.4,
      metalness: 0.26,
      emissive: isNight ? '#EA580C' : '#000000',
      emissiveIntensity: isNight ? 0.25 : 0,
    });
    const charcoalMat = new THREE.MeshStandardMaterial({ color: '#1E293B', roughness: 0.48, metalness: 0.46 });
    const portalVoidMat = new THREE.MeshStandardMaterial({ color: '#090D16', roughness: 0.95 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: isNight ? '#FEF3C7' : '#BAE6FD',
      emissive: isNight ? '#F59E0B' : '#0284C7',
      emissiveIntensity: isNight ? 0.74 : 0.14,
      roughness: 0.14,
      metalness: 0.78,
    });
    const pavBannerMat = pavBannerTex
      ? new THREE.MeshStandardMaterial({
          map: pavBannerTex,
          roughness: 0.42,
          emissive: isNight ? '#FFFFFF' : '#000000',
          emissiveMap: isNight ? pavBannerTex : null,
          emissiveIntensity: isNight ? 0.32 : 0,
        })
      : null;
    const crownBannerMat = crownBannerTex
      ? new THREE.MeshStandardMaterial({
          map: crownBannerTex,
          roughness: 0.4,
          emissive: isNight ? '#FFFFFF' : '#000000',
          emissiveMap: isNight ? crownBannerTex : null,
          emissiveIntensity: isNight ? 0.35 : 0,
        })
      : null;

    return {
      plinthLowGeo,
      plinthHighGeo,
      slabLowGeo,
      slabUpGeo,
      canopyGeos,
      strutsGeo,
      ribGeo,
      lowBayGeo,
      upBayGeo,
      galleryGeo,
      wingTex,
      pavBannerTex,
      crownBannerTex,
      plinthMat,
      apronMat,
      slabMat,
      bayMat,
      ribMat,
      galleryMat,
      wingMat,
      strutMat,
      orangeMat,
      charcoalMat,
      portalVoidMat,
      glassMat,
      pavBannerMat,
      crownBannerMat,
    };
  }, [aspectZ, isNight, layout]);

  useEffect(() => {
    return () => {
      resources.plinthLowGeo.dispose();
      resources.plinthHighGeo.dispose();
      resources.slabLowGeo.dispose();
      resources.slabUpGeo.dispose();
      resources.canopyGeos.forEach((g) => g.dispose());
      resources.strutsGeo.dispose();
      resources.ribGeo.dispose();
      resources.lowBayGeo.dispose();
      resources.upBayGeo.dispose();
      resources.galleryGeo.dispose();
      resources.wingTex?.dispose();
      resources.pavBannerTex?.dispose();
      resources.crownBannerTex?.dispose();
      resources.plinthMat.dispose();
      resources.apronMat.dispose();
      resources.slabMat.dispose();
      resources.bayMat.dispose();
      resources.ribMat.dispose();
      resources.galleryMat.dispose();
      resources.wingMat.dispose();
      resources.strutMat.dispose();
      resources.orangeMat.dispose();
      resources.charcoalMat.dispose();
      resources.portalVoidMat.dispose();
      resources.glassMat.dispose();
      resources.pavBannerMat?.dispose();
      resources.crownBannerMat?.dispose();
    };
  }, [resources]);

  useEffect(() => {
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    if (lowBayMeshRef.current) {
      layout.lowBays.forEach((b, i) => {
        dummy.position.set(b.x, 5.7, b.z);
        dummy.rotation.set(0, -b.theta + Math.PI / 2, 0);
        dummy.scale.set(b.w, 1, 1);
        dummy.updateMatrix();
        lowBayMeshRef.current!.setMatrixAt(i, dummy.matrix);
        lowBayMeshRef.current!.setColorAt(i, color.set(b.color));
      });
      lowBayMeshRef.current.instanceMatrix.needsUpdate = true;
      if (lowBayMeshRef.current.instanceColor) lowBayMeshRef.current.instanceColor.needsUpdate = true;
    }

    if (upBayMeshRef.current) {
      layout.upBays.forEach((b, i) => {
        dummy.position.set(b.x, 20.6, b.z);
        dummy.rotation.set(0, -b.theta + Math.PI / 2, 0);
        dummy.scale.set(b.w, 1, 1);
        dummy.updateMatrix();
        upBayMeshRef.current!.setMatrixAt(i, dummy.matrix);
        upBayMeshRef.current!.setColorAt(i, color.set(b.color));
      });
      upBayMeshRef.current.instanceMatrix.needsUpdate = true;
      if (upBayMeshRef.current.instanceColor) upBayMeshRef.current.instanceColor.needsUpdate = true;
    }

    if (ribMeshRef.current) {
      layout.ribs.forEach((r, i) => {
        dummy.position.set(r.x, r.h * 0.5 + 0.5, r.z);
        dummy.rotation.set(0, -r.theta + Math.PI / 2, 0);
        dummy.scale.set(1, r.h, 1);
        dummy.updateMatrix();
        ribMeshRef.current!.setMatrixAt(i, dummy.matrix);
      });
      ribMeshRef.current.instanceMatrix.needsUpdate = true;
    }

    if (galleryMeshRef.current) {
      layout.galleries.forEach((g, i) => {
        dummy.position.set(g.x, g.y, g.z);
        dummy.rotation.set(0, -g.theta + Math.PI / 2, 0);
        dummy.scale.set(g.w, 1, 1);
        dummy.updateMatrix();
        galleryMeshRef.current!.setMatrixAt(i, dummy.matrix);
        galleryMeshRef.current!.setColorAt(i, color.set(g.color));
      });
      galleryMeshRef.current.instanceMatrix.needsUpdate = true;
      if (galleryMeshRef.current.instanceColor) galleryMeshRef.current.instanceColor.needsUpdate = true;
    }
  }, [layout]);

  const pavTheta = Math.PI * 1.5;
  const pavX = Math.cos(pavTheta) * 119.2;
  const pavZ = Math.sin(pavTheta) * 119.2 * aspectZ;
  const pavRotY = 0;

  return (
    <group name="uppal-exterior-shell">
      <mesh geometry={resources.plinthLowGeo} material={resources.plinthMat} position={[0, 0.02, 0]} receiveShadow />
      <mesh geometry={resources.plinthHighGeo} material={resources.apronMat} position={[0, 0.04, 0]} receiveShadow />
      <mesh geometry={resources.slabLowGeo} material={resources.slabMat} position={[0, 11.8, 0]} castShadow receiveShadow />
      <mesh geometry={resources.slabUpGeo} material={resources.slabMat} position={[0, 27.2, 0]} castShadow receiveShadow />

      <instancedMesh ref={lowBayMeshRef} geometry={resources.lowBayGeo} material={resources.bayMat} args={[undefined, undefined, layout.lowBays.length]} castShadow receiveShadow />
      <instancedMesh ref={upBayMeshRef} geometry={resources.upBayGeo} material={resources.bayMat} args={[undefined, undefined, layout.upBays.length]} castShadow receiveShadow />
      <instancedMesh ref={ribMeshRef} geometry={resources.ribGeo} material={resources.ribMat} args={[undefined, undefined, layout.ribs.length]} castShadow receiveShadow />
      <instancedMesh ref={galleryMeshRef} geometry={resources.galleryGeo} material={resources.galleryMat} args={[undefined, undefined, layout.galleries.length]} receiveShadow />

      {/* Sweeping white curved wing canopies + radial steel trusses */}
      {resources.canopyGeos.map((geo, idx) => (
        <mesh key={`uppal-wing-${idx}`} geometry={geo} material={resources.wingMat} castShadow receiveShadow />
      ))}
      <lineSegments geometry={resources.strutsGeo} material={resources.strutMat} />

      {/* 8 Perimeter gate portals with fiery-orange & charcoal canopies */}
      {layout.portalAngles.map((theta, idx) => {
        const pr = layout.lowR + 0.9;
        const px = Math.cos(theta) * pr;
        const pz = Math.sin(theta) * pr * aspectZ;
        const rotY = -theta + Math.PI / 2;
        return (
          <group key={`uppal-portal-${idx}`} position={[px, 0.85, pz]} rotation={[0, rotY, 0]}>
            <mesh material={resources.portalVoidMat} position={[0, 3.0, -0.35]}>
              <boxGeometry args={[10.4, 6.0, 2.2]} />
            </mesh>
            <mesh material={idx % 2 === 0 ? resources.orangeMat : resources.charcoalMat} position={[0, 6.6, 1.85]} castShadow>
              <boxGeometry args={[13.2, 0.85, 4.6]} />
            </mesh>
            <mesh material={resources.slabMat} position={[-5.9, 3.3, 0.6]} castShadow>
              <boxGeometry args={[1.3, 6.6, 2.4]} />
            </mesh>
            <mesh material={resources.slabMat} position={[5.9, 3.3, 0.6]} castShadow>
              <boxGeometry args={[1.3, 6.6, 2.4]} />
            </mesh>
          </group>
        );
      })}

      {/* Stepped VVS Laxman Pavilion / Corporate Box glass block (clean layered Z planes) */}
      <group position={[pavX, 0.85, pavZ]} rotation={[0, pavRotY, 0]} name="uppal-vvs-pavilion">
        <mesh material={resources.slabMat} position={[0, 10.2, 0]} castShadow receiveShadow>
          <boxGeometry args={[72, 20.4, 14.0]} />
        </mesh>
        <mesh material={resources.apronMat} position={[0, 24.4, -1.2]} castShadow receiveShadow>
          <boxGeometry args={[60, 10.2, 11.8]} />
        </mesh>

        {/* Smoked glazed corporate decks proud of concrete cores (front + rear) */}
        <mesh material={resources.glassMat} position={[0, 13.8, 7.28]}>
          <boxGeometry args={[64, 7.8, 0.3]} />
        </mesh>
        <mesh material={resources.glassMat} position={[0, 13.8, -7.28]}>
          <boxGeometry args={[64, 7.8, 0.3]} />
        </mesh>
        <mesh material={resources.glassMat} position={[0, 24.4, 4.98]}>
          <boxGeometry args={[52, 6.6, 0.3]} />
        </mesh>
        <mesh material={resources.glassMat} position={[0, 24.4, -7.38]}>
          <boxGeometry args={[52, 6.6, 0.3]} />
        </mesh>

        {/* Vertical charcoal mullions proud of glazing */}
        {[-27, -20.25, -13.5, -6.75, 0, 6.75, 13.5, 20.25, 27].map((mx) => (
          <group key={`uppal-mvl-${mx}`}>
            <mesh material={resources.charcoalMat} position={[mx, 13.8, 7.6]}>
              <boxGeometry args={[0.5, 8.0, 0.24]} />
            </mesh>
            <mesh material={resources.charcoalMat} position={[mx, 13.8, -7.6]}>
              <boxGeometry args={[0.5, 8.0, 0.24]} />
            </mesh>
          </group>
        ))}

        {/* Fiery orange & charcoal horizontal spandrel beams */}
        <mesh material={resources.orangeMat} position={[0, 19.8, 7.7]}>
          <boxGeometry args={[73.2, 1.4, 1.0]} />
        </mesh>
        <mesh material={resources.charcoalMat} position={[0, 29.0, 5.4]}>
          <boxGeometry args={[61.2, 1.25, 0.95]} />
        </mesh>

        {/* Disposable CanvasTexture banners seated cleanly proud of fascias (zero z-fighting) */}
        {resources.pavBannerMat && (
          <mesh material={resources.pavBannerMat} position={[0, 20.1, 8.5]}>
            <planeGeometry args={[48, 3.4]} />
          </mesh>
        )}
        {resources.crownBannerMat && (
          <mesh material={resources.crownBannerMat} position={[0, 29.2, 6.2]}>
            <planeGeometry args={[32, 2.5]} />
          </mesh>
        )}
      </group>
    </group>
  );
}

/**
 * Tall tapered 4-chord steel-lattice floodlight tower with angled LED luminaire
 * grids for Rajiv Gandhi International Stadium (Uppal, Hyderabad).
 */
function UppalFloodlightMast({
  position,
  rotationY,
  height,
  isNight,
}: {
  position: readonly [number, number, number];
  rotationY: number;
  height: number;
  isNight: boolean;
}) {
  const resources = useMemo(() => {
    const pts: number[] = [];
    const baseHalf = 2.95;
    const topHalf = 0.98;
    const levels = 12;

    const corner = (level: number, sx: number, sz: number): [number, number, number] => {
      const f = level / levels;
      const half = THREE.MathUtils.lerp(baseHalf, topHalf, f);
      return [sx * half, f * height, sz * half];
    };

    const signs: Array<[number, number]> = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ];

    for (const [sx, sz] of signs) {
      pts.push(...corner(0, sx, sz), ...corner(levels, sx, sz));
    }
    for (let i = 0; i < levels; i++) {
      for (let f = 0; f < 4; f++) {
        const [ax, az] = signs[f];
        const [bx, bz] = signs[(f + 1) % 4];
        pts.push(...corner(i + 1, ax, az), ...corner(i + 1, bx, bz));
        pts.push(...corner(i, ax, az), ...corner(i + 1, bx, bz));
        pts.push(...corner(i, bx, bz), ...corner(i + 1, ax, az));
      }
    }

    const latticeGeo = new THREE.BufferGeometry();
    latticeGeo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    const latticeMat = new THREE.LineBasicMaterial({ color: '#94A3B8' });
    const steelMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.4, metalness: 0.82 });
    const concreteMat = new THREE.MeshStandardMaterial({ color: '#94A3B8', roughness: 0.88 });
    const ledMat = new THREE.MeshStandardMaterial({
      color: '#FFFBEB',
      emissive: '#FED7AA',
      emissiveIntensity: isNight ? 3.3 : 0.2,
      toneMapped: false,
    });
    return { latticeGeo, latticeMat, steelMat, concreteMat, ledMat };
  }, [height, isNight]);

  useEffect(() => {
    return () => {
      resources.latticeGeo.dispose();
      resources.latticeMat.dispose();
      resources.steelMat.dispose();
      resources.concreteMat.dispose();
      resources.ledMat.dispose();
    };
  }, [resources]);

  return (
    <group position={[position[0], position[1], position[2]]} rotation={[0, rotationY, 0]}>
      <mesh material={resources.concreteMat} position={[0, 1.3, 0]} castShadow receiveShadow>
        <boxGeometry args={[6.8, 2.6, 6.8]} />
      </mesh>
      <lineSegments geometry={resources.latticeGeo} material={resources.latticeMat} />
      <mesh material={resources.steelMat} position={[0, height * 0.56, 0]}>
        <boxGeometry args={[4.1, 0.45, 4.1]} />
      </mesh>
      <mesh material={resources.steelMat} position={[0, height + 0.35, 0]}>
        <boxGeometry args={[6.8, 0.55, 3.6]} />
      </mesh>
      <group position={[0, height + 3.2, 1.1]} rotation={[0.38, 0, 0]}>
        <mesh material={resources.steelMat} position={[0, 0, -0.45]}>
          <boxGeometry args={[14.4, 7.2, 0.65]} />
        </mesh>
        {[-2.1, 0, 2.1].map((ry, idx) => (
          <group key={idx} position={[0, ry, 0]}>
            <mesh material={resources.ledMat} position={[-3.35, 0, 0.1]} rotation={[0, 0.09, 0]}>
              <boxGeometry args={[5.9, 1.6, 0.52]} />
            </mesh>
            <mesh material={resources.ledMat} position={[3.35, 0, 0.1]} rotation={[0, -0.09, 0]}>
              <boxGeometry args={[5.9, 1.6, 0.52]} />
            </mesh>
          </group>
        ))}
      </group>
      {isNight && (
        <mesh position={[0, height * 0.52, -24]} rotation={[0.92, 0, 0]}>
          <coneGeometry args={[22, 68, 14, 1, true]} />
          <meshBasicMaterial color="#FED7AA" transparent opacity={0.044} side={THREE.DoubleSide} depthWrite={false} />
        </mesh>
      )}
    </group>
  );
}

/**
 * Ekana Cricket Stadium (Lucknow) exterior shell (Skyline Architects brief):
 * - Warm off-white/cream concrete outer facade (`#E7E2D8` / `#DDD6C8`) with
 *   faceted perimeter bays, recessed colonnade rhythm, and warm sandstone ribs.
 * - Curved corner/end rotunda massing with colonnade pillars and a disposable
 *   geometric/jali perforated screen `CanvasTexture` band.
 * - Subtle wave-patterned roof canopy rim with clean underside soffit and crisp
 *   ridge trim, supported by radial steel trusses.
 * - Stepped warm-stone & glazed South Pavilion block with non-overlapping
 *   mullions and proud disposable `CanvasTexture` banners.
 */
function EkanaExteriorShell({
  spec,
  isNight,
}: {
  spec: StadiumArchitecturalSpec;
  isNight: boolean;
}) {
  const aspectZ = spec.aspectZ;
  const lowBayMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const upBayMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const ribMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const jaliMeshRef = useRef<THREE.InstancedMesh | null>(null);

  const layout = useMemo(() => {
    const lowR = 96.2;
    const upR = 117.2;
    const segCount = 72;
    const lowBays: Array<{ x: number; z: number; theta: number; w: number; color: string }> = [];
    const upBays: Array<{ x: number; z: number; theta: number; w: number; color: string }> = [];
    const ribs: Array<{ x: number; z: number; theta: number; h: number }> = [];
    const jaliBands: Array<{ x: number; y: number; z: number; theta: number; w: number }> = [];

    for (let i = 0; i < segCount; i++) {
      const theta = ((i + 0.5) / segCount) * Math.PI * 2;
      const segWLow = ((2 * Math.PI) / segCount) * lowR * 1.03;
      const segWUp = ((2 * Math.PI) / segCount) * upR * 1.03;

      lowBays.push({
        x: Math.cos(theta) * lowR,
        z: Math.sin(theta) * lowR * aspectZ,
        theta,
        w: segWLow,
        color: i % 3 === 0 ? '#ECE7DD' : i % 2 === 0 ? '#E7E2D8' : '#DDD6C8',
      });
      upBays.push({
        x: Math.cos(theta) * upR,
        z: Math.sin(theta) * upR * aspectZ,
        theta,
        w: segWUp,
        color: i % 3 === 0 ? '#F2EEE6' : i % 2 === 0 ? '#E7E2D8' : '#DDD6C8',
      });
      ribs.push({
        x: Math.cos(theta) * (upR + 1.08),
        z: Math.sin(theta) * (upR + 1.08) * aspectZ,
        theta,
        h: 28.0,
      });
      jaliBands.push({
        x: Math.cos(theta) * (lowR + 0.86),
        y: 12.6,
        z: Math.sin(theta) * (lowR + 0.86) * aspectZ,
        theta,
        w: segWLow * 0.96,
      });
    }

    const portalAngles = Array.from({ length: 8 }, (_, i) => (i / 8) * Math.PI * 2 + Math.PI / 8);
    // Curved corner/end rotunda massing with colonnade pillars
    const rotundaAngles = [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75];
    return { lowR, upR, lowBays, upBays, ribs, jaliBands, portalAngles, rotundaAngles };
  }, [aspectZ]);

  const resources = useMemo(() => {
    const buildEllipticalRing = (innerR: number, outerR: number, h: number, segs = 96) => {
      const shape = new THREE.Shape();
      shape.absellipse(0, 0, outerR, outerR * aspectZ, 0, Math.PI * 2, false, 0);
      const hole = new THREE.Path();
      hole.absellipse(0, 0, innerR, innerR * aspectZ, 0, Math.PI * 2, true, 0);
      shape.holes.push(hole);
      const geo = new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false, curveSegments: segs });
      geo.rotateX(-Math.PI / 2);
      return geo;
    };

    // Subtle wave-patterned roof canopy with clean underside soffit
    const buildWaveHaloCanopy = (innerR: number, outerR: number, innerY: number, outerY: number, segs = 96) => {
      const positions: number[] = [];
      const uvs: number[] = [];
      const pt = (theta: number, r: number, y: number): [number, number, number] => [
        Math.cos(theta) * r,
        y,
        Math.sin(theta) * r * aspectZ,
      ];
      for (let i = 0; i < segs; i++) {
        const u0 = i / segs;
        const u1 = (i + 1) / segs;
        const t0 = u0 * Math.PI * 2;
        const t1 = u1 * Math.PI * 2;
        const wave0 = Math.sin(t0 * 16) * 0.95;
        const wave1 = Math.sin(t1 * 16) * 0.95;
        const rIn0 = innerR + Math.cos(t0 * 16) * 0.85;
        const rIn1 = innerR + Math.cos(t1 * 16) * 0.85;
        const i0 = pt(t0, rIn0, innerY + wave0);
        const i1 = pt(t1, rIn1, innerY + wave1);
        const o0 = pt(t0, outerR, outerY + wave0 * 0.48);
        const o1 = pt(t1, outerR, outerY + wave1 * 0.48);
        positions.push(...i0, ...i1, ...o1, ...i0, ...o1, ...o0);
        uvs.push(u0, 0, u1, 0, u1, 1, u0, 0, u1, 1, u0, 1);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.computeVertexNormals();
      return geo;
    };

    const makeHaloTexture = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 256;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      const grad = ctx.createLinearGradient(0, 0, 0, 256);
      grad.addColorStop(0, '#FAF8F5');
      grad.addColorStop(0.72, '#EDE8DE');
      grad.addColorStop(1, '#DDD6C8');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 512, 256);
      ctx.strokeStyle = 'rgba(71, 85, 105, 0.16)';
      ctx.lineWidth = 3;
      for (let x = 0; x < 512; x += 32) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, 256);
        ctx.stroke();
      }
      // Subtle slate & warm terracotta ridge/eave trim
      ctx.fillStyle = '#475569';
      ctx.fillRect(0, 0, 512, 9);
      ctx.fillStyle = '#C97A7E';
      ctx.fillRect(0, 9, 512, 5);
      const tex = new THREE.CanvasTexture(canvas);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.repeat.set(8, 1);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      tex.needsUpdate = true;
      return tex;
    };

    // Disposable Lucknow geometric / jali perforated screen band texture
    const makeJaliTexture = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 128;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.fillStyle = isNight ? '#1E293B' : '#3E4C5E';
      ctx.fillRect(0, 0, 512, 128);
      ctx.strokeStyle = isNight ? '#FDE68A' : '#E7E2D8';
      ctx.lineWidth = 5;
      for (let x = 0; x <= 512; x += 32) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + 32, 64);
        ctx.lineTo(x, 128);
        ctx.lineTo(x - 32, 64);
        ctx.closePath();
        ctx.stroke();
      }
      ctx.fillStyle = '#DDD6C8';
      ctx.fillRect(0, 0, 512, 10);
      ctx.fillRect(0, 118, 512, 10);
      const tex = new THREE.CanvasTexture(canvas);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.repeat.set(2, 1);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      tex.needsUpdate = true;
      return tex;
    };

    const makeBannerTexture = (title: string, subtitle: string, accent: string) => {
      const canvas = document.createElement('canvas');
      canvas.width = 1024;
      canvas.height = 156;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.fillStyle = '#1E293B';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = accent;
      ctx.fillRect(0, 0, canvas.width, 12);
      ctx.fillRect(0, canvas.height - 12, canvas.width, 12);
      ctx.font = 'bold 50px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillStyle = '#FAF8F5';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(title, canvas.width / 2, 64);
      ctx.font = '600 27px "JetBrains Mono", ui-monospace, monospace';
      ctx.fillStyle = '#E7E2D8';
      ctx.fillText(subtitle, canvas.width / 2, 118);
      const tex = new THREE.CanvasTexture(canvas);
      tex.anisotropy = 4;
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.needsUpdate = true;
      return tex;
    };

    const plinthLowGeo = buildEllipticalRing(90, 136, 0.55);
    const plinthHighGeo = buildEllipticalRing(92, 124, 0.85);
    const slabLowGeo = buildEllipticalRing(94.8, 100.2, 1.45);
    const slabUpGeo = buildEllipticalRing(115.2, 121.6, 1.65);
    const haloRoofGeo = buildWaveHaloCanopy(90.5, 121.2, 31.4, 28.8, 96);
    // Clean underside soffit ring directly beneath the wave canopy
    const soffitGeo = buildWaveHaloCanopy(91.2, 120.6, 30.7, 28.2, 96);

    // Inner & outer wave ridge trim tubes
    const innerPts: THREE.Vector3[] = [];
    const outerPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 96; i++) {
      const a = (i / 96) * Math.PI * 2;
      const w = Math.sin(a * 16) * 0.95;
      const rIn = 90.5 + Math.cos(a * 16) * 0.85;
      innerPts.push(new THREE.Vector3(Math.cos(a) * rIn, 31.4 + w, Math.sin(a) * rIn * aspectZ));
      outerPts.push(new THREE.Vector3(Math.cos(a) * 121.2, 28.8 + w * 0.48, Math.sin(a) * 121.2 * aspectZ));
    }
    const innerRidgeTubeGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(innerPts, true), 96, 0.36, 8, true);
    const outerRidgeTubeGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(outerPts, true), 96, 0.52, 8, true);

    // Batched radial steel trusses supporting wave canopy
    const strutPts: number[] = [];
    const p3 = (theta: number, r: number, y: number): [number, number, number] => [
      Math.cos(theta) * r,
      y,
      Math.sin(theta) * r * aspectZ,
    ];
    for (let i = 0; i < 48; i++) {
      const t = (i / 48) * Math.PI * 2;
      const w = Math.sin(t * 16) * 0.95;
      const rIn = 90.5 + Math.cos(t * 16) * 0.85;
      strutPts.push(...p3(t, rIn, 30.8 + w), ...p3(t, 121.2, 28.4 + w * 0.48));
      strutPts.push(...p3(t, 118.2, 27.2), ...p3(t, (rIn + 121.2) * 0.5, 29.6 + w * 0.7));
      strutPts.push(...p3(t, 118.2, 21.8), ...p3(t, 121.2, 28.4 + w * 0.48));
    }
    const strutsGeo = new THREE.BufferGeometry();
    strutsGeo.setAttribute('position', new THREE.Float32BufferAttribute(strutPts, 3));

    const ribGeo = new THREE.BoxGeometry(1.1, 1, 2.45);
    const lowBayGeo = new THREE.BoxGeometry(1, 10.2, 1.32);
    const upBayGeo = new THREE.BoxGeometry(1, 12.2, 1.32);
    const jaliBandGeo = new THREE.BoxGeometry(1, 3.2, 0.42);
    const rotundaColGeo = new THREE.CylinderGeometry(0.58, 0.72, 26.8, 8);

    const haloTex = makeHaloTexture();
    const jaliTex = makeJaliTexture();
    const pavBannerTex = makeBannerTexture('EKANA STADIUM • LUCKNOW', 'ATAL BIHARI VAJPAYEE ARENA • UPCA', '#E07A5F');
    const crownBannerTex = makeBannerTexture('SPORTZ CITY • LUCKNOW', 'ESTIMATED 3D DIGITAL TWIN', '#7DD3FC');

    const plinthMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.92 });
    const apronMat = new THREE.MeshStandardMaterial({ color: '#A8A29E', roughness: 0.86 });
    const creamSlabMat = new THREE.MeshStandardMaterial({ color: '#E7E2D8', roughness: 0.8 });
    const warmStoneMat = new THREE.MeshStandardMaterial({ color: '#DDD6C8', roughness: 0.82 });
    const bayMat = new THREE.MeshStandardMaterial({ roughness: 0.84, metalness: 0.04 });
    const ribMat = new THREE.MeshStandardMaterial({ color: '#64748B', roughness: 0.56, metalness: 0.28 });
    const jaliMat = new THREE.MeshStandardMaterial({
      map: jaliTex ?? undefined,
      color: '#FFFFFF',
      roughness: 0.62,
      metalness: 0.16,
      emissive: isNight ? '#FDE68A' : '#000000',
      emissiveMap: isNight ? jaliTex ?? null : null,
      emissiveIntensity: isNight ? 0.18 : 0,
    });
    const haloMat = new THREE.MeshStandardMaterial({
      map: haloTex ?? undefined,
      color: '#FFFFFF',
      roughness: 0.36,
      metalness: 0.08,
      side: THREE.DoubleSide,
    });
    const soffitMat = new THREE.MeshStandardMaterial({ color: '#DDD6C8', roughness: 0.7, side: THREE.DoubleSide });
    const strutMat = new THREE.LineBasicMaterial({ color: isNight ? '#94A3B8' : '#64748B' });
    const ringTubeMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.38, metalness: 0.78 });
    const slateMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.5, metalness: 0.35 });
    const coralAccentMat = new THREE.MeshStandardMaterial({ color: '#C97A7E', roughness: 0.48, metalness: 0.18 });
    const portalVoidMat = new THREE.MeshStandardMaterial({ color: '#0F172A', roughness: 0.95 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: isNight ? '#FEF3C7' : '#BAE6FD',
      emissive: isNight ? '#F59E0B' : '#38BDF8',
      emissiveIntensity: isNight ? 0.52 : 0.12,
      roughness: 0.14,
      metalness: 0.78,
    });
    const pavBannerMat = pavBannerTex
      ? new THREE.MeshStandardMaterial({
          map: pavBannerTex,
          roughness: 0.42,
          emissive: isNight ? '#FFFFFF' : '#000000',
          emissiveMap: isNight ? pavBannerTex : null,
          emissiveIntensity: isNight ? 0.28 : 0,
        })
      : null;
    const crownBannerMat = crownBannerTex
      ? new THREE.MeshStandardMaterial({
          map: crownBannerTex,
          roughness: 0.4,
          emissive: isNight ? '#FFFFFF' : '#000000',
          emissiveMap: isNight ? crownBannerTex : null,
          emissiveIntensity: isNight ? 0.32 : 0,
        })
      : null;

    return {
      plinthLowGeo,
      plinthHighGeo,
      slabLowGeo,
      slabUpGeo,
      haloRoofGeo,
      soffitGeo,
      innerRidgeTubeGeo,
      outerRidgeTubeGeo,
      strutsGeo,
      ribGeo,
      lowBayGeo,
      upBayGeo,
      jaliBandGeo,
      rotundaColGeo,
      haloTex,
      jaliTex,
      pavBannerTex,
      crownBannerTex,
      plinthMat,
      apronMat,
      creamSlabMat,
      warmStoneMat,
      bayMat,
      ribMat,
      jaliMat,
      haloMat,
      soffitMat,
      strutMat,
      ringTubeMat,
      slateMat,
      coralAccentMat,
      portalVoidMat,
      glassMat,
      pavBannerMat,
      crownBannerMat,
    };
  }, [aspectZ, isNight]);

  useEffect(() => {
    return () => {
      resources.plinthLowGeo.dispose();
      resources.plinthHighGeo.dispose();
      resources.slabLowGeo.dispose();
      resources.slabUpGeo.dispose();
      resources.haloRoofGeo.dispose();
      resources.soffitGeo.dispose();
      resources.innerRidgeTubeGeo.dispose();
      resources.outerRidgeTubeGeo.dispose();
      resources.strutsGeo.dispose();
      resources.ribGeo.dispose();
      resources.lowBayGeo.dispose();
      resources.upBayGeo.dispose();
      resources.jaliBandGeo.dispose();
      resources.rotundaColGeo.dispose();
      resources.haloTex?.dispose();
      resources.jaliTex?.dispose();
      resources.pavBannerTex?.dispose();
      resources.crownBannerTex?.dispose();
      resources.plinthMat.dispose();
      resources.apronMat.dispose();
      resources.creamSlabMat.dispose();
      resources.warmStoneMat.dispose();
      resources.bayMat.dispose();
      resources.ribMat.dispose();
      resources.jaliMat.dispose();
      resources.haloMat.dispose();
      resources.soffitMat.dispose();
      resources.strutMat.dispose();
      resources.ringTubeMat.dispose();
      resources.slateMat.dispose();
      resources.coralAccentMat.dispose();
      resources.portalVoidMat.dispose();
      resources.glassMat.dispose();
      resources.pavBannerMat?.dispose();
      resources.crownBannerMat?.dispose();
    };
  }, [resources]);

  useEffect(() => {
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    if (lowBayMeshRef.current) {
      layout.lowBays.forEach((b, i) => {
        dummy.position.set(b.x, 5.6, b.z);
        dummy.rotation.set(0, -b.theta + Math.PI / 2, 0);
        dummy.scale.set(b.w, 1, 1);
        dummy.updateMatrix();
        lowBayMeshRef.current!.setMatrixAt(i, dummy.matrix);
        lowBayMeshRef.current!.setColorAt(i, color.set(b.color));
      });
      lowBayMeshRef.current.instanceMatrix.needsUpdate = true;
      if (lowBayMeshRef.current.instanceColor) lowBayMeshRef.current.instanceColor.needsUpdate = true;
    }

    if (upBayMeshRef.current) {
      layout.upBays.forEach((b, i) => {
        dummy.position.set(b.x, 20.2, b.z);
        dummy.rotation.set(0, -b.theta + Math.PI / 2, 0);
        dummy.scale.set(b.w, 1, 1);
        dummy.updateMatrix();
        upBayMeshRef.current!.setMatrixAt(i, dummy.matrix);
        upBayMeshRef.current!.setColorAt(i, color.set(b.color));
      });
      upBayMeshRef.current.instanceMatrix.needsUpdate = true;
      if (upBayMeshRef.current.instanceColor) upBayMeshRef.current.instanceColor.needsUpdate = true;
    }

    if (ribMeshRef.current) {
      layout.ribs.forEach((r, i) => {
        dummy.position.set(r.x, r.h * 0.5 + 0.5, r.z);
        dummy.rotation.set(0, -r.theta + Math.PI / 2, 0);
        dummy.scale.set(1, r.h, 1);
        dummy.updateMatrix();
        ribMeshRef.current!.setMatrixAt(i, dummy.matrix);
      });
      ribMeshRef.current.instanceMatrix.needsUpdate = true;
    }

    if (jaliMeshRef.current) {
      layout.jaliBands.forEach((g, i) => {
        dummy.position.set(g.x, g.y, g.z);
        dummy.rotation.set(0, -g.theta + Math.PI / 2, 0);
        dummy.scale.set(g.w, 1, 1);
        dummy.updateMatrix();
        jaliMeshRef.current!.setMatrixAt(i, dummy.matrix);
      });
      jaliMeshRef.current.instanceMatrix.needsUpdate = true;
    }
  }, [layout]);

  const pavTheta = Math.PI * 1.5;
  const pavX = Math.cos(pavTheta) * 118.2;
  const pavZ = Math.sin(pavTheta) * 118.2 * aspectZ;
  const pavRotY = 0;

  return (
    <group name="ekana-exterior-shell">
      <mesh geometry={resources.plinthLowGeo} material={resources.plinthMat} position={[0, 0.02, 0]} receiveShadow />
      <mesh geometry={resources.plinthHighGeo} material={resources.apronMat} position={[0, 0.04, 0]} receiveShadow />
      <mesh geometry={resources.slabLowGeo} material={resources.creamSlabMat} position={[0, 11.6, 0]} castShadow receiveShadow />
      <mesh geometry={resources.slabUpGeo} material={resources.warmStoneMat} position={[0, 26.8, 0]} castShadow receiveShadow />

      {/* Warm off-white / cream faceted outer shell & geometric jali screen band */}
      <instancedMesh ref={lowBayMeshRef} geometry={resources.lowBayGeo} material={resources.bayMat} args={[undefined, undefined, layout.lowBays.length]} castShadow receiveShadow />
      <instancedMesh ref={upBayMeshRef} geometry={resources.upBayGeo} material={resources.bayMat} args={[undefined, undefined, layout.upBays.length]} castShadow receiveShadow />
      <instancedMesh ref={ribMeshRef} geometry={resources.ribGeo} material={resources.ribMat} args={[undefined, undefined, layout.ribs.length]} castShadow receiveShadow />
      <instancedMesh ref={jaliMeshRef} geometry={resources.jaliBandGeo} material={resources.jaliMat} args={[undefined, undefined, layout.jaliBands.length]} receiveShadow />

      {/* Curved corner/end rotunda massing with colonnade pillars */}
      {layout.rotundaAngles.map((theta, idx) => {
        const rx = Math.cos(theta) * (layout.upR + 2.2);
        const rz = Math.sin(theta) * (layout.upR + 2.2) * aspectZ;
        const rotY = -theta + Math.PI / 2;
        return (
          <group key={`ekana-rotunda-${idx}`} position={[rx, 0.85, rz]} rotation={[0, rotY, 0]}>
            <mesh material={resources.warmStoneMat} position={[0, 13.8, -1.2]} castShadow receiveShadow>
              <cylinderGeometry args={[9.5, 10.2, 27.6, 16, 1, false, -Math.PI * 0.5, Math.PI]} />
            </mesh>
            <mesh material={resources.jaliMat} position={[0, 12.2, 1.4]}>
              <cylinderGeometry args={[9.95, 9.95, 3.6, 16, 1, true, -Math.PI * 0.48, Math.PI * 0.96]} />
            </mesh>
            {[-7.2, -3.6, 0, 3.6, 7.2].map((cx, cIdx) => {
              const zOff = Math.cos((cx / 9.2) * (Math.PI * 0.42)) * 9.8;
              return (
                <mesh
                  key={`ekana-rcol-${cIdx}`}
                  geometry={resources.rotundaColGeo}
                  material={resources.creamSlabMat}
                  position={[cx, 13.4, zOff - 1.2]}
                  castShadow
                />
              );
            })}
            <mesh material={resources.creamSlabMat} position={[0, 27.9, -1.2]} castShadow>
              <cylinderGeometry args={[10.4, 10.4, 1.4, 16, 1, false, -Math.PI * 0.5, Math.PI]} />
            </mesh>
          </group>
        );
      })}

      {/* Wave-patterned halo roof canopy + clean underside soffit + ridge trim tubes + radial trusses */}
      <mesh geometry={resources.haloRoofGeo} material={resources.haloMat} castShadow receiveShadow />
      <mesh geometry={resources.soffitGeo} material={resources.soffitMat} receiveShadow />
      <mesh geometry={resources.innerRidgeTubeGeo} material={resources.ringTubeMat} />
      <mesh geometry={resources.outerRidgeTubeGeo} material={resources.ringTubeMat} />
      <lineSegments geometry={resources.strutsGeo} material={resources.strutMat} />

      {/* 8 Warm-stone perimeter gate portals */}
      {layout.portalAngles.map((theta, idx) => {
        const pr = layout.lowR + 0.9;
        const px = Math.cos(theta) * pr;
        const pz = Math.sin(theta) * pr * aspectZ;
        const rotY = -theta + Math.PI / 2;
        return (
          <group key={`ekana-portal-${idx}`} position={[px, 0.85, pz]} rotation={[0, rotY, 0]}>
            <mesh material={resources.portalVoidMat} position={[0, 3.0, -0.35]}>
              <boxGeometry args={[10.4, 6.0, 2.2]} />
            </mesh>
            <mesh material={resources.creamSlabMat} position={[0, 6.6, 1.85]} castShadow>
              <boxGeometry args={[13.4, 0.9, 4.6]} />
            </mesh>
            <mesh material={resources.coralAccentMat} position={[0, 7.12, 4.2]}>
              <boxGeometry args={[12.4, 0.28, 0.22]} />
            </mesh>
            <mesh material={resources.warmStoneMat} position={[-5.9, 3.3, 0.6]} castShadow>
              <boxGeometry args={[1.3, 6.6, 2.4]} />
            </mesh>
            <mesh material={resources.warmStoneMat} position={[5.9, 3.3, 0.6]} castShadow>
              <boxGeometry args={[1.3, 6.6, 2.4]} />
            </mesh>
          </group>
        );
      })}

      {/* Stepped warm-stone South Pavilion / Corporate Box block (clean non-overlapping Z layers) */}
      <group position={[pavX, 0.85, pavZ]} rotation={[0, pavRotY, 0]} name="ekana-south-pavilion">
        <mesh material={resources.creamSlabMat} position={[0, 10.0, 0]} castShadow receiveShadow>
          <boxGeometry args={[72, 20.0, 13.8]} />
        </mesh>
        <mesh material={resources.warmStoneMat} position={[0, 24.0, -1.2]} castShadow receiveShadow>
          <boxGeometry args={[60, 10.0, 11.6]} />
        </mesh>

        {/* Glazed corporate decks proud of warm-stone cores (front + rear) */}
        <mesh material={resources.glassMat} position={[0, 13.6, 7.18]}>
          <boxGeometry args={[64, 7.6, 0.3]} />
        </mesh>
        <mesh material={resources.glassMat} position={[0, 13.6, -7.18]}>
          <boxGeometry args={[64, 7.6, 0.3]} />
        </mesh>
        <mesh material={resources.glassMat} position={[0, 24.0, 4.88]}>
          <boxGeometry args={[52, 6.4, 0.3]} />
        </mesh>
        <mesh material={resources.glassMat} position={[0, 24.0, -7.28]}>
          <boxGeometry args={[52, 6.4, 0.3]} />
        </mesh>

        {/* Vertical slate structural mullions proud of glazing */}
        {[-27, -20.25, -13.5, -6.75, 0, 6.75, 13.5, 20.25, 27].map((mx) => (
          <group key={`ekana-mvl-${mx}`}>
            <mesh material={resources.slateMat} position={[mx, 13.6, 7.5]}>
              <boxGeometry args={[0.5, 7.8, 0.24]} />
            </mesh>
            <mesh material={resources.slateMat} position={[mx, 13.6, -7.5]}>
              <boxGeometry args={[0.5, 7.8, 0.24]} />
            </mesh>
          </group>
        ))}

        {/* Warm slate & muted terracotta-coral horizontal spandrel beams */}
        <mesh material={resources.slateMat} position={[0, 19.4, 7.6]}>
          <boxGeometry args={[73.2, 1.35, 1.0]} />
        </mesh>
        <mesh material={resources.coralAccentMat} position={[0, 20.26, 7.88]}>
          <boxGeometry args={[72.6, 0.36, 0.38]} />
        </mesh>
        <mesh material={resources.slateMat} position={[0, 28.6, 5.3]}>
          <boxGeometry args={[61.2, 1.2, 0.95]} />
        </mesh>

        {/* Disposable CanvasTexture banners seated cleanly proud of fascias (zero z-fighting) */}
        {resources.pavBannerMat && (
          <mesh material={resources.pavBannerMat} position={[0, 19.7, 8.4]}>
            <planeGeometry args={[48, 3.4]} />
          </mesh>
        )}
        {resources.crownBannerMat && (
          <mesh material={resources.crownBannerMat} position={[0, 28.8, 6.1]}>
            <planeGeometry args={[32, 2.5]} />
          </mesh>
        )}
      </group>
    </group>
  );
}

/**
 * Slim tapered cylindrical pole floodlight mast with compact angled LED head
 * for Ekana Cricket Stadium (Lucknow) so it complements the curved facade.
 */
function EkanaFloodlightMast({
  position,
  rotationY,
  height,
  isNight,
}: {
  position: readonly [number, number, number];
  rotationY: number;
  height: number;
  isNight: boolean;
}) {
  const resources = useMemo(() => {
    const poleGeo = new THREE.CylinderGeometry(0.44, 1.08, height, 12);
    const poleMat = new THREE.MeshStandardMaterial({ color: '#94A3B8', roughness: 0.38, metalness: 0.78 });
    const steelMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.44, metalness: 0.82 });
    const concreteMat = new THREE.MeshStandardMaterial({ color: '#DDD6C8', roughness: 0.88 });
    const ledMat = new THREE.MeshStandardMaterial({
      color: '#F8FAFC',
      emissive: '#E0F2FE',
      emissiveIntensity: isNight ? 3.2 : 0.18,
      toneMapped: false,
    });
    return { poleGeo, poleMat, steelMat, concreteMat, ledMat };
  }, [height, isNight]);

  useEffect(() => {
    return () => {
      resources.poleGeo.dispose();
      resources.poleMat.dispose();
      resources.steelMat.dispose();
      resources.concreteMat.dispose();
      resources.ledMat.dispose();
    };
  }, [resources]);

  return (
    <group position={[position[0], position[1], position[2]]} rotation={[0, rotationY, 0]}>
      <mesh material={resources.concreteMat} position={[0, 1.0, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[1.8, 2.2, 2.0, 10]} />
      </mesh>
      <mesh geometry={resources.poleGeo} material={resources.poleMat} position={[0, height * 0.5, 0]} castShadow />
      <mesh material={resources.steelMat} position={[0, height * 0.64, 0]}>
        <cylinderGeometry args={[0.9, 0.9, 0.3, 12]} />
      </mesh>
      <mesh material={resources.steelMat} position={[0, height + 0.15, 0]}>
        <boxGeometry args={[11.2, 0.46, 1.3]} />
      </mesh>
      <group position={[0, height + 2.5, 0.8]} rotation={[0.38, 0, 0]}>
        <mesh material={resources.steelMat} position={[0, 0, -0.32]}>
          <boxGeometry args={[11.8, 5.0, 0.42]} />
        </mesh>
        {[-1.3, 1.3].map((ry, idx) => (
          <group key={idx} position={[0, ry, 0.08]}>
            <mesh material={resources.ledMat} position={[-2.8, 0, 0]}>
              <boxGeometry args={[5.0, 1.9, 0.32]} />
            </mesh>
            <mesh material={resources.ledMat} position={[2.8, 0, 0]}>
              <boxGeometry args={[5.0, 1.9, 0.32]} />
            </mesh>
          </group>
        ))}
      </group>
      {isNight && (
        <mesh position={[0, height * 0.52, -23]} rotation={[0.92, 0, 0]}>
          <coneGeometry args={[20, 64, 14, 1, true]} />
          <meshBasicMaterial color="#E0F2FE" transparent opacity={0.042} side={THREE.DoubleSide} depthWrite={false} />
        </mesh>
      )}
    </group>
  );
}

/**
 * Maharashtra Cricket Association (MCA) Stadium (Gahunje, Pune) exterior shell:
 * - Clean elliptical white/light-stone lower bowl rim with subtle slate ribs
 *   and recessed concourse shadow band (no uniform saffron drum walls).
 * - Low-profile tensioned white/off-white canopy bays along flanking stands.
 * - Prominent multi-bay curved/arched South Pavilion roof & hospitality block
 *   acting as the clear architectural anchor.
 * - Subtle low-poly Gahunje/Sahyadri hill ridge backdrop along one exterior
 *   flank without blocking the opposite horizon.
 */
function McaPuneExteriorShell({
  spec,
  isNight,
}: {
  spec: StadiumArchitecturalSpec;
  isNight: boolean;
}) {
  const aspectZ = spec.aspectZ;
  const lowBayMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const upBayMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const ribMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const galleryMeshRef = useRef<THREE.InstancedMesh | null>(null);

  const layout = useMemo(() => {
    const lowR = 95.8;
    const upR = 115.2;
    const segCount = 68;
    const lowBays: Array<{ x: number; z: number; theta: number; w: number; color: string }> = [];
    const upBays: Array<{ x: number; z: number; theta: number; w: number; color: string }> = [];
    const ribs: Array<{ x: number; z: number; theta: number; h: number }> = [];
    const galleries: Array<{ x: number; y: number; z: number; theta: number; w: number }> = [];

    for (let i = 0; i < segCount; i++) {
      const theta = ((i + 0.5) / segCount) * Math.PI * 2;
      const segWLow = ((2 * Math.PI) / segCount) * lowR * 1.03;
      const segWUp = ((2 * Math.PI) / segCount) * upR * 1.03;

      lowBays.push({
        x: Math.cos(theta) * lowR,
        z: Math.sin(theta) * lowR * aspectZ,
        theta,
        w: segWLow,
        color: i % 3 === 0 ? '#F8FAFC' : i % 2 === 0 ? '#F1F5F9' : '#E7E4DD',
      });
      upBays.push({
        x: Math.cos(theta) * upR,
        z: Math.sin(theta) * upR * aspectZ,
        theta,
        w: segWUp,
        color: i % 2 === 0 ? '#F8FAFC' : '#E5E0D8',
      });
      ribs.push({
        x: Math.cos(theta) * (upR + 1.0),
        z: Math.sin(theta) * (upR + 1.0) * aspectZ,
        theta,
        h: 25.8,
      });
      galleries.push({
        x: Math.cos(theta) * (lowR + 0.65),
        y: 12.2,
        z: Math.sin(theta) * (lowR + 0.65) * aspectZ,
        theta,
        w: segWLow * 0.94,
      });
    }

    const portalAngles = Array.from({ length: 8 }, (_, i) => (i / 8) * Math.PI * 2 + Math.PI / 8);

    // Low-profile tensioned white canopy bays along flanking East/West/North stands
    const flankArcs = [
      { start: Math.PI * 1.74, end: Math.PI * 2.22, innerR: 93.0, outerR: 118.8, baseY: 27.6, waveAmp: 1.8, bays: 8 },
      { start: Math.PI * 0.34, end: Math.PI * 0.66, innerR: 93.0, outerR: 118.4, baseY: 27.4, waveAmp: 1.6, bays: 6 },
      { start: Math.PI * 0.78, end: Math.PI * 1.26, innerR: 93.0, outerR: 118.8, baseY: 27.6, waveAmp: 1.8, bays: 8 },
    ];

    return { lowR, upR, lowBays, upBays, ribs, galleries, portalAngles, flankArcs };
  }, [aspectZ]);

  const resources = useMemo(() => {
    const buildEllipticalRing = (innerR: number, outerR: number, h: number, segs = 96) => {
      const shape = new THREE.Shape();
      shape.absellipse(0, 0, outerR, outerR * aspectZ, 0, Math.PI * 2, false, 0);
      const hole = new THREE.Path();
      hole.absellipse(0, 0, innerR, innerR * aspectZ, 0, Math.PI * 2, true, 0);
      shape.holes.push(hole);
      const geo = new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false, curveSegments: segs });
      geo.rotateX(-Math.PI / 2);
      return geo;
    };

    // Low-profile tensioned white/off-white flanking canopy bay
    const buildLowProfileCanopy = (arc: (typeof layout.flankArcs)[number]) => {
      const positions: number[] = [];
      const uvs: number[] = [];
      const radialSteps = 3;
      const segs = arc.bays * 4;
      const pt = (theta: number, r: number, y: number): [number, number, number] => [
        Math.cos(theta) * r,
        y,
        Math.sin(theta) * r * aspectZ,
      ];
      const evalSurface = (u: number, v: number): [number, number, number] => {
        const theta = THREE.MathUtils.lerp(arc.start, arc.end, u);
        const crest = Math.abs(Math.sin(u * arc.bays * Math.PI));
        const rInner = arc.innerR + (1 - crest) * 1.4;
        const r = THREE.MathUtils.lerp(rInner, arc.outerR, v);
        const y = arc.baseY + crest * arc.waveAmp * (1 - v * 0.55) + (1 - v) * 1.1;
        return pt(theta, r, y);
      };
      for (let i = 0; i < segs; i++) {
        const u0 = i / segs;
        const u1 = (i + 1) / segs;
        for (let j = 0; j < radialSteps; j++) {
          const v0 = j / radialSteps;
          const v1 = (j + 1) / radialSteps;
          const p00 = evalSurface(u0, v0);
          const p10 = evalSurface(u1, v0);
          const p01 = evalSurface(u0, v1);
          const p11 = evalSurface(u1, v1);
          positions.push(...p00, ...p10, ...p11, ...p00, ...p11, ...p01);
          uvs.push(u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.computeVertexNormals();
      return geo;
    };

    // Prominent multi-bay curved/arched South Pavilion roof vault
    const buildArchedPavilionRoof = (width: number, depth: number, archHeight: number, bays: number) => {
      const positions: number[] = [];
      const uvs: number[] = [];
      const xSegs = bays * 4;
      const zSegs = 6;
      const evalPt = (xi: number, zi: number): [number, number, number] => {
        const u = xi / xSegs;
        const v = zi / zSegs;
        const x = (u - 0.5) * width;
        const z = (v - 0.5) * depth;
        // Broad main parabolic arch across depth + subtle scalloped bay ribs along width
        const mainArch = Math.sin(v * Math.PI) * archHeight;
        const bayWave = Math.sin(u * bays * Math.PI * 2) * 0.65 * Math.sin(v * Math.PI);
        const crownLift = Math.sin(u * Math.PI) * 2.2;
        return [x, mainArch + bayWave + crownLift, z];
      };
      for (let i = 0; i < xSegs; i++) {
        for (let j = 0; j < zSegs; j++) {
          const p00 = evalPt(i, j);
          const p10 = evalPt(i + 1, j);
          const p01 = evalPt(i, j + 1);
          const p11 = evalPt(i + 1, j + 1);
          positions.push(...p00, ...p10, ...p11, ...p00, ...p11, ...p01);
          uvs.push(i / xSegs, j / zSegs, (i + 1) / xSegs, j / zSegs, (i + 1) / xSegs, (j + 1) / zSegs);
          uvs.push(i / xSegs, j / zSegs, (i + 1) / xSegs, (j + 1) / zSegs, i / xSegs, (j + 1) / zSegs);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.computeVertexNormals();
      return geo;
    };

    // Subtle low-poly Gahunje / Sahyadri hill ridge backdrop along one exterior flank (opposite horizon stays open)
    const buildSahyadriHillRidge = () => {
      const segs = 44;
      const rows = 4;
      const positions: number[] = [];
      const colors: number[] = [];
      const indices: number[] = [];
      const cBase = new THREE.Color(isNight ? '#0E1F18' : '#2D4C38');
      const cMid = new THREE.Color(isNight ? '#1E293B' : '#4B6353');
      const cTop = new THREE.Color(isNight ? '#334155' : '#64748B');
      const tmp = new THREE.Color();

      for (let r = 0; r <= rows; r++) {
        const v = r / rows;
        const rad = 290 - v * 28;
        for (let i = 0; i <= segs; i++) {
          const u = i / segs;
          // Frame strictly behind the South-West / West Sahyadri flank (0.94π → 1.72π)
          const theta = Math.PI * 0.94 + u * Math.PI * 0.78;
          const envelope = Math.sin(u * Math.PI);
          const ridge = 0.56 + 0.28 * Math.sin(u * 13 + 0.8) + 0.16 * Math.cos(u * 27 - 0.5);
          const y = -2 + v * 68 * envelope * ridge;
          positions.push(Math.cos(theta) * rad, y, Math.sin(theta) * rad * aspectZ);
          if (v < 0.55) tmp.copy(cBase).lerp(cMid, v / 0.55);
          else tmp.copy(cMid).lerp(cTop, (v - 0.55) / 0.45);
          colors.push(tmp.r, tmp.g, tmp.b);
        }
      }

      const stride = segs + 1;
      for (let r = 0; r < rows; r++) {
        for (let i = 0; i < segs; i++) {
          const a = r * stride + i;
          const b = (r + 1) * stride + i;
          const c = (r + 1) * stride + (i + 1);
          const d = r * stride + (i + 1);
          indices.push(a, b, d, b, c, d);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      return geo;
    };

    const makeCanopyTexture = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 256;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      const grad = ctx.createLinearGradient(0, 0, 0, 256);
      grad.addColorStop(0, '#FFFFFF');
      grad.addColorStop(0.75, '#F4F3EF');
      grad.addColorStop(1, '#E5E2DB');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 512, 256);
      ctx.strokeStyle = 'rgba(51, 65, 85, 0.14)';
      ctx.lineWidth = 3;
      for (let x = 0; x < 512; x += 36) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, 256);
        ctx.stroke();
      }
      ctx.fillStyle = '#334155';
      ctx.fillRect(0, 0, 512, 7);
      ctx.fillStyle = '#D97706';
      ctx.fillRect(0, 7, 512, 4);
      const tex = new THREE.CanvasTexture(canvas);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.repeat.set(4, 1);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      tex.needsUpdate = true;
      return tex;
    };

    const makeBannerTexture = (title: string, subtitle: string, accent: string) => {
      const canvas = document.createElement('canvas');
      canvas.width = 1024;
      canvas.height = 156;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = accent;
      ctx.fillRect(0, 0, canvas.width, 12);
      ctx.fillRect(0, canvas.height - 12, canvas.width, 12);
      ctx.font = 'bold 50px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillStyle = '#FAF8F5';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(title, canvas.width / 2, 64);
      ctx.font = '600 27px "JetBrains Mono", ui-monospace, monospace';
      ctx.fillStyle = '#FCD34D';
      ctx.fillText(subtitle, canvas.width / 2, 118);
      const tex = new THREE.CanvasTexture(canvas);
      tex.anisotropy = 4;
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.needsUpdate = true;
      return tex;
    };

    const plinthLowGeo = buildEllipticalRing(89, 136, 0.55);
    const plinthHighGeo = buildEllipticalRing(91, 124, 0.85);
    const slabLowGeo = buildEllipticalRing(94.4, 99.8, 1.45);
    const slabUpGeo = buildEllipticalRing(113.4, 119.4, 1.65);
    const canopyGeos = layout.flankArcs.map(buildLowProfileCanopy);
    const pavVaultGeo = buildArchedPavilionRoof(86, 26, 7.6, 5);
    const sahyadriHillGeo = buildSahyadriHillRidge();

    // Batched radial struts beneath low-profile flanking canopies + pavilion arch ribs
    const strutPts: number[] = [];
    const p3 = (theta: number, r: number, y: number): [number, number, number] => [
      Math.cos(theta) * r,
      y,
      Math.sin(theta) * r * aspectZ,
    ];
    for (const arc of layout.flankArcs) {
      const steps = arc.bays * 2;
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const t = THREE.MathUtils.lerp(arc.start, arc.end, u);
        const crest = Math.abs(Math.sin(u * arc.bays * Math.PI));
        const rIn = arc.innerR + (1 - crest) * 1.4;
        const innerY = arc.baseY + crest * arc.waveAmp + 1.05;
        const outerY = arc.baseY + crest * arc.waveAmp * 0.45 - 0.15;
        strutPts.push(...p3(t, rIn, innerY), ...p3(t, arc.outerR, outerY));
        strutPts.push(...p3(t, 116.2, 25.4), ...p3(t, (rIn + arc.outerR) * 0.5, (innerY + outerY) * 0.5 - 0.15));
      }
    }
    const strutsGeo = new THREE.BufferGeometry();
    strutsGeo.setAttribute('position', new THREE.Float32BufferAttribute(strutPts, 3));

    const ribGeo = new THREE.BoxGeometry(1.06, 1, 2.25);
    const lowBayGeo = new THREE.BoxGeometry(1, 9.8, 1.3);
    const upBayGeo = new THREE.BoxGeometry(1, 11.0, 1.3);
    const galleryGeo = new THREE.BoxGeometry(1, 2.6, 0.72);

    const canopyTex = makeCanopyTexture();
    const pavBannerTex = makeBannerTexture('MCA STADIUM • PUNE', 'MAHARASHTRA CRICKET ASSN. • GAHUNJE', '#D97706');
    const crownBannerTex = makeBannerTexture('SAHYADRI PAVILION • PUNE', 'ESTIMATED 3D DIGITAL TWIN', '#334155');

    const plinthMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.92 });
    const apronMat = new THREE.MeshStandardMaterial({ color: '#CBD5E1', roughness: 0.86 });
    const lightStoneMat = new THREE.MeshStandardMaterial({ color: '#F1F0EC', roughness: 0.78 });
    const bayMat = new THREE.MeshStandardMaterial({ roughness: 0.84, metalness: 0.04 });
    const ribMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.52, metalness: 0.36 });
    const galleryMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.64, metalness: 0.18 });
    const canopyMat = new THREE.MeshStandardMaterial({
      map: canopyTex ?? undefined,
      color: '#FFFFFF',
      roughness: 0.34,
      metalness: 0.08,
      side: THREE.DoubleSide,
    });
    const strutMat = new THREE.LineBasicMaterial({ color: isNight ? '#94A3B8' : '#64748B' });
    const hillMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, side: THREE.DoubleSide });
    const amberAccentMat = new THREE.MeshStandardMaterial({ color: '#D97706', roughness: 0.42, metalness: 0.34 });
    const charcoalMat = new THREE.MeshStandardMaterial({ color: '#1E293B', roughness: 0.48, metalness: 0.46 });
    const portalVoidMat = new THREE.MeshStandardMaterial({ color: '#0F172A', roughness: 0.95 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: isNight ? '#FEF3C7' : '#BAE6FD',
      emissive: isNight ? '#F59E0B' : '#0284C7',
      emissiveIntensity: isNight ? 0.62 : 0.14,
      roughness: 0.14,
      metalness: 0.8,
    });
    const pavBannerMat = pavBannerTex
      ? new THREE.MeshStandardMaterial({
          map: pavBannerTex,
          roughness: 0.42,
          emissive: isNight ? '#FFFFFF' : '#000000',
          emissiveMap: isNight ? pavBannerTex : null,
          emissiveIntensity: isNight ? 0.3 : 0,
        })
      : null;
    const crownBannerMat = crownBannerTex
      ? new THREE.MeshStandardMaterial({
          map: crownBannerTex,
          roughness: 0.4,
          emissive: isNight ? '#FFFFFF' : '#000000',
          emissiveMap: isNight ? crownBannerTex : null,
          emissiveIntensity: isNight ? 0.32 : 0,
        })
      : null;

    return {
      plinthLowGeo,
      plinthHighGeo,
      slabLowGeo,
      slabUpGeo,
      canopyGeos,
      pavVaultGeo,
      sahyadriHillGeo,
      strutsGeo,
      ribGeo,
      lowBayGeo,
      upBayGeo,
      galleryGeo,
      canopyTex,
      pavBannerTex,
      crownBannerTex,
      plinthMat,
      apronMat,
      lightStoneMat,
      bayMat,
      ribMat,
      galleryMat,
      canopyMat,
      strutMat,
      hillMat,
      amberAccentMat,
      charcoalMat,
      portalVoidMat,
      glassMat,
      pavBannerMat,
      crownBannerMat,
    };
  }, [aspectZ, isNight, layout]);

  useEffect(() => {
    return () => {
      resources.plinthLowGeo.dispose();
      resources.plinthHighGeo.dispose();
      resources.slabLowGeo.dispose();
      resources.slabUpGeo.dispose();
      resources.canopyGeos.forEach((g) => g.dispose());
      resources.pavVaultGeo.dispose();
      resources.sahyadriHillGeo.dispose();
      resources.strutsGeo.dispose();
      resources.ribGeo.dispose();
      resources.lowBayGeo.dispose();
      resources.upBayGeo.dispose();
      resources.galleryGeo.dispose();
      resources.canopyTex?.dispose();
      resources.pavBannerTex?.dispose();
      resources.crownBannerTex?.dispose();
      resources.plinthMat.dispose();
      resources.apronMat.dispose();
      resources.lightStoneMat.dispose();
      resources.bayMat.dispose();
      resources.ribMat.dispose();
      resources.galleryMat.dispose();
      resources.canopyMat.dispose();
      resources.strutMat.dispose();
      resources.hillMat.dispose();
      resources.amberAccentMat.dispose();
      resources.charcoalMat.dispose();
      resources.portalVoidMat.dispose();
      resources.glassMat.dispose();
      resources.pavBannerMat?.dispose();
      resources.crownBannerMat?.dispose();
    };
  }, [resources]);

  useEffect(() => {
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    if (lowBayMeshRef.current) {
      layout.lowBays.forEach((b, i) => {
        dummy.position.set(b.x, 5.4, b.z);
        dummy.rotation.set(0, -b.theta + Math.PI / 2, 0);
        dummy.scale.set(b.w, 1, 1);
        dummy.updateMatrix();
        lowBayMeshRef.current!.setMatrixAt(i, dummy.matrix);
        lowBayMeshRef.current!.setColorAt(i, color.set(b.color));
      });
      lowBayMeshRef.current.instanceMatrix.needsUpdate = true;
      if (lowBayMeshRef.current.instanceColor) lowBayMeshRef.current.instanceColor.needsUpdate = true;
    }

    if (upBayMeshRef.current) {
      layout.upBays.forEach((b, i) => {
        dummy.position.set(b.x, 19.6, b.z);
        dummy.rotation.set(0, -b.theta + Math.PI / 2, 0);
        dummy.scale.set(b.w, 1, 1);
        dummy.updateMatrix();
        upBayMeshRef.current!.setMatrixAt(i, dummy.matrix);
        upBayMeshRef.current!.setColorAt(i, color.set(b.color));
      });
      upBayMeshRef.current.instanceMatrix.needsUpdate = true;
      if (upBayMeshRef.current.instanceColor) upBayMeshRef.current.instanceColor.needsUpdate = true;
    }

    if (ribMeshRef.current) {
      layout.ribs.forEach((r, i) => {
        dummy.position.set(r.x, r.h * 0.5 + 0.5, r.z);
        dummy.rotation.set(0, -r.theta + Math.PI / 2, 0);
        dummy.scale.set(1, r.h, 1);
        dummy.updateMatrix();
        ribMeshRef.current!.setMatrixAt(i, dummy.matrix);
      });
      ribMeshRef.current.instanceMatrix.needsUpdate = true;
    }

    if (galleryMeshRef.current) {
      layout.galleries.forEach((g, i) => {
        dummy.position.set(g.x, g.y, g.z);
        dummy.rotation.set(0, -g.theta + Math.PI / 2, 0);
        dummy.scale.set(g.w, 1, 1);
        dummy.updateMatrix();
        galleryMeshRef.current!.setMatrixAt(i, dummy.matrix);
      });
      galleryMeshRef.current.instanceMatrix.needsUpdate = true;
    }
  }, [layout]);

  const pavTheta = Math.PI * 1.5;
  const pavX = Math.cos(pavTheta) * 116.2;
  const pavZ = Math.sin(pavTheta) * 116.2 * aspectZ;
  const pavRotY = 0;

  return (
    <group name="mca-pune-exterior-shell">
      {/* Subtle Sahyadri / Gahunje hill ridge backdrop on one flank only (opposite horizon stays open) */}
      <mesh geometry={resources.sahyadriHillGeo} material={resources.hillMat} receiveShadow />

      <mesh geometry={resources.plinthLowGeo} material={resources.plinthMat} position={[0, 0.02, 0]} receiveShadow />
      <mesh geometry={resources.plinthHighGeo} material={resources.apronMat} position={[0, 0.04, 0]} receiveShadow />
      <mesh geometry={resources.slabLowGeo} material={resources.lightStoneMat} position={[0, 11.4, 0]} castShadow receiveShadow />
      <mesh geometry={resources.slabUpGeo} material={resources.lightStoneMat} position={[0, 25.6, 0]} castShadow receiveShadow />

      {/* Clean white/light-stone elliptical bowl rim */}
      <instancedMesh ref={lowBayMeshRef} geometry={resources.lowBayGeo} material={resources.bayMat} args={[undefined, undefined, layout.lowBays.length]} castShadow receiveShadow />
      <instancedMesh ref={upBayMeshRef} geometry={resources.upBayGeo} material={resources.bayMat} args={[undefined, undefined, layout.upBays.length]} castShadow receiveShadow />
      <instancedMesh ref={ribMeshRef} geometry={resources.ribGeo} material={resources.ribMat} args={[undefined, undefined, layout.ribs.length]} castShadow receiveShadow />
      <instancedMesh ref={galleryMeshRef} geometry={resources.galleryGeo} material={resources.galleryMat} args={[undefined, undefined, layout.galleries.length]} receiveShadow />

      {/* Low-profile tensioned white flanking canopy bays */}
      {resources.canopyGeos.map((geo, idx) => (
        <mesh key={`mca-pune-canopy-${idx}`} geometry={geo} material={resources.canopyMat} castShadow receiveShadow />
      ))}
      <lineSegments geometry={resources.strutsGeo} material={resources.strutMat} />

      {/* 8 Clean white/slate perimeter gate portals */}
      {layout.portalAngles.map((theta, idx) => {
        const pr = layout.lowR + 0.9;
        const px = Math.cos(theta) * pr;
        const pz = Math.sin(theta) * pr * aspectZ;
        const rotY = -theta + Math.PI / 2;
        return (
          <group key={`mca-pune-portal-${idx}`} position={[px, 0.85, pz]} rotation={[0, rotY, 0]}>
            <mesh material={resources.portalVoidMat} position={[0, 3.0, -0.35]}>
              <boxGeometry args={[10.4, 6.0, 2.2]} />
            </mesh>
            <mesh material={resources.lightStoneMat} position={[0, 6.5, 1.85]} castShadow>
              <boxGeometry args={[13.2, 0.85, 4.6]} />
            </mesh>
            <mesh material={resources.amberAccentMat} position={[0, 7.02, 4.18]}>
              <boxGeometry args={[12.2, 0.24, 0.2]} />
            </mesh>
            <mesh material={resources.lightStoneMat} position={[-5.9, 3.25, 0.6]} castShadow>
              <boxGeometry args={[1.3, 6.5, 2.4]} />
            </mesh>
            <mesh material={resources.lightStoneMat} position={[5.9, 3.25, 0.6]} castShadow>
              <boxGeometry args={[1.3, 6.5, 2.4]} />
            </mesh>
          </group>
        );
      })}

      {/* Prominent multi-bay curved/arched South Pavilion roof & hospitality block (architectural anchor!) */}
      <group position={[pavX, 0.85, pavZ]} rotation={[0, pavRotY, 0]} name="mca-pune-pavilion">
        <mesh material={resources.lightStoneMat} position={[0, 10.6, 0]} castShadow receiveShadow>
          <boxGeometry args={[84, 21.2, 16.0]} />
        </mesh>
        <mesh material={resources.apronMat} position={[0, 25.4, -1.0]} castShadow receiveShadow>
          <boxGeometry args={[72, 10.0, 13.6]} />
        </mesh>

        {/* Smoked glazed hospitality decks proud of cores (front + rear) */}
        <mesh material={resources.glassMat} position={[0, 14.2, 8.28]}>
          <boxGeometry args={[76, 8.0, 0.3]} />
        </mesh>
        <mesh material={resources.glassMat} position={[0, 14.2, -8.28]}>
          <boxGeometry args={[76, 8.0, 0.3]} />
        </mesh>
        <mesh material={resources.glassMat} position={[0, 25.4, 6.08]}>
          <boxGeometry args={[64, 6.8, 0.3]} />
        </mesh>
        <mesh material={resources.glassMat} position={[0, 25.4, -8.08]}>
          <boxGeometry args={[64, 6.8, 0.3]} />
        </mesh>

        {/* Vertical charcoal structural mullions proud of glazing */}
        {[-32, -24, -16, -8, 0, 8, 16, 24, 32].map((mx) => (
          <group key={`mca-mvl-${mx}`}>
            <mesh material={resources.charcoalMat} position={[mx, 14.2, 8.6]}>
              <boxGeometry args={[0.52, 8.2, 0.26]} />
            </mesh>
            <mesh material={resources.charcoalMat} position={[mx, 14.2, -8.6]}>
              <boxGeometry args={[0.52, 8.2, 0.26]} />
            </mesh>
          </group>
        ))}

        {/* Prominent vaulted multi-bay arched pavilion roof rising above flanking stands */}
        <group position={[0, 30.2, 1.0]}>
          <mesh geometry={resources.pavVaultGeo} material={resources.canopyMat} castShadow receiveShadow />
          {/* Steel arch ribs emphasizing multi-bay pavilion silhouette */}
          {[-34, -17, 0, 17, 34].map((rx) => (
            <mesh key={`mca-arch-${rx}`} material={resources.charcoalMat} position={[rx, 4.2, 0]}>
              <boxGeometry args={[0.75, 0.9, 26.2]} />
            </mesh>
          ))}
        </group>

        {/* Crisp slate & subtle amber horizontal spandrel beams */}
        <mesh material={resources.charcoalMat} position={[0, 20.6, 8.7]}>
          <boxGeometry args={[85.2, 1.4, 1.0]} />
        </mesh>
        <mesh material={resources.amberAccentMat} position={[0, 21.48, 8.95]}>
          <boxGeometry args={[84.6, 0.34, 0.38]} />
        </mesh>

        {/* Disposable CanvasTexture banners seated cleanly proud of fascias (zero z-fighting) */}
        {resources.pavBannerMat && (
          <mesh material={resources.pavBannerMat} position={[0, 20.9, 9.5]}>
            <planeGeometry args={[50, 3.5]} />
          </mesh>
        )}
        {resources.crownBannerMat && (
          <mesh material={resources.crownBannerMat} position={[0, 29.8, 7.6]}>
            <planeGeometry args={[34, 2.5]} />
          </mesh>
        )}
      </group>
    </group>
  );
}

/**
 * Tapered V-strut / angled-frame steel floodlight mast with crisp rectangular
 * LED luminaire banks (Philips/Barco-style silhouette) for MCA Pune.
 */
function McaPuneFloodlightMast({
  position,
  rotationY,
  height,
  isNight,
}: {
  position: readonly [number, number, number];
  rotationY: number;
  height: number;
  isNight: boolean;
}) {
  const resources = useMemo(() => {
    const legLen = Math.hypot(height, 3.2);
    const legGeo = new THREE.CylinderGeometry(0.32, 0.62, legLen, 10);
    const framePts: number[] = [];
    const levels = 7;
    for (let i = 1; i < levels; i++) {
      const f = i / levels;
      const halfX = THREE.MathUtils.lerp(3.2, 0.65, f);
      const y = f * height;
      framePts.push(-halfX, y, 0, halfX, y, 0);
      if (i < levels - 1) {
        const fn = (i + 1) / levels;
        const halfXn = THREE.MathUtils.lerp(3.2, 0.65, fn);
        const yn = fn * height;
        framePts.push(-halfX, y, 0, halfXn, yn, 0);
        framePts.push(halfX, y, 0, -halfXn, yn, 0);
      }
    }
    const braceGeo = new THREE.BufferGeometry();
    braceGeo.setAttribute('position', new THREE.Float32BufferAttribute(framePts, 3));
    const braceMat = new THREE.LineBasicMaterial({ color: '#64748B' });
    const poleMat = new THREE.MeshStandardMaterial({ color: '#94A3B8', roughness: 0.36, metalness: 0.8 });
    const steelMat = new THREE.MeshStandardMaterial({ color: '#1E293B', roughness: 0.42, metalness: 0.84 });
    const concreteMat = new THREE.MeshStandardMaterial({ color: '#D6D0C6', roughness: 0.88 });
    const ledMat = new THREE.MeshStandardMaterial({
      color: '#F8FAFC',
      emissive: '#E0F2FE',
      emissiveIntensity: isNight ? 3.3 : 0.18,
      toneMapped: false,
    });
    return { legGeo, braceGeo, braceMat, poleMat, steelMat, concreteMat, ledMat };
  }, [height, isNight]);

  useEffect(() => {
    return () => {
      resources.legGeo.dispose();
      resources.braceGeo.dispose();
      resources.braceMat.dispose();
      resources.poleMat.dispose();
      resources.steelMat.dispose();
      resources.concreteMat.dispose();
      resources.ledMat.dispose();
    };
  }, [resources]);

  const tilt = Math.atan2(2.55, height);

  return (
    <group position={[position[0], position[1], position[2]]} rotation={[0, rotationY, 0]}>
      <mesh material={resources.concreteMat} position={[-3.2, 1.0, 0]} castShadow receiveShadow>
        <boxGeometry args={[2.8, 2.0, 3.0]} />
      </mesh>
      <mesh material={resources.concreteMat} position={[3.2, 1.0, 0]} castShadow receiveShadow>
        <boxGeometry args={[2.8, 2.0, 3.0]} />
      </mesh>
      {/* Tapered V-strut / angled-frame steel legs */}
      <mesh geometry={resources.legGeo} material={resources.poleMat} position={[-1.92, height * 0.5, 0]} rotation={[0, 0, -tilt]} castShadow />
      <mesh geometry={resources.legGeo} material={resources.poleMat} position={[1.92, height * 0.5, 0]} rotation={[0, 0, tilt]} castShadow />
      <lineSegments geometry={resources.braceGeo} material={resources.braceMat} />
      <mesh material={resources.steelMat} position={[0, height + 0.2, 0]}>
        <boxGeometry args={[14.2, 0.52, 1.8]} />
      </mesh>
      {/* Crisp rectangular Philips/Barco-style LED luminaire banks */}
      <group position={[0, height + 3.0, 0.9]} rotation={[0.38, 0, 0]}>
        <mesh material={resources.steelMat} position={[0, 0, -0.38]}>
          <boxGeometry args={[14.8, 6.2, 0.46]} />
        </mesh>
        {[-1.75, 0, 1.75].map((ry, idx) => (
          <group key={idx} position={[0, ry, 0.08]}>
            <mesh material={resources.ledMat} position={[-4.4, 0, 0]}>
              <boxGeometry args={[3.9, 1.35, 0.3]} />
            </mesh>
            <mesh material={resources.ledMat} position={[0, 0, 0]}>
              <boxGeometry args={[3.9, 1.35, 0.3]} />
            </mesh>
            <mesh material={resources.ledMat} position={[4.4, 0, 0]}>
              <boxGeometry args={[3.9, 1.35, 0.3]} />
            </mesh>
          </group>
        ))}
      </group>
      {isNight && (
        <mesh position={[0, height * 0.52, -23]} rotation={[0.92, 0, 0]}>
          <coneGeometry args={[21, 64, 14, 1, true]} />
          <meshBasicMaterial color="#E0F2FE" transparent opacity={0.044} side={THREE.DoubleSide} depthWrite={false} />
        </mesh>
      )}
    </group>
  );
}

/**
 * Sawai Mansingh Stadium (Jaipur, Rajasthan) exterior shell:
 * - Low-rise Pink City sandstone/terracotta precast perimeter bays with
 *   recessed arched colonnade shadow band (`CanvasTexture`).
 * - Lightweight open-air cantilevered canopy arcs over the main stands.
 * - Stepped heritage South / RCA Pavilion block with non-overlapping glazing,
 *   vertical mullions, subtle Rajput chhatri/cornice roofline trim, and proud
 *   disposable CanvasTexture banners, plus 8 perimeter gate portals.
 */
function SmsJaipurExteriorShell({
  spec,
  isNight,
}: {
  spec: StadiumArchitecturalSpec;
  isNight: boolean;
}) {
  const aspectZ = spec.aspectZ;
  const lowBayMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const upBayMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const ribMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const colonnadeMeshRef = useRef<THREE.InstancedMesh | null>(null);

  const layout = useMemo(() => {
    const lowR = 96.8;
    const upR = 113.0;
    const segCount = 68;
    const lowBays: Array<{ x: number; z: number; theta: number; w: number; color: string }> = [];
    const upBays: Array<{ x: number; z: number; theta: number; w: number; color: string }> = [];
    const ribs: Array<{ x: number; z: number; theta: number; h: number }> = [];
    const colonnades: Array<{ x: number; y: number; z: number; theta: number; w: number }> = [];

    for (let i = 0; i < segCount; i++) {
      const theta = ((i + 0.5) / segCount) * Math.PI * 2;
      const segWLow = ((2 * Math.PI) / segCount) * lowR * 1.03;
      const segWUp = ((2 * Math.PI) / segCount) * upR * 1.03;

      lowBays.push({
        x: Math.cos(theta) * lowR,
        z: Math.sin(theta) * lowR * aspectZ,
        theta,
        w: segWLow,
        color: i % 3 === 0 ? '#E8C5B8' : i % 2 === 0 ? '#DFB3A3' : '#D8A897',
      });
      upBays.push({
        x: Math.cos(theta) * upR,
        z: Math.sin(theta) * upR * aspectZ,
        theta,
        w: segWUp,
        color: i % 2 === 0 ? '#ECD0C5' : '#DFB3A3',
      });
      ribs.push({
        x: Math.cos(theta) * (upR + 0.98),
        z: Math.sin(theta) * (upR + 0.98) * aspectZ,
        theta,
        h: 22.0,
      });
      colonnades.push({
        x: Math.cos(theta) * (lowR + 0.86),
        y: 10.6,
        z: Math.sin(theta) * (lowR + 0.86) * aspectZ,
        theta,
        w: segWLow * 0.96,
      });
    }

    const portalAngles = Array.from({ length: 8 }, (_, i) => (i / 8) * Math.PI * 2 + Math.PI / 8);

    const canopyArcs = [
      { start: Math.PI * 1.34, end: Math.PI * 1.66, innerR: 92.5, outerR: 116.5, innerY: 24.4, outerY: 22.8, segs: 14 },
      { start: Math.PI * 1.74, end: Math.PI * 2.22, innerR: 92.5, outerR: 116.8, innerY: 24.6, outerY: 23.0, segs: 18 },
      { start: Math.PI * 0.34, end: Math.PI * 0.66, innerR: 92.5, outerR: 116.5, innerY: 24.4, outerY: 22.8, segs: 14 },
      { start: Math.PI * 0.78, end: Math.PI * 1.26, innerR: 92.5, outerR: 116.8, innerY: 24.6, outerY: 23.0, segs: 18 },
    ];

    return { lowR, upR, lowBays, upBays, ribs, colonnades, portalAngles, canopyArcs };
  }, [aspectZ]);

  const resources = useMemo(() => {
    const buildEllipticalRing = (innerR: number, outerR: number, h: number, segs = 96) => {
      const shape = new THREE.Shape();
      shape.absellipse(0, 0, outerR, outerR * aspectZ, 0, Math.PI * 2, false, 0);
      const hole = new THREE.Path();
      hole.absellipse(0, 0, innerR, innerR * aspectZ, 0, Math.PI * 2, true, 0);
      shape.holes.push(hole);
      const geo = new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false, curveSegments: segs });
      geo.rotateX(-Math.PI / 2);
      return geo;
    };

    const buildCanopyArc = (arc: (typeof layout.canopyArcs)[number]) => {
      const positions: number[] = [];
      const uvs: number[] = [];
      const pt = (theta: number, r: number, y: number): [number, number, number] => [
        Math.cos(theta) * r,
        y,
        Math.sin(theta) * r * aspectZ,
      ];
      for (let i = 0; i < arc.segs; i++) {
        const u0 = i / arc.segs;
        const u1 = (i + 1) / arc.segs;
        const t0 = THREE.MathUtils.lerp(arc.start, arc.end, u0);
        const t1 = THREE.MathUtils.lerp(arc.start, arc.end, u1);
        const lift0 = Math.sin(u0 * Math.PI) * 1.1;
        const lift1 = Math.sin(u1 * Math.PI) * 1.1;
        const i0 = pt(t0, arc.innerR, arc.innerY + lift0);
        const i1 = pt(t1, arc.innerR, arc.innerY + lift1);
        const o0 = pt(t0, arc.outerR, arc.outerY + lift0 * 0.45);
        const o1 = pt(t1, arc.outerR, arc.outerY + lift1 * 0.45);
        positions.push(...i0, ...i1, ...o1, ...i0, ...o1, ...o0);
        uvs.push(u0, 0, u1, 0, u1, 1, u0, 0, u1, 1, u0, 1);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.computeVertexNormals();
      return geo;
    };

    // Disposable Pink City arched colonnade shadow band texture (crisp Rajput pointed arches + cream outlines)
    const makeColonnadeTexture = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 128;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.fillStyle = '#DDA996';
      ctx.fillRect(0, 0, 512, 128);
      for (let x = 14; x < 512; x += 64) {
        // Recessed deep shadow arch void
        ctx.fillStyle = isNight ? '#1E1B4B' : '#2E1A1A';
        ctx.beginPath();
        ctx.moveTo(x, 120);
        ctx.lineTo(x, 48);
        ctx.quadraticCurveTo(x + 18, 8, x + 36, 48);
        ctx.lineTo(x + 36, 120);
        ctx.closePath();
        ctx.fill();
        // Crisp cream Rajput arch trim outline
        ctx.strokeStyle = '#FDF8F3';
        ctx.lineWidth = 4;
        ctx.stroke();
      }
      ctx.fillStyle = '#FDF8F3';
      ctx.fillRect(0, 0, 512, 9);
      ctx.fillRect(0, 119, 512, 9);
      const tex = new THREE.CanvasTexture(canvas);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.repeat.set(1, 1);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      tex.needsUpdate = true;
      return tex;
    };

    const makeCanopyTexture = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 256;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      const grad = ctx.createLinearGradient(0, 0, 0, 256);
      grad.addColorStop(0, '#FFFFFF');
      grad.addColorStop(0.75, '#FAF3EF');
      grad.addColorStop(1, '#E8D8D1');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 512, 256);
      ctx.strokeStyle = 'rgba(131, 24, 67, 0.14)';
      ctx.lineWidth = 3;
      for (let x = 0; x < 512; x += 36) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, 256);
        ctx.stroke();
      }
      ctx.fillStyle = '#EC4899';
      ctx.fillRect(0, 0, 512, 8);
      ctx.fillStyle = '#1E3A8A';
      ctx.fillRect(0, 8, 512, 5);
      const tex = new THREE.CanvasTexture(canvas);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.repeat.set(4, 1);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      tex.needsUpdate = true;
      return tex;
    };

    const makeBannerTexture = (title: string, subtitle: string, accent: string) => {
      const canvas = document.createElement('canvas');
      canvas.width = 1024;
      canvas.height = 156;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.fillStyle = '#1E1B4B';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = accent;
      ctx.fillRect(0, 0, canvas.width, 12);
      ctx.fillRect(0, canvas.height - 12, canvas.width, 12);
      ctx.font = 'bold 50px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillStyle = '#FAF8F5';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(title, canvas.width / 2, 64);
      ctx.font = '600 27px "JetBrains Mono", ui-monospace, monospace';
      ctx.fillStyle = '#FDE68A';
      ctx.fillText(subtitle, canvas.width / 2, 118);
      const tex = new THREE.CanvasTexture(canvas);
      tex.anisotropy = 4;
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.needsUpdate = true;
      return tex;
    };

    const plinthLowGeo = buildEllipticalRing(90, 136, 0.55);
    const plinthHighGeo = buildEllipticalRing(92, 124, 0.85);
    const slabLowGeo = buildEllipticalRing(95.4, 100.8, 1.35);
    const slabUpGeo = buildEllipticalRing(111.4, 117.2, 1.5);
    const canopyGeos = layout.canopyArcs.map(buildCanopyArc);
    const chhatriDomeGeo = new THREE.SphereGeometry(2.1, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55);

    // Lightweight radial steel struts beneath canopy arcs
    const strutPts: number[] = [];
    const p3 = (theta: number, r: number, y: number): [number, number, number] => [
      Math.cos(theta) * r,
      y,
      Math.sin(theta) * r * aspectZ,
    ];
    for (const arc of layout.canopyArcs) {
      for (let i = 0; i <= arc.segs; i += 2) {
        const u = i / arc.segs;
        const t = THREE.MathUtils.lerp(arc.start, arc.end, u);
        const lift = Math.sin(u * Math.PI) * 1.1;
        strutPts.push(...p3(t, arc.innerR, arc.innerY + lift - 0.15), ...p3(t, arc.outerR, arc.outerY + lift * 0.45 - 0.15));
        strutPts.push(...p3(t, 114.2, 21.8), ...p3(t, (arc.innerR + arc.outerR) * 0.5, (arc.innerY + arc.outerY) * 0.5 + lift * 0.7 - 0.15));
      }
    }
    const strutsGeo = new THREE.BufferGeometry();
    strutsGeo.setAttribute('position', new THREE.Float32BufferAttribute(strutPts, 3));

    const ribGeo = new THREE.BoxGeometry(1.06, 1, 2.2);
    const lowBayGeo = new THREE.BoxGeometry(1, 8.6, 1.3);
    const upBayGeo = new THREE.BoxGeometry(1, 9.6, 1.3);
    const colonnadeGeo = new THREE.BoxGeometry(1, 2.9, 0.42);

    const colonnadeTex = makeColonnadeTexture();
    const canopyTex = makeCanopyTexture();
    const pavBannerTex = makeBannerTexture('RCA PAVILION • JAIPUR', 'SAWAI MANSINGH STADIUM • PINK CITY', '#EC4899');
    const crownBannerTex = makeBannerTexture('SMS STADIUM • JAIPUR', 'ESTIMATED 3D DIGITAL TWIN', '#FDE68A');

    const plinthMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.92 });
    const apronMat = new THREE.MeshStandardMaterial({ color: '#CBD5E1', roughness: 0.85 });
    const sandstoneMat = new THREE.MeshStandardMaterial({ color: '#E8C5B8', roughness: 0.82 });
    const creamTrimMat = new THREE.MeshStandardMaterial({ color: '#FDF8F3', roughness: 0.65 });
    const bayMat = new THREE.MeshStandardMaterial({ roughness: 0.84, metalness: 0.04 });
    const ribMat = new THREE.MeshStandardMaterial({ color: '#A36B5E', roughness: 0.62, metalness: 0.14 });
    const colonnadeMat = new THREE.MeshStandardMaterial({
      map: colonnadeTex ?? undefined,
      color: '#FFFFFF',
      roughness: 0.72,
      emissive: isNight ? '#FDE68A' : '#000000',
      emissiveIntensity: isNight ? 0.08 : 0,
    });
    const canopyMat = new THREE.MeshStandardMaterial({
      map: canopyTex ?? undefined,
      color: '#FFFFFF',
      roughness: 0.36,
      metalness: 0.08,
      side: THREE.DoubleSide,
    });
    const strutMat = new THREE.LineBasicMaterial({ color: isNight ? '#94A3B8' : '#64748B' });
    const royalPinkMat = new THREE.MeshStandardMaterial({
      color: '#DB2777',
      roughness: 0.44,
      metalness: 0.2,
      emissive: isNight ? '#EC4899' : '#000000',
      emissiveIntensity: isNight ? 0.22 : 0,
    });
    const indigoMat = new THREE.MeshStandardMaterial({ color: '#1E3A8A', roughness: 0.48, metalness: 0.38 });
    const portalVoidMat = new THREE.MeshStandardMaterial({ color: '#1E1B2E', roughness: 0.95 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: isNight ? '#FEF3C7' : '#BAE6FD',
      emissive: isNight ? '#F59E0B' : '#0284C7',
      emissiveIntensity: isNight ? 0.68 : 0.14,
      roughness: 0.14,
      metalness: 0.78,
    });
    const pavBannerMat = pavBannerTex
      ? new THREE.MeshStandardMaterial({
          map: pavBannerTex,
          roughness: 0.42,
          emissive: isNight ? '#FFFFFF' : '#000000',
          emissiveMap: isNight ? pavBannerTex : null,
          emissiveIntensity: isNight ? 0.3 : 0,
        })
      : null;
    const crownBannerMat = crownBannerTex
      ? new THREE.MeshStandardMaterial({
          map: crownBannerTex,
          roughness: 0.4,
          emissive: isNight ? '#FFFFFF' : '#000000',
          emissiveMap: isNight ? crownBannerTex : null,
          emissiveIntensity: isNight ? 0.32 : 0,
        })
      : null;

    return {
      plinthLowGeo,
      plinthHighGeo,
      slabLowGeo,
      slabUpGeo,
      canopyGeos,
      chhatriDomeGeo,
      strutsGeo,
      ribGeo,
      lowBayGeo,
      upBayGeo,
      colonnadeGeo,
      colonnadeTex,
      canopyTex,
      pavBannerTex,
      crownBannerTex,
      plinthMat,
      apronMat,
      sandstoneMat,
      creamTrimMat,
      bayMat,
      ribMat,
      colonnadeMat,
      canopyMat,
      strutMat,
      royalPinkMat,
      indigoMat,
      portalVoidMat,
      glassMat,
      pavBannerMat,
      crownBannerMat,
    };
  }, [aspectZ, isNight, layout]);

  useEffect(() => {
    return () => {
      resources.plinthLowGeo.dispose();
      resources.plinthHighGeo.dispose();
      resources.slabLowGeo.dispose();
      resources.slabUpGeo.dispose();
      resources.canopyGeos.forEach((g) => g.dispose());
      resources.chhatriDomeGeo.dispose();
      resources.strutsGeo.dispose();
      resources.ribGeo.dispose();
      resources.lowBayGeo.dispose();
      resources.upBayGeo.dispose();
      resources.colonnadeGeo.dispose();
      resources.colonnadeTex?.dispose();
      resources.canopyTex?.dispose();
      resources.pavBannerTex?.dispose();
      resources.crownBannerTex?.dispose();
      resources.plinthMat.dispose();
      resources.apronMat.dispose();
      resources.sandstoneMat.dispose();
      resources.creamTrimMat.dispose();
      resources.bayMat.dispose();
      resources.ribMat.dispose();
      resources.colonnadeMat.dispose();
      resources.canopyMat.dispose();
      resources.strutMat.dispose();
      resources.royalPinkMat.dispose();
      resources.indigoMat.dispose();
      resources.portalVoidMat.dispose();
      resources.glassMat.dispose();
      resources.pavBannerMat?.dispose();
      resources.crownBannerMat?.dispose();
    };
  }, [resources]);

  useEffect(() => {
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    if (lowBayMeshRef.current) {
      layout.lowBays.forEach((b, i) => {
        dummy.position.set(b.x, 4.8, b.z);
        dummy.rotation.set(0, -b.theta + Math.PI / 2, 0);
        dummy.scale.set(b.w, 1, 1);
        dummy.updateMatrix();
        lowBayMeshRef.current!.setMatrixAt(i, dummy.matrix);
        lowBayMeshRef.current!.setColorAt(i, color.set(b.color));
      });
      lowBayMeshRef.current.instanceMatrix.needsUpdate = true;
      if (lowBayMeshRef.current.instanceColor) lowBayMeshRef.current.instanceColor.needsUpdate = true;
    }

    if (upBayMeshRef.current) {
      layout.upBays.forEach((b, i) => {
        dummy.position.set(b.x, 16.4, b.z);
        dummy.rotation.set(0, -b.theta + Math.PI / 2, 0);
        dummy.scale.set(b.w, 1, 1);
        dummy.updateMatrix();
        upBayMeshRef.current!.setMatrixAt(i, dummy.matrix);
        upBayMeshRef.current!.setColorAt(i, color.set(b.color));
      });
      upBayMeshRef.current.instanceMatrix.needsUpdate = true;
      if (upBayMeshRef.current.instanceColor) upBayMeshRef.current.instanceColor.needsUpdate = true;
    }

    if (ribMeshRef.current) {
      layout.ribs.forEach((r, i) => {
        dummy.position.set(r.x, r.h * 0.5 + 0.5, r.z);
        dummy.rotation.set(0, -r.theta + Math.PI / 2, 0);
        dummy.scale.set(1, r.h, 1);
        dummy.updateMatrix();
        ribMeshRef.current!.setMatrixAt(i, dummy.matrix);
      });
      ribMeshRef.current.instanceMatrix.needsUpdate = true;
    }

    if (colonnadeMeshRef.current) {
      layout.colonnades.forEach((g, i) => {
        dummy.position.set(g.x, g.y, g.z);
        dummy.rotation.set(0, -g.theta + Math.PI / 2, 0);
        dummy.scale.set(g.w, 1, 1);
        dummy.updateMatrix();
        colonnadeMeshRef.current!.setMatrixAt(i, dummy.matrix);
      });
      colonnadeMeshRef.current.instanceMatrix.needsUpdate = true;
    }
  }, [layout]);

  const pavTheta = Math.PI * 1.5;
  const pavX = Math.cos(pavTheta) * 114.2;
  const pavZ = Math.sin(pavTheta) * 114.2 * aspectZ;
  const pavRotY = 0;

  return (
    <group name="sms-jaipur-exterior-shell">
      <mesh geometry={resources.plinthLowGeo} material={resources.plinthMat} position={[0, 0.02, 0]} receiveShadow />
      <mesh geometry={resources.plinthHighGeo} material={resources.apronMat} position={[0, 0.04, 0]} receiveShadow />
      <mesh geometry={resources.slabLowGeo} material={resources.sandstoneMat} position={[0, 9.8, 0]} castShadow receiveShadow />
      <mesh geometry={resources.slabUpGeo} material={resources.sandstoneMat} position={[0, 21.4, 0]} castShadow receiveShadow />

      {/* Low-rise Pink City sandstone perimeter bays & arched colonnade shadow band */}
      <instancedMesh ref={lowBayMeshRef} geometry={resources.lowBayGeo} material={resources.bayMat} args={[undefined, undefined, layout.lowBays.length]} castShadow receiveShadow />
      <instancedMesh ref={upBayMeshRef} geometry={resources.upBayGeo} material={resources.bayMat} args={[undefined, undefined, layout.upBays.length]} castShadow receiveShadow />
      <instancedMesh ref={ribMeshRef} geometry={resources.ribGeo} material={resources.ribMat} args={[undefined, undefined, layout.ribs.length]} castShadow receiveShadow />
      <instancedMesh ref={colonnadeMeshRef} geometry={resources.colonnadeGeo} material={resources.colonnadeMat} args={[undefined, undefined, layout.colonnades.length]} receiveShadow />

      {/* Lightweight open-air cantilevered canopy arcs */}
      {resources.canopyGeos.map((geo, idx) => (
        <mesh key={`jaipur-canopy-${idx}`} geometry={geo} material={resources.canopyMat} castShadow receiveShadow />
      ))}
      <lineSegments geometry={resources.strutsGeo} material={resources.strutMat} />

      {/* 8 Non-overlapping Heritage Pink City perimeter gate portals */}
      {layout.portalAngles.map((theta, idx) => {
        // Seat portals cleanly proud of colonnade piers & ribs (zero z-fighting/overlap)
        const pr = layout.lowR + 2.35;
        const px = Math.cos(theta) * pr;
        const pz = Math.sin(theta) * pr * aspectZ;
        const rotY = -theta + Math.PI / 2;
        return (
          <group key={`jaipur-portal-${idx}`} position={[px, 0.85, pz]} rotation={[0, rotY, 0]}>
            <mesh material={resources.portalVoidMat} position={[0, 2.6, -0.55]}>
              <boxGeometry args={[9.4, 5.2, 1.8]} />
            </mesh>
            <mesh material={idx % 2 === 0 ? resources.royalPinkMat : resources.sandstoneMat} position={[0, 5.65, 1.35]} castShadow>
              <boxGeometry args={[12.2, 0.78, 3.6]} />
            </mesh>
            <mesh material={resources.creamTrimMat} position={[0, 6.14, 3.16]}>
              <boxGeometry args={[11.6, 0.24, 0.18]} />
            </mesh>
            <mesh material={resources.sandstoneMat} position={[-5.3, 2.8, 0.35]} castShadow>
              <boxGeometry args={[1.25, 5.6, 2.1]} />
            </mesh>
            <mesh material={resources.sandstoneMat} position={[5.3, 2.8, 0.35]} castShadow>
              <boxGeometry args={[1.25, 5.6, 2.1]} />
            </mesh>
          </group>
        );
      })}

      {/* Stepped heritage South / RCA Pavilion with distinct glass/fascia balcony band & chhatri trim */}
      <group position={[pavX, 0.85, pavZ]} rotation={[0, pavRotY, 0]} name="sms-jaipur-pavilion">
        <mesh material={resources.sandstoneMat} position={[0, 9.0, 0]} castShadow receiveShadow>
          <boxGeometry args={[72, 18.0, 13.8]} />
        </mesh>
        <mesh material={resources.creamTrimMat} position={[0, 21.6, -1.0]} castShadow receiveShadow>
          <boxGeometry args={[60, 8.8, 11.4]} />
        </mesh>

        {/* Distinct RCA Pavilion balcony parapet deck & overhanging royal-pink fascia band */}
        <mesh material={resources.creamTrimMat} position={[0, 9.2, 7.65]} castShadow>
          <boxGeometry args={[71.4, 1.05, 1.65]} />
        </mesh>
        <mesh material={resources.indigoMat} position={[0, 9.9, 8.28]}>
          <boxGeometry args={[71.6, 0.34, 0.38]} />
        </mesh>

        {/* Smoked glazed hospitality decks proud of cores (front + rear) */}
        <mesh material={resources.glassMat} position={[0, 13.0, 7.18]}>
          <boxGeometry args={[64, 6.4, 0.3]} />
        </mesh>
        <mesh material={resources.glassMat} position={[0, 13.0, -7.18]}>
          <boxGeometry args={[64, 6.4, 0.3]} />
        </mesh>
        <mesh material={resources.glassMat} position={[0, 21.6, 4.98]}>
          <boxGeometry args={[52, 5.4, 0.3]} />
        </mesh>
        <mesh material={resources.glassMat} position={[0, 21.6, -6.98]}>
          <boxGeometry args={[52, 5.4, 0.3]} />
        </mesh>

        {/* Vertical indigo mullions proud of glazing */}
        {[-26, -19.5, -13, -6.5, 0, 6.5, 13, 19.5, 26].map((mx) => (
          <group key={`jaipur-mvl-${mx}`}>
            <mesh material={resources.indigoMat} position={[mx, 13.0, 7.52]}>
              <boxGeometry args={[0.48, 6.8, 0.24]} />
            </mesh>
            <mesh material={resources.indigoMat} position={[mx, 13.0, -7.52]}>
              <boxGeometry args={[0.48, 6.8, 0.24]} />
            </mesh>
          </group>
        ))}

        {/* Royal pink & cream cornice trim bands */}
        <mesh material={resources.royalPinkMat} position={[0, 17.6, 7.75]}>
          <boxGeometry args={[73.6, 1.3, 1.1]} />
        </mesh>
        <mesh material={resources.creamTrimMat} position={[0, 26.2, -1.0]}>
          <boxGeometry args={[62.0, 0.9, 12.6]} />
        </mesh>

        {/* 3 Subtle Rajput heritage chhatri cupolas along roofline (clear of South scoreboard struts) */}
        {[-22, 0, 22].map((cx) => (
          <group key={`jaipur-chhatri-${cx}`} position={[cx, 26.6, -1.0]}>
            <mesh material={resources.creamTrimMat} position={[0, 1.1, 0]}>
              <cylinderGeometry args={[1.9, 2.1, 2.2, 8]} />
            </mesh>
            <mesh geometry={resources.chhatriDomeGeo} material={resources.sandstoneMat} position={[0, 2.2, 0]} castShadow />
          </group>
        ))}

        {/* Disposable CanvasTexture banners seated cleanly proud of fascias (zero z-fighting) */}
        {resources.pavBannerMat && (
          <mesh material={resources.pavBannerMat} position={[0, 17.9, 8.65]}>
            <planeGeometry args={[48, 3.3]} />
          </mesh>
        )}
        {resources.crownBannerMat && (
          <mesh material={resources.crownBannerMat} position={[0, 25.4, 6.0]}>
            <planeGeometry args={[32, 2.4]} />
          </mesh>
        )}
      </group>
    </group>
  );
}

/**
 * Slender tapered 4-chord steel-lattice floodlight tower with angled LED
 * luminaire grids for Sawai Mansingh Stadium (Jaipur).
 */
function SmsJaipurFloodlightMast({
  position,
  rotationY,
  height,
  isNight,
}: {
  position: readonly [number, number, number];
  rotationY: number;
  height: number;
  isNight: boolean;
}) {
  const resources = useMemo(() => {
    const pts: number[] = [];
    const baseHalf = 2.45;
    const topHalf = 0.85;
    const levels = 12;

    const corner = (level: number, sx: number, sz: number): [number, number, number] => {
      const f = level / levels;
      const half = THREE.MathUtils.lerp(baseHalf, topHalf, f);
      return [sx * half, f * height, sz * half];
    };

    const signs: Array<[number, number]> = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ];

    for (const [sx, sz] of signs) {
      pts.push(...corner(0, sx, sz), ...corner(levels, sx, sz));
    }
    for (let i = 0; i < levels; i++) {
      for (let f = 0; f < 4; f++) {
        const [ax, az] = signs[f];
        const [bx, bz] = signs[(f + 1) % 4];
        pts.push(...corner(i + 1, ax, az), ...corner(i + 1, bx, bz));
        pts.push(...corner(i, ax, az), ...corner(i + 1, bx, bz));
        pts.push(...corner(i, bx, bz), ...corner(i + 1, ax, az));
      }
    }

    const latticeGeo = new THREE.BufferGeometry();
    latticeGeo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    const latticeMat = new THREE.LineBasicMaterial({ color: '#94A3B8' });
    const steelMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.42, metalness: 0.8 });
    const concreteMat = new THREE.MeshStandardMaterial({ color: '#DFB3A3', roughness: 0.88 });
    const ledMat = new THREE.MeshStandardMaterial({
      color: '#FFFBEB',
      emissive: '#FEF3C7',
      emissiveIntensity: isNight ? 3.2 : 0.18,
      toneMapped: false,
    });
    return { latticeGeo, latticeMat, steelMat, concreteMat, ledMat };
  }, [height, isNight]);

  useEffect(() => {
    return () => {
      resources.latticeGeo.dispose();
      resources.latticeMat.dispose();
      resources.steelMat.dispose();
      resources.concreteMat.dispose();
      resources.ledMat.dispose();
    };
  }, [resources]);

  return (
    <group position={[position[0], position[1], position[2]]} rotation={[0, rotationY, 0]}>
      <mesh material={resources.concreteMat} position={[0, 1.2, 0]} castShadow receiveShadow>
        <boxGeometry args={[5.8, 2.4, 5.8]} />
      </mesh>
      <lineSegments geometry={resources.latticeGeo} material={resources.latticeMat} />
      <mesh material={resources.steelMat} position={[0, height * 0.58, 0]}>
        <boxGeometry args={[3.3, 0.42, 3.3]} />
      </mesh>
      <mesh material={resources.steelMat} position={[0, height + 0.35, 0]}>
        <boxGeometry args={[6.0, 0.52, 3.2]} />
      </mesh>
      <group position={[0, height + 3.0, 1.0]} rotation={[0.38, 0, 0]}>
        <mesh material={resources.steelMat} position={[0, 0, -0.45]}>
          <boxGeometry args={[13.0, 6.4, 0.6]} />
        </mesh>
        {[-1.9, 0, 1.9].map((ry, idx) => (
          <group key={idx} position={[0, ry, 0]}>
            <mesh material={resources.ledMat} position={[-2.95, 0, 0.1]} rotation={[0, 0.08, 0]}>
              <boxGeometry args={[5.3, 1.44, 0.5]} />
            </mesh>
            <mesh material={resources.ledMat} position={[2.95, 0, 0.1]} rotation={[0, -0.08, 0]}>
              <boxGeometry args={[5.3, 1.44, 0.5]} />
            </mesh>
          </group>
        ))}
      </group>
      {isNight && (
        <mesh position={[0, height * 0.52, -23]} rotation={[0.92, 0, 0]}>
          <coneGeometry args={[20, 64, 14, 1, true]} />
          <meshBasicMaterial color="#FEF3C7" transparent opacity={0.044} side={THREE.DoubleSide} depthWrite={false} />
        </mesh>
      )}
    </group>
  );
}

/**
 * Holkar Cricket Stadium (Indore, Madhya Pradesh) Exterior Shell
 * - Compact white/light-stone stepped perimeter bays with recessed dark-slate concourse bands
 * - Cantilevered modern wing canopy arcs over the 4 upper stands with diagonal steel struts
 * - Glazed South Pavilion / MPCA Club House block with non-overlapping mullions & proud CanvasTexture banners
 * - 8 perimeter gate portals with alternating royal-blue and crimson accent hoods
 * - Full GPU disposal of every allocated geometry, material, and CanvasTexture on unmount
 */
function HolkarIndoreExteriorShell({
  spec,
  isNight,
}: {
  spec: StadiumArchitecturalSpec;
  isNight: boolean;
}) {
  const aspectZ = spec.aspectZ;

  const layout = useMemo(() => {
    const lowR = 92.2;
    const upR = 107.6;
    const portalAngles = Array.from({ length: 8 }, (_, i) => (i / 8) * Math.PI * 2 + Math.PI / 8);

    const lowBays: Array<{ x: number; z: number; rotY: number; w: number; color: string }> = [];
    const upBays: Array<{ x: number; z: number; rotY: number; w: number; color: string }> = [];
    const concourses: Array<{ x: number; z: number; rotY: number; w: number }> = [];
    const ribs: Array<{ x: number; z: number; rotY: number; h: number }> = [];

    const totalLow = 56;
    for (let i = 0; i < totalLow; i++) {
      const t = (i / totalLow) * Math.PI * 2;
      const inPortal = portalAngles.some((pa) => {
        const d = Math.abs(Math.atan2(Math.sin(t - pa), Math.cos(t - pa)));
        return d < 0.085;
      });
      if (inPortal) continue;
      const w = ((2 * Math.PI * lowR) / totalLow) * 0.94;
      lowBays.push({
        x: Math.cos(t) * lowR,
        z: Math.sin(t) * lowR * aspectZ,
        rotY: -t + Math.PI / 2,
        w,
        color: i % 2 === 0 ? '#ECEAE4' : '#E2DFD7',
      });
      concourses.push({
        x: Math.cos(t) * (lowR + 0.55),
        z: Math.sin(t) * (lowR + 0.55) * aspectZ,
        rotY: -t + Math.PI / 2,
        w: w * 0.98,
      });
      if (i % 2 === 0) {
        ribs.push({
          x: Math.cos(t) * (lowR + 1.05),
          z: Math.sin(t) * (lowR + 1.05) * aspectZ,
          rotY: -t + Math.PI / 2,
          h: 9.8,
        });
      }
    }

    const totalUp = 56;
    for (let i = 0; i < totalUp; i++) {
      const t = (i / totalUp) * Math.PI * 2;
      const inSouthPavilion = t > Math.PI * 1.34 && t < Math.PI * 1.66;
      const inNorthPavilion = t > Math.PI * 0.34 && t < Math.PI * 0.66;
      if (inSouthPavilion || inNorthPavilion) continue;
      const w = ((2 * Math.PI * upR) / totalUp) * 0.94;
      upBays.push({
        x: Math.cos(t) * upR,
        z: Math.sin(t) * upR * aspectZ,
        rotY: -t + Math.PI / 2,
        w,
        color: i % 2 === 0 ? '#E8E5DE' : '#DDD9D0',
      });
      if (i % 2 === 0) {
        ribs.push({
          x: Math.cos(t) * (upR + 1.0),
          z: Math.sin(t) * (upR + 1.0) * aspectZ,
          rotY: -t + Math.PI / 2,
          h: 9.0,
        });
      }
    }

    const fasciaSegments: Array<{ x: number; z: number; rotY: number; w: number; isGold: boolean }> = [];
    for (let i = 0; i < totalUp; i++) {
      const t = (i / totalUp) * Math.PI * 2;
      const inSouthPavilion = t > Math.PI * 1.34 && t < Math.PI * 1.66;
      const inNorthPavilion = t > Math.PI * 0.34 && t < Math.PI * 0.66;
      if (inSouthPavilion || inNorthPavilion) continue;
      fasciaSegments.push({
        x: Math.cos(t) * (upR + 0.85),
        z: Math.sin(t) * (upR + 0.85) * aspectZ,
        rotY: -t + Math.PI / 2,
        w: ((2 * Math.PI * (upR + 0.85)) / totalUp) * 0.99,
        isGold: i % 2 === 0,
      });
    }

    // Compact G+2 East & West standing-seam canopies leaving blue/yellow seating clearly visible from orbit & aerial views
    const ribbedCanopyArcs = [
      { start: Math.PI * 1.80, end: Math.PI * 2.18, innerR: 94.5, outerR: 109.2, innerY: 21.8, outerY: 23.6, segs: 24 },
      { start: Math.PI * 0.82, end: Math.PI * 1.20, innerR: 94.5, outerR: 109.2, innerY: 21.8, outerY: 23.6, segs: 24 },
    ];

    return { lowR, upR, portalAngles, lowBays, upBays, concourses, ribs, fasciaSegments, canopyArcs: ribbedCanopyArcs };
  }, [aspectZ]);

  const resources = useMemo(() => {
    const buildEllipticalRing = (inR: number, outR: number, segs: number, height: number) => {
      const shape = new THREE.Shape();
      for (let i = 0; i <= segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        const px = Math.cos(a) * outR;
        const py = Math.sin(a) * outR * aspectZ;
        if (i === 0) shape.moveTo(px, py);
        else shape.lineTo(px, py);
      }
      const hole = new THREE.Path();
      for (let i = 0; i <= segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        const px = Math.cos(a) * inR;
        const py = Math.sin(a) * inR * aspectZ;
        if (i === 0) hole.moveTo(px, py);
        else hole.lineTo(px, py);
      }
      shape.holes.push(hole);
      const geo = new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false, curveSegments: 2 });
      geo.rotateX(Math.PI / 2);
      geo.translate(0, height, 0);
      geo.computeVertexNormals();
      return geo;
    };

    const buildWingCanopyGeo = (
      start: number,
      end: number,
      innerR: number,
      outerR: number,
      innerY: number,
      outerY: number,
      segs: number,
    ) => {
      const pos: number[] = [];
      const uvs: number[] = [];
      const idx: number[] = [];
      for (let i = 0; i <= segs; i++) {
        const f = i / segs;
        const theta = start + (end - start) * f;
        // Subtle aerodynamic wing camber peaking at arc midpoint (matches edge tubes & struts)
        const wingArch = Math.sin(f * Math.PI) * 0.75;
        const c = Math.cos(theta);
        const s = Math.sin(theta);
        pos.push(
          c * innerR, innerY + wingArch, s * innerR * aspectZ,
          c * outerR, outerY + wingArch * 0.65, s * outerR * aspectZ,
        );
        uvs.push(f * 3, 0, f * 3, 1);
      }
      for (let i = 0; i < segs; i++) {
        const a = i * 2;
        idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      return geo;
    };

    const buildEdgeTrimGeo = (
      start: number,
      end: number,
      radius: number,
      baseY: number,
      archScale: number,
      segs: number,
    ) => {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= segs; i++) {
        const f = i / segs;
        const theta = start + (end - start) * f;
        const wingArch = Math.sin(f * Math.PI) * archScale;
        pts.push(new THREE.Vector3(Math.cos(theta) * radius, baseY + wingArch, Math.sin(theta) * radius * aspectZ));
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      return new THREE.TubeGeometry(curve, segs, 0.36, 8, false);
    };

    const buildTensilePavilionRoof = (width: number, depth: number, bays: number, peakH: number) => {
      const segsX = bays * 8;
      const segsZ = 8;
      const pos: number[] = [];
      const uvs: number[] = [];
      const idx: number[] = [];
      const cablePts: number[] = [];
      const mastXs: number[] = [];

      for (let b = 0; b <= bays; b++) {
        mastXs.push(-width / 2 + (b / bays) * width);
      }

      for (let ix = 0; ix <= segsX; ix++) {
        const fx = ix / segsX;
        const x = THREE.MathUtils.lerp(-width / 2, width / 2, fx);
        // Hyperbolic scalloped peak above each mast line, dipping tautly between bays
        const localPhase = ((fx * bays) % 1 + 1) % 1;
        const edgePeak = Math.abs(localPhase - 0.5) * 2; // 1 at masts, 0 mid-bay
        for (let iz = 0; iz <= segsZ; iz++) {
          const fz = iz / segsZ;
          const z = THREE.MathUtils.lerp(-depth / 2, depth / 2, fz);
          const slope = 0.3 + 0.7 * fz; // tilts up toward pitch front (+Z)
          const saddle = edgePeak * peakH * (0.45 + 0.55 * fz) + Math.sin(fz * Math.PI) * 0.35 * (1 - edgePeak);
          const y = slope * 1.15 + saddle;
          pos.push(x, y, z);
          uvs.push(fx * bays, fz);
        }
      }

      const stride = segsZ + 1;
      for (let ix = 0; ix < segsX; ix++) {
        for (let iz = 0; iz < segsZ; iz++) {
          const a = ix * stride + iz;
          idx.push(a, a + stride, a + 1, a + 1, a + stride, a + stride + 1);
        }
      }

      for (const mx of mastXs) {
        const mastTipY = peakH + 3.4;
        cablePts.push(
          mx, mastTipY, -depth * 0.16, mx, 1.15 + peakH, depth * 0.5,
          mx, mastTipY, -depth * 0.16, mx, 0.35 + peakH * 0.45, -depth * 0.5,
          mx, mastTipY, -depth * 0.16, mx, -0.4, -depth * 0.56,
        );
      }

      const roofGeo = new THREE.BufferGeometry();
      roofGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      roofGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      roofGeo.setIndex(idx);
      roofGeo.computeVertexNormals();

      const cablesGeo = new THREE.BufferGeometry();
      cablesGeo.setAttribute('position', new THREE.Float32BufferAttribute(cablePts, 3));
      return { roofGeo, cablesGeo, mastXs };
    };

    const makeRibbedMetalRoofTexture = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 256;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      const grad = ctx.createLinearGradient(0, 0, 0, 256);
      grad.addColorStop(0, '#E2E8F0');
      grad.addColorStop(0.65, '#CBD5E1');
      grad.addColorStop(1, '#94A3B8');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 512, 256);
      // Standing-seam metal ribs running radially
      for (let x = 0; x < 512; x += 16) {
        ctx.fillStyle = 'rgba(51, 65, 85, 0.28)';
        ctx.fillRect(x, 0, 3, 256);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.36)';
        ctx.fillRect(x + 3, 0, 2, 256);
      }
      // Transverse sheet lap seams
      ctx.fillStyle = 'rgba(30, 41, 59, 0.22)';
      ctx.fillRect(0, 84, 512, 3);
      ctx.fillRect(0, 170, 512, 3);
      const tex = new THREE.CanvasTexture(canvas);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      tex.needsUpdate = true;
      return tex;
    };

    const makeFasciaRhythmTexture = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 64;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.fillStyle = '#F8FAFC';
      ctx.fillRect(0, 0, 512, 64);
      const stripeW = 64;
      for (let x = 0; x < 512; x += stripeW) {
        ctx.fillStyle = (x / stripeW) % 2 === 0 ? '#EAB308' : '#FDFBF7';
        ctx.fillRect(x, 8, stripeW - 4, 48);
        ctx.fillStyle = '#1E3A8A';
        ctx.fillRect(x + stripeW - 4, 8, 4, 48);
      }
      ctx.fillStyle = '#1D4ED8';
      ctx.fillRect(0, 0, 512, 8);
      ctx.fillStyle = '#1E3A8A';
      ctx.fillRect(0, 56, 512, 8);
      const tex = new THREE.CanvasTexture(canvas);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      tex.needsUpdate = true;
      return tex;
    };

    const makeConcourseBandTexture = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 96;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.fillStyle = '#1E293B';
      ctx.fillRect(0, 0, 512, 96);
      // Recessed louver slots / dark concourse bay shadows
      for (let x = 10; x < 512; x += 32) {
        ctx.fillStyle = isNight ? '#334155' : '#0F172A';
        ctx.fillRect(x, 18, 22, 60);
        if (isNight) {
          ctx.fillStyle = 'rgba(254, 243, 199, 0.25)';
          ctx.fillRect(x + 2, 22, 18, 12);
        }
      }
      ctx.fillStyle = '#1D4ED8';
      ctx.fillRect(0, 0, 512, 8);
      ctx.fillStyle = '#CBD5E1';
      ctx.fillRect(0, 88, 512, 8);
      const tex = new THREE.CanvasTexture(canvas);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      tex.needsUpdate = true;
      return tex;
    };

    const makeCanopyTexture = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 256;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      const grad = ctx.createLinearGradient(0, 0, 0, 256);
      grad.addColorStop(0, '#FFFFFF');
      grad.addColorStop(0.76, '#F1F5F9');
      grad.addColorStop(1, '#DBEAFE');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 512, 256);
      ctx.strokeStyle = 'rgba(29, 78, 216, 0.16)';
      ctx.lineWidth = 3;
      for (let x = 0; x < 512; x += 32) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, 256);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(51, 65, 85, 0.14)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, 128);
      ctx.lineTo(512, 128);
      ctx.stroke();
      const tex = new THREE.CanvasTexture(canvas);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      tex.needsUpdate = true;
      return tex;
    };

    const makeBannerTexture = (title: string, subtitle: string, accentHex: string) => {
      const canvas = document.createElement('canvas');
      canvas.width = 1024;
      canvas.height = 128;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(0, 0, 1024, 128);
      ctx.fillStyle = accentHex;
      ctx.fillRect(0, 0, 1024, 11);
      ctx.fillRect(0, 117, 1024, 11);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#F8FAFC';
      ctx.font = 'bold 42px Inter, system-ui, sans-serif';
      ctx.fillText(title, 512, 50);
      ctx.fillStyle = '#CBD5E1';
      ctx.font = '600 22px Inter, system-ui, sans-serif';
      ctx.fillText(subtitle, 512, 92);
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      tex.needsUpdate = true;
      return tex;
    };

    const makeScoreboardTexture = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 256;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      const grad = ctx.createLinearGradient(0, 0, 0, 256);
      grad.addColorStop(0, '#0F172A');
      grad.addColorStop(1, '#1E3A8A');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 512, 256);
      ctx.fillStyle = '#EAB308';
      ctx.fillRect(0, 0, 512, 34);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#0F172A';
      ctx.font = 'bold 20px Inter, system-ui, sans-serif';
      ctx.fillText('HOLKAR STADIUM • INDORE • MPCA', 256, 17);
      ctx.fillStyle = '#F8FAFC';
      ctx.font = 'bold 62px Inter, system-ui, sans-serif';
      ctx.fillText('IND  219/4', 256, 114);
      ctx.fillStyle = '#FACC15';
      ctx.font = 'bold 30px Inter, system-ui, sans-serif';
      ctx.fillText('OVERS 38.2  •  RR 5.73', 256, 178);
      ctx.fillStyle = '#94A3B8';
      ctx.font = '600 16px Inter, system-ui, sans-serif';
      ctx.fillText('ESTIMATED DISPLAY • NON-BOOKABLE', 256, 228);
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      tex.needsUpdate = true;
      return tex;
    };

    const makeScoreboardBackTexture = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 256;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.fillStyle = '#334155';
      ctx.fillRect(0, 0, 512, 256);
      ctx.fillStyle = '#1E293B';
      for (let y = 18; y < 238; y += 22) {
        ctx.fillRect(20, y, 472, 10);
      }
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(76, 86, 360, 84);
      ctx.strokeStyle = '#94A3B8';
      ctx.lineWidth = 3;
      ctx.strokeRect(76, 86, 360, 84);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#EAB308';
      ctx.font = 'bold 28px Inter, system-ui, sans-serif';
      ctx.fillText('HOLKAR STADIUM', 256, 118);
      ctx.fillStyle = '#CBD5E1';
      ctx.font = '600 18px Inter, system-ui, sans-serif';
      ctx.fillText('MPCA • INDORE', 256, 148);
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      tex.needsUpdate = true;
      return tex;
    };

    const makeApronBlendTexture = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 512;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      const grad = ctx.createRadialGradient(256, 256, 150, 256, 256, 256);
      grad.addColorStop(0, isNight ? '#1E293B' : '#475569');
      grad.addColorStop(0.72, isNight ? '#141D26' : '#33413B');
      grad.addColorStop(1, isNight ? '#091219' : '#1F3128');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 512, 512);
      ctx.strokeStyle = 'rgba(255,255,255,0.04)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(256 + Math.cos(a) * 165, 256 + Math.sin(a) * 165);
        ctx.lineTo(256 + Math.cos(a) * 245, 256 + Math.sin(a) * 245);
        ctx.stroke();
      }
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      tex.needsUpdate = true;
      return tex;
    };

    const plinthLowGeo = buildEllipticalRing(layout.lowR - 14.0, layout.lowR + 6.5, 72, 0.72);
    const plinthHighGeo = buildEllipticalRing(layout.lowR + 6.2, layout.upR + 9.2, 72, 0.24);
    const slabLowGeo = buildEllipticalRing(layout.lowR - 3.0, layout.lowR + 1.8, 72, 1.05);
    const slabUpGeo = buildEllipticalRing(layout.upR - 3.4, layout.upR + 1.8, 72, 1.1);

    const canopyGeos = layout.canopyArcs.map((c) =>
      buildWingCanopyGeo(c.start, c.end, c.innerR, c.outerR, c.innerY, c.outerY, c.segs),
    );
    const innerEdgeGeos = layout.canopyArcs.map((c) =>
      buildEdgeTrimGeo(c.start, c.end, c.innerR, c.innerY, 0.75, c.segs),
    );
    const outerEdgeGeos = layout.canopyArcs.map((c) =>
      buildEdgeTrimGeo(c.start, c.end, c.outerR, c.outerY, 0.75 * 0.65, c.segs),
    );

    // Underside cantilever struts stay strictly recessed inside the roof envelope (zero stray protrusions)
    const strutPts: number[] = [];
    for (const c of layout.canopyArcs) {
      const steps = 6;
      for (let i = 0; i <= steps; i++) {
        const f = i / steps;
        const theta = c.start + (c.end - c.start) * f;
        const wingArch = Math.sin(f * Math.PI) * 0.75;
        const cs = Math.cos(theta);
        const sn = Math.sin(theta);
        strutPts.push(
          cs * (c.outerR - 2.0), 19.6, sn * (c.outerR - 2.0) * aspectZ,
          cs * (c.innerR + 2.8), c.innerY + wingArch - 0.2, sn * (c.innerR + 2.8) * aspectZ,
          cs * (c.outerR - 1.8), 19.6, sn * (c.outerR - 1.8) * aspectZ,
          cs * (c.outerR - 1.2), c.outerY + wingArch * 0.65 - 0.2, sn * (c.outerR - 1.2) * aspectZ,
        );
      }
    }
    const strutsGeo = new THREE.BufferGeometry();
    strutsGeo.setAttribute('position', new THREE.Float32BufferAttribute(strutPts, 3));

    const lowBayGeo = new THREE.BoxGeometry(1, 8.6, 1.35);
    const upBayGeo = new THREE.BoxGeometry(1, 9.0, 1.35);
    const concourseGeo = new THREE.BoxGeometry(1, 2.75, 0.42);
    const ribGeo = new THREE.BoxGeometry(0.95, 1, 2.0);
    const fasciaGeo = new THREE.BoxGeometry(1, 1.35, 0.65);

    // Compact tensile roofs sized strictly to pavilion footprints behind Tier 2 seating (zero sightline occlusion)
    const southTensile = buildTensilePavilionRoof(56, 12.0, 4, 1.45);
    const northTensile = buildTensilePavilionRoof(48, 10.8, 3, 1.25);

    const concourseTex = makeConcourseBandTexture();
    const canopyTex = makeCanopyTexture();
    const ribbedMetalTex = makeRibbedMetalRoofTexture();
    const fasciaTex = makeFasciaRhythmTexture();
    const apronBlendTex = makeApronBlendTexture();
    const scoreboardTex = makeScoreboardTexture();
    const scoreboardBackTex = makeScoreboardBackTexture();
    const pavBannerTex = makeBannerTexture('MPCA SOUTH PAVILION • G+4', 'HOLKAR CRICKET STADIUM • INDORE', '#EAB308');
    const northBannerTex = makeBannerTexture('NORTH PAVILION • G+3 • MEDIA END', 'HOLKAR CRICKET STADIUM • INDORE', '#1D4ED8');

    const plinthMat = new THREE.MeshStandardMaterial({ color: isNight ? '#1E293B' : '#3B4654', roughness: 0.94 });
    const apronMat = new THREE.MeshStandardMaterial({
      map: apronBlendTex ?? undefined,
      color: '#FFFFFF',
      roughness: 0.94,
    });
    const stoneMat = new THREE.MeshStandardMaterial({ color: '#E8E5DE', roughness: 0.82 });
    const trimMat = new THREE.MeshStandardMaterial({ color: '#F8FAFC', roughness: 0.6 });
    const bayMat = new THREE.MeshStandardMaterial({ roughness: 0.82, metalness: 0.05 });
    const ribMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.45, metalness: 0.55 });
    const bezelMat = new THREE.MeshStandardMaterial({ color: '#94A3B8', roughness: 0.34, metalness: 0.78 });
    const fasciaMat = new THREE.MeshStandardMaterial({
      map: fasciaTex ?? undefined,
      color: '#FFFFFF',
      roughness: 0.42,
      metalness: 0.14,
    });
    const concourseMat = new THREE.MeshStandardMaterial({
      map: concourseTex ?? undefined,
      color: '#FFFFFF',
      roughness: 0.72,
      emissive: isNight ? '#FEF3C7' : '#000000',
      emissiveIntensity: isNight ? 0.12 : 0,
    });
    const canopyMat = new THREE.MeshStandardMaterial({
      map: canopyTex ?? undefined,
      color: '#FFFFFF',
      roughness: 0.34,
      metalness: 0.08,
      side: THREE.DoubleSide,
    });
    const ribbedMetalMat = new THREE.MeshStandardMaterial({
      map: ribbedMetalTex ?? undefined,
      color: '#FFFFFF',
      roughness: 0.38,
      metalness: 0.46,
      side: THREE.DoubleSide,
    });
    const edgeBlueMat = new THREE.MeshStandardMaterial({ color: '#1D4ED8', roughness: 0.4, metalness: 0.45 });
    const navyMat = new THREE.MeshStandardMaterial({ color: '#1E3A8A', roughness: 0.45, metalness: 0.42 });
    const goldMat = new THREE.MeshStandardMaterial({
      color: '#EAB308',
      roughness: 0.38,
      metalness: 0.24,
      emissive: isNight ? '#CA8A04' : '#000000',
      emissiveIntensity: isNight ? 0.16 : 0,
    });
    const creamFasciaMat = new THREE.MeshStandardMaterial({ color: '#FDFBF7', roughness: 0.58, metalness: 0.06 });
    const portalVoidMat = new THREE.MeshStandardMaterial({ color: '#0F172A', roughness: 0.96 });
    const strutMat = new THREE.LineBasicMaterial({ color: isNight ? '#94A3B8' : '#475569' });
    const glassMat = new THREE.MeshStandardMaterial({
      color: isNight ? '#FEF3C7' : '#BAE6FD',
      emissive: isNight ? '#F59E0B' : '#0284C7',
      emissiveIntensity: isNight ? 0.68 : 0.16,
      roughness: 0.12,
      metalness: 0.8,
    });
    const scoreboardFrontMat = scoreboardTex
      ? new THREE.MeshStandardMaterial({
          map: scoreboardTex,
          emissive: '#FFFFFF',
          emissiveMap: scoreboardTex,
          emissiveIntensity: isNight ? 0.95 : 0.52,
          roughness: 0.28,
        })
      : null;
    const scoreboardBackMat = scoreboardBackTex
      ? new THREE.MeshStandardMaterial({
          map: scoreboardBackTex,
          roughness: 0.55,
          metalness: 0.35,
        })
      : null;
    const pavBannerMat = pavBannerTex
      ? new THREE.MeshStandardMaterial({
          map: pavBannerTex,
          roughness: 0.4,
          emissive: isNight ? '#FFFFFF' : '#000000',
          emissiveMap: isNight ? pavBannerTex : null,
          emissiveIntensity: isNight ? 0.3 : 0,
        })
      : null;
    const northBannerMat = northBannerTex
      ? new THREE.MeshStandardMaterial({
          map: northBannerTex,
          roughness: 0.4,
          emissive: isNight ? '#FFFFFF' : '#000000',
          emissiveMap: isNight ? northBannerTex : null,
          emissiveIntensity: isNight ? 0.3 : 0,
        })
      : null;

    return {
      plinthLowGeo,
      plinthHighGeo,
      slabLowGeo,
      slabUpGeo,
      canopyGeos,
      innerEdgeGeos,
      outerEdgeGeos,
      strutsGeo,
      lowBayGeo,
      upBayGeo,
      concourseGeo,
      ribGeo,
      fasciaGeo,
      southTensile,
      northTensile,
      concourseTex,
      canopyTex,
      ribbedMetalTex,
      fasciaTex,
      apronBlendTex,
      scoreboardTex,
      scoreboardBackTex,
      pavBannerTex,
      northBannerTex,
      plinthMat,
      apronMat,
      stoneMat,
      trimMat,
      bayMat,
      ribMat,
      bezelMat,
      fasciaMat,
      concourseMat,
      canopyMat,
      ribbedMetalMat,
      edgeBlueMat,
      navyMat,
      goldMat,
      creamFasciaMat,
      portalVoidMat,
      strutMat,
      glassMat,
      scoreboardFrontMat,
      scoreboardBackMat,
      pavBannerMat,
      northBannerMat,
    };
  }, [aspectZ, isNight, layout]);

  useEffect(() => {
    return () => {
      resources.plinthLowGeo.dispose();
      resources.plinthHighGeo.dispose();
      resources.slabLowGeo.dispose();
      resources.slabUpGeo.dispose();
      resources.canopyGeos.forEach((g) => g.dispose());
      resources.innerEdgeGeos.forEach((g) => g.dispose());
      resources.outerEdgeGeos.forEach((g) => g.dispose());
      resources.strutsGeo.dispose();
      resources.lowBayGeo.dispose();
      resources.upBayGeo.dispose();
      resources.concourseGeo.dispose();
      resources.ribGeo.dispose();
      resources.fasciaGeo.dispose();
      resources.southTensile.roofGeo.dispose();
      resources.southTensile.cablesGeo.dispose();
      resources.northTensile.roofGeo.dispose();
      resources.northTensile.cablesGeo.dispose();
      resources.concourseTex?.dispose();
      resources.canopyTex?.dispose();
      resources.ribbedMetalTex?.dispose();
      resources.fasciaTex?.dispose();
      resources.apronBlendTex?.dispose();
      resources.scoreboardTex?.dispose();
      resources.scoreboardBackTex?.dispose();
      resources.pavBannerTex?.dispose();
      resources.northBannerTex?.dispose();
      resources.plinthMat.dispose();
      resources.apronMat.dispose();
      resources.stoneMat.dispose();
      resources.trimMat.dispose();
      resources.bayMat.dispose();
      resources.ribMat.dispose();
      resources.bezelMat.dispose();
      resources.fasciaMat.dispose();
      resources.concourseMat.dispose();
      resources.canopyMat.dispose();
      resources.ribbedMetalMat.dispose();
      resources.edgeBlueMat.dispose();
      resources.navyMat.dispose();
      resources.goldMat.dispose();
      resources.creamFasciaMat.dispose();
      resources.portalVoidMat.dispose();
      resources.strutMat.dispose();
      resources.glassMat.dispose();
      resources.scoreboardFrontMat?.dispose();
      resources.scoreboardBackMat?.dispose();
      resources.pavBannerMat?.dispose();
      resources.northBannerMat?.dispose();
    };
  }, [resources]);

  const lowBayMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const upBayMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const concourseMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const ribMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const fasciaMeshRef = useRef<THREE.InstancedMesh | null>(null);

  useEffect(() => {
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    if (lowBayMeshRef.current) {
      layout.lowBays.forEach((b, i) => {
        dummy.position.set(b.x, 5.25, b.z);
        dummy.rotation.set(0, b.rotY, 0);
        dummy.scale.set(b.w, 1, 1);
        dummy.updateMatrix();
        lowBayMeshRef.current!.setMatrixAt(i, dummy.matrix);
        color.set(b.color);
        lowBayMeshRef.current!.setColorAt(i, color);
      });
      lowBayMeshRef.current.instanceMatrix.needsUpdate = true;
      if (lowBayMeshRef.current.instanceColor) lowBayMeshRef.current.instanceColor.needsUpdate = true;
      lowBayMeshRef.current.computeBoundingSphere();
    }

    if (upBayMeshRef.current) {
      layout.upBays.forEach((b, i) => {
        dummy.position.set(b.x, 15.9, b.z);
        dummy.rotation.set(0, b.rotY, 0);
        dummy.scale.set(b.w, 1, 1);
        dummy.updateMatrix();
        upBayMeshRef.current!.setMatrixAt(i, dummy.matrix);
        color.set(b.color);
        upBayMeshRef.current!.setColorAt(i, color);
      });
      upBayMeshRef.current.instanceMatrix.needsUpdate = true;
      if (upBayMeshRef.current.instanceColor) upBayMeshRef.current.instanceColor.needsUpdate = true;
      upBayMeshRef.current.computeBoundingSphere();
    }

    if (concourseMeshRef.current) {
      layout.concourses.forEach((c, i) => {
        dummy.position.set(c.x, 6.2, c.z);
        dummy.rotation.set(0, c.rotY, 0);
        dummy.scale.set(c.w, 1, 1);
        dummy.updateMatrix();
        concourseMeshRef.current!.setMatrixAt(i, dummy.matrix);
      });
      concourseMeshRef.current.instanceMatrix.needsUpdate = true;
      concourseMeshRef.current.computeBoundingSphere();
    }

    if (ribMeshRef.current) {
      layout.ribs.forEach((r, i) => {
        const y = r.h < 9.5 ? 15.9 : 5.3;
        dummy.position.set(r.x, y, r.z);
        dummy.rotation.set(0, r.rotY, 0);
        dummy.scale.set(1, r.h, 1);
        dummy.updateMatrix();
        ribMeshRef.current!.setMatrixAt(i, dummy.matrix);
      });
      ribMeshRef.current.instanceMatrix.needsUpdate = true;
      ribMeshRef.current.computeBoundingSphere();
    }

    if (fasciaMeshRef.current) {
      layout.fasciaSegments.forEach((f, i) => {
        dummy.position.set(f.x, 20.9, f.z);
        dummy.rotation.set(0, f.rotY, 0);
        dummy.scale.set(f.w, 1, 1);
        dummy.updateMatrix();
        fasciaMeshRef.current!.setMatrixAt(i, dummy.matrix);
        color.set(f.isGold ? '#EAB308' : '#FDFBF7');
        fasciaMeshRef.current!.setColorAt(i, color);
      });
      fasciaMeshRef.current.instanceMatrix.needsUpdate = true;
      if (fasciaMeshRef.current.instanceColor) fasciaMeshRef.current.instanceColor.needsUpdate = true;
      fasciaMeshRef.current.computeBoundingSphere();
    }
  }, [layout]);

  // South Pavilion (G+4, -Z side) & North Pavilion (G+3, +Z side) positioned strictly BEHIND Tier 2 outerRowZ (±111.30m)
  // so every seat (including SOUTH-MPCA-U & NORTH-MEDIA-U Row 11..16) has a 100% unobstructed view of the pitch.
  const southPavX = 0;
  const southPavZ = -117.5;
  const pavRotY = Math.PI;

  const northPavX = 0;
  const northPavZ = 117.2;
  const northRotY = 0;

  return (
    <group name="holkar-indore-exterior-shell">
      {/* Grounded concrete concourse plinth & perimeter apron */}
      <mesh geometry={resources.plinthLowGeo} material={resources.plinthMat} position={[0, 0, 0]} receiveShadow />
      <mesh geometry={resources.plinthHighGeo} material={resources.apronMat} position={[0, 0, 0]} receiveShadow />
      <mesh geometry={resources.slabLowGeo} material={resources.stoneMat} position={[0, 9.75, 0]} castShadow receiveShadow />
      <mesh geometry={resources.slabUpGeo} material={resources.stoneMat} position={[0, 20.8, 0]} castShadow receiveShadow />

      {/* Compact G+2 stepped white/light-stone perimeter bays, recessed concourse louver band & alternating gold/light fascia */}
      <instancedMesh ref={lowBayMeshRef} geometry={resources.lowBayGeo} material={resources.bayMat} args={[undefined, undefined, layout.lowBays.length]} castShadow receiveShadow />
      <instancedMesh ref={upBayMeshRef} geometry={resources.upBayGeo} material={resources.bayMat} args={[undefined, undefined, layout.upBays.length]} castShadow receiveShadow />
      <instancedMesh ref={concourseMeshRef} geometry={resources.concourseGeo} material={resources.concourseMat} args={[undefined, undefined, layout.concourses.length]} receiveShadow />
      <instancedMesh ref={ribMeshRef} geometry={resources.ribGeo} material={resources.ribMat} args={[undefined, undefined, layout.ribs.length]} castShadow receiveShadow />
      <instancedMesh ref={fasciaMeshRef} geometry={resources.fasciaGeo} material={resources.fasciaMat} args={[undefined, undefined, layout.fasciaSegments.length]} receiveShadow />

      {/* G+2 East & West metal-sheet / ribbed standing-seam cantilevered roof bays */}
      {resources.canopyGeos.map((geo, idx) => (
        <mesh key={`holkar-ribbed-canopy-${idx}`} geometry={geo} material={resources.ribbedMetalMat} castShadow receiveShadow />
      ))}
      {resources.innerEdgeGeos.map((geo, idx) => (
        <mesh key={`holkar-edge-in-${idx}`} geometry={geo} material={idx % 2 === 0 ? resources.goldMat : resources.creamFasciaMat} />
      ))}
      {resources.outerEdgeGeos.map((geo, idx) => (
        <mesh key={`holkar-edge-out-${idx}`} geometry={geo} material={resources.navyMat} />
      ))}
      <lineSegments geometry={resources.strutsGeo} material={resources.strutMat} />

      {/* 8 Non-overlapping perimeter gate portals (alternating royal-blue & golden-yellow hoods) */}
      {layout.portalAngles.map((theta, idx) => {
        const pr = layout.lowR + 2.35;
        const px = Math.cos(theta) * pr;
        const pz = Math.sin(theta) * pr * aspectZ;
        const rotY = -theta + Math.PI / 2;
        return (
          <group key={`holkar-portal-${idx}`} position={[px, 0.85, pz]} rotation={[0, rotY, 0]}>
            <mesh material={resources.portalVoidMat} position={[0, 2.55, -0.55]}>
              <boxGeometry args={[9.0, 5.1, 1.8]} />
            </mesh>
            <mesh material={idx % 2 === 0 ? resources.edgeBlueMat : resources.goldMat} position={[0, 5.6, 1.3]} castShadow>
              <boxGeometry args={[11.8, 0.72, 3.5]} />
            </mesh>
            <mesh material={resources.trimMat} position={[0, 6.06, 3.08]}>
              <boxGeometry args={[11.2, 0.22, 0.16]} />
            </mesh>
            <mesh material={resources.stoneMat} position={[-5.1, 2.75, 0.35]} castShadow>
              <boxGeometry args={[1.2, 5.5, 2.0]} />
            </mesh>
            <mesh material={resources.stoneMat} position={[5.1, 2.75, 0.35]} castShadow>
              <boxGeometry args={[1.2, 5.5, 2.0]} />
            </mesh>
          </group>
        );
      })}

      {/* MPCA South Pavilion — G+4 (Ground + 4 floors) seated behind outer Tier 2 wall (world z: -112.05..-122.8) */}
      <group position={[southPavX, 0.72, southPavZ]} rotation={[0, pavRotY, 0]} name="holkar-south-pavilion-g4">
        <mesh material={resources.stoneMat} position={[0, 10.9, -0.3]} castShadow receiveShadow>
          <boxGeometry args={[62, 21.8, 10.0]} />
        </mesh>
        {[4.3, 8.6, 12.9, 17.2, 21.6].map((fy, idx) => (
          <group key={`holkar-sp-floor-${fy}`}>
            <mesh material={idx % 2 === 0 ? resources.creamFasciaMat : resources.edgeBlueMat} position={[0, fy, 4.95]} castShadow>
              <boxGeometry args={[63.2, 0.65, 0.9]} />
            </mesh>
            <mesh material={resources.trimMat} position={[0, fy, -5.55]}>
              <boxGeometry args={[62.8, 0.55, 0.85]} />
            </mesh>
          </group>
        ))}
        <mesh material={resources.goldMat} position={[0, 22.15, 5.1]}>
          <boxGeometry args={[63.4, 0.52, 0.68]} />
        </mesh>
        {[6.45, 10.75, 15.05, 19.35].map((gy) => (
          <group key={`holkar-sp-glass-${gy}`}>
            <mesh material={resources.glassMat} position={[0, gy, 4.86]}>
              <boxGeometry args={[55.5, 3.2, 0.24]} />
            </mesh>
            <mesh material={resources.glassMat} position={[0, gy, -5.46]}>
              <boxGeometry args={[55.5, 3.2, 0.24]} />
            </mesh>
          </group>
        ))}
        {[-24, -16, -8, 0, 8, 16, 24].map((mx) => (
          <group key={`holkar-sp-mull-${mx}`}>
            <mesh material={resources.navyMat} position={[mx, 12.9, 5.12]}>
              <boxGeometry args={[0.42, 16.4, 0.22]} />
            </mesh>
            <mesh material={resources.navyMat} position={[mx, 12.9, -5.74]}>
              <boxGeometry args={[0.42, 16.4, 0.22]} />
            </mesh>
          </group>
        ))}
        {/* Compact tensile membrane roof seated cleanly behind Row 16 eye level */}
        <group position={[0, 22.8, -0.4]} name="holkar-south-tensile-roof">
          <mesh geometry={resources.southTensile.roofGeo} material={resources.canopyMat} castShadow receiveShadow />
          <lineSegments geometry={resources.southTensile.cablesGeo} material={resources.strutMat} />
          {resources.southTensile.mastXs.map((mx) => (
            <mesh key={`holkar-sp-mast-${mx}`} material={resources.navyMat} position={[mx, 2.35, -2.0]} rotation={[0.08, 0, 0]} castShadow>
              <cylinderGeometry args={[0.2, 0.3, 4.9, 10]} />
            </mesh>
          ))}
        </group>
        {resources.pavBannerMat && (
          <mesh material={resources.pavBannerMat} position={[0, 17.5, 5.45]}>
            <planeGeometry args={[42, 2.8]} />
          </mesh>
        )}
        {/* Roof-parapet mounted South LED scoreboard with brushed metallic bezel & dual-sided graphic */}
        <group position={[0, 30.2, -4.4]} rotation={[0, 0, 0]} name="holkar-south-scoreboard">
          <mesh material={resources.bezelMat} castShadow>
            <boxGeometry args={[21.6, 8.8, 1.35]} />
          </mesh>
          {resources.scoreboardFrontMat && (
            <mesh material={resources.scoreboardFrontMat} position={[0, 0, 0.72]}>
              <planeGeometry args={[20.0, 7.4]} />
            </mesh>
          )}
          {resources.scoreboardBackMat && (
            <mesh material={resources.scoreboardBackMat} position={[0, 0, -0.72]} rotation={[0, Math.PI, 0]}>
              <planeGeometry args={[20.0, 7.4]} />
            </mesh>
          )}
          {[-7.2, 7.2].map((sx) => (
            <mesh key={`hol-sp-sb-leg-${sx}`} material={resources.bezelMat} position={[sx, -6.4, 0]}>
              <boxGeometry args={[0.75, 4.8, 0.75]} />
            </mesh>
          ))}
        </group>
      </group>

      {/* North Pavilion / Media End — G+3 (Ground + 3 floors) seated behind outer Tier 2 wall (world z: +112.05..+122.3) */}
      <group position={[northPavX, 0.72, northPavZ]} rotation={[0, northRotY, 0]} name="holkar-north-pavilion-g3">
        <mesh material={resources.stoneMat} position={[0, 8.75, 0.3]} castShadow receiveShadow>
          <boxGeometry args={[54, 17.5, 9.6]} />
        </mesh>
        {[4.3, 8.6, 12.9, 17.3].map((fy, idx) => (
          <group key={`holkar-np-floor-${fy}`}>
            <mesh material={idx % 2 === 0 ? resources.creamFasciaMat : resources.goldMat} position={[0, fy, 5.25]} castShadow>
              <boxGeometry args={[55.2, 0.6, 0.9]} />
            </mesh>
            <mesh material={resources.trimMat} position={[0, fy, -4.75]}>
              <boxGeometry args={[54.8, 0.5, 0.78]} />
            </mesh>
          </group>
        ))}
        {[6.45, 10.75, 15.05].map((gy) => (
          <group key={`holkar-np-glass-${gy}`}>
            <mesh material={resources.glassMat} position={[0, gy, 5.18]}>
              <boxGeometry args={[48.0, 3.15, 0.24]} />
            </mesh>
            <mesh material={resources.glassMat} position={[0, gy, -4.66]}>
              <boxGeometry args={[48.0, 3.15, 0.24]} />
            </mesh>
          </group>
        ))}
        {[-20, -12, -4, 4, 12, 20].map((mx) => (
          <group key={`holkar-np-mull-${mx}`}>
            <mesh material={resources.navyMat} position={[mx, 10.8, 5.42]}>
              <boxGeometry args={[0.4, 12.2, 0.22]} />
            </mesh>
            <mesh material={resources.navyMat} position={[mx, 10.8, -4.94]}>
              <boxGeometry args={[0.4, 12.2, 0.22]} />
            </mesh>
          </group>
        ))}
        {/* Compact tensile roof rotated inward toward pitch (-Z), strictly behind Row 16 */}
        <group position={[0, 17.8, 0.2]} rotation={[0, Math.PI, 0]} name="holkar-north-tensile-roof">
          <mesh geometry={resources.northTensile.roofGeo} material={resources.canopyMat} castShadow receiveShadow />
          <lineSegments geometry={resources.northTensile.cablesGeo} material={resources.strutMat} />
          {resources.northTensile.mastXs.map((mx) => (
            <mesh key={`holkar-np-mast-${mx}`} material={resources.navyMat} position={[mx, 2.15, -1.8]} rotation={[0.08, 0, 0]} castShadow>
              <cylinderGeometry args={[0.18, 0.28, 4.5, 10]} />
            </mesh>
          ))}
        </group>
        {resources.northBannerMat && (
          <mesh material={resources.northBannerMat} position={[0, 13.2, 5.85]}>
            <planeGeometry args={[38, 2.5]} />
          </mesh>
        )}
        {/* Roof-parapet mounted North LED scoreboard with brushed metallic bezel & dual-sided graphic */}
        <group position={[0, 26.2, 4.1]} rotation={[0, Math.PI, 0]} name="holkar-north-scoreboard">
          <mesh material={resources.bezelMat} castShadow>
            <boxGeometry args={[20.6, 8.4, 1.35]} />
          </mesh>
          {resources.scoreboardFrontMat && (
            <mesh material={resources.scoreboardFrontMat} position={[0, 0, 0.72]}>
              <planeGeometry args={[19.0, 7.0]} />
            </mesh>
          )}
          {resources.scoreboardBackMat && (
            <mesh material={resources.scoreboardBackMat} position={[0, 0, -0.72]} rotation={[0, Math.PI, 0]}>
              <planeGeometry args={[19.0, 7.0]} />
            </mesh>
          )}
          {[-6.8, 6.8].map((sx) => (
            <mesh key={`hol-np-sb-leg-${sx}`} material={resources.bezelMat} position={[sx, -6.0, 0]}>
              <boxGeometry args={[0.72, 4.4, 0.72]} />
            </mesh>
          ))}
        </group>
      </group>
    </group>
  );
}

/**
 * Tall slender tapered cylindrical steel pole floodlight tower topped by a
 * crisp rectangular multi-row LED array matching Holkar Stadium night photos.
 */
function HolkarIndoreFloodlightMast({
  position,
  rotationY,
  height,
  isNight,
}: {
  position: readonly [number, number, number];
  rotationY: number;
  height: number;
  isNight: boolean;
}) {
  const resources = useMemo(() => {
    const poleGeo = new THREE.CylinderGeometry(0.46, 1.38, height, 14);
    const plinthCylGeo = new THREE.CylinderGeometry(2.4, 2.75, 2.4, 8);
    const flangeGeo = new THREE.CylinderGeometry(1.6, 1.72, 0.45, 14);
    const collarGeo = new THREE.TorusGeometry(0.88, 0.12, 8, 16);
    collarGeo.rotateX(Math.PI / 2);

    const poleMat = new THREE.MeshStandardMaterial({ color: '#CBD5E1', roughness: 0.38, metalness: 0.72 });
    const steelMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.42, metalness: 0.82 });
    const concreteMat = new THREE.MeshStandardMaterial({ color: '#94A3B8', roughness: 0.88 });
    const ledMat = new THREE.MeshStandardMaterial({
      color: '#F8FAFC',
      emissive: '#E0F2FE',
      emissiveIntensity: isNight ? 3.4 : 0.18,
      toneMapped: false,
    });
    return { poleGeo, plinthCylGeo, flangeGeo, collarGeo, poleMat, steelMat, concreteMat, ledMat };
  }, [height, isNight]);

  useEffect(() => {
    return () => {
      resources.poleGeo.dispose();
      resources.plinthCylGeo.dispose();
      resources.flangeGeo.dispose();
      resources.collarGeo.dispose();
      resources.poleMat.dispose();
      resources.steelMat.dispose();
      resources.concreteMat.dispose();
      resources.ledMat.dispose();
    };
  }, [resources]);

  return (
    <group position={[position[0], position[1], position[2]]} rotation={[0, rotationY, 0]}>
      <mesh geometry={resources.plinthCylGeo} material={resources.concreteMat} position={[0, 1.2, 0]} castShadow receiveShadow />
      <mesh geometry={resources.flangeGeo} material={resources.steelMat} position={[0, 2.55, 0]} />
      <mesh geometry={resources.poleGeo} material={resources.poleMat} position={[0, height / 2, 0]} castShadow />
      {[0.38, 0.64, 0.88].map((frac, idx) => (
        <mesh
          key={`hol-collar-${idx}`}
          geometry={resources.collarGeo}
          material={resources.steelMat}
          position={[0, height * frac, 0]}
          scale={[1.25 - frac * 0.55, 1, 1.25 - frac * 0.55]}
        />
      ))}
      {/* Head crossarm mounting rectangular 3x6 multi-row LED luminaire array */}
      <mesh material={resources.steelMat} position={[0, height + 0.35, 0]}>
        <boxGeometry args={[12.8, 0.6, 2.2]} />
      </mesh>
      <group position={[0, height + 3.4, 0.85]} rotation={[0.34, 0, 0]}>
        <mesh material={resources.steelMat} position={[0, 0, -0.45]}>
          <boxGeometry args={[13.2, 6.2, 0.55]} />
        </mesh>
        {[-1.95, 0, 1.95].map((ry, rIdx) => (
          <group key={rIdx} position={[0, ry, 0]}>
            {[-5.0, -3.0, -1.0, 1.0, 3.0, 5.0].map((cx, cIdx) => (
              <mesh key={cIdx} material={resources.ledMat} position={[cx, 0, 0.08]}>
                <boxGeometry args={[1.65, 1.42, 0.42]} />
              </mesh>
            ))}
          </group>
        ))}
      </group>
      {isNight && (
        <mesh position={[0, height * 0.52, -23]} rotation={[0.92, 0, 0]}>
          <coneGeometry args={[20, 64, 14, 1, true]} />
          <meshBasicMaterial color="#DBEAFE" transparent opacity={0.044} side={THREE.DoubleSide} depthWrite={false} />
        </mesh>
      )}
    </group>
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
    spec.roofStyle === 'ptfe_canopy' ||
    spec.roofStyle === 'hopkins_scalloped' ||
    spec.roofStyle === 'tiered_cantilever_kotla' ||
    spec.roofStyle === 'swept_wing_uppal' ||
    spec.roofStyle === 'cantilever_halo_ekana' ||
    spec.roofStyle === 'sahyadri_ridge_canopy' ||
    spec.roofStyle === 'pink_city_colonnade_canopy' ||
    spec.roofStyle === 'holkar_compact_wing'
      ? 'cantilever_steel'
      : spec.roofStyle;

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

          {/* Open-center perimeter concourse podium ring (suppressed on Holkar for blended dark apron) */}
          {spec.venueId !== 'holkar-indore' && (
            <mesh geometry={geos.podiumGeo} position={[0, 0.06, 0]} receiveShadow>
              <meshStandardMaterial
                map={textures.concreteArchitectural ?? undefined}
                color={isNight ? '#334155' : '#CBD5E1'}
                roughness={0.86}
              />
            </mesh>
          )}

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

          {/* Giant Stadium LED Scoreboard (Holkar Indore renders dedicated dual-sided metallic-bezel boards on pavilion parapets) */}
          {spec.venueId !== 'holkar-indore' && (
          <group
            position={
              spec.venueId === 'hpca-dharamshala'
                ? [64, 13.5, scoreboardRadius * spec.aspectZ * 0.68]
                : spec.venueId === 'sawai-mansingh-jaipur'
                  ? [0, 33.2, 115.5 * spec.aspectZ]
                  : [0, 26, scoreboardRadius * spec.aspectZ]
            }
            rotation={[0, spec.venueId === 'hpca-dharamshala' ? -0.62 : 0, 0]}
          >
            <mesh castShadow>
              <boxGeometry
                args={
                  spec.venueId === 'hpca-dharamshala'
                    ? [22, 9.8, 1.3]
                    : spec.venueId === 'sawai-mansingh-jaipur'
                      ? [26, 10.4, 1.3]
                      : [28, 12.5, 1.4]
                }
              />
              <meshStandardMaterial color="#0B1120" roughness={0.4} metalness={0.7} />
            </mesh>
            <mesh position={[0, 0, -0.76]} rotation={[0, Math.PI, 0]}>
              <planeGeometry
                args={
                  spec.venueId === 'hpca-dharamshala'
                    ? [20.4, 8.6]
                    : spec.venueId === 'sawai-mansingh-jaipur'
                      ? [24.4, 9.2]
                      : [26.4, 11.2]
                }
              />
              <meshStandardMaterial
                map={textures.scoreboard ?? undefined}
                emissive="#FFFFFF"
                emissiveMap={textures.scoreboard ?? undefined}
                emissiveIntensity={isNight ? 0.95 : 0.45}
              />
            </mesh>
            {spec.venueId === 'sawai-mansingh-jaipur' &&
              [-8.5, 8.5].map((sx) => (
                <mesh key={`jai-sb-leg-n-${sx}`} position={[sx, -8.5, 0]}>
                  <boxGeometry args={[0.9, 6.8, 0.9]} />
                  <meshStandardMaterial color="#334155" roughness={0.45} metalness={0.78} />
                </mesh>
              ))}
          </group>
          )}
          {(spec.venueId === 'wankhede' ||
            spec.venueId === 'eden-gardens' ||
            spec.venueId === 'chinnaswamy' ||
            spec.venueId === 'ma-chidambaram-chennai' ||
            spec.venueId === 'arun-jaitley-delhi' ||
            spec.venueId === 'rajiv-gandhi-hyderabad' ||
            spec.venueId === 'ekana-lucknow' ||
            spec.venueId === 'mca-pune' ||
            spec.venueId === 'sawai-mansingh-jaipur') && (
            <group
              position={[
                0,
                spec.venueId === 'eden-gardens'
                  ? 32.5
                  : spec.venueId === 'chinnaswamy'
                    ? 29.0
                    : spec.venueId === 'ma-chidambaram-chennai'
                      ? 27.5
                      : spec.venueId === 'arun-jaitley-delhi'
                        ? 31.5
                        : spec.venueId === 'rajiv-gandhi-hyderabad'
                          ? 29.5
                          : spec.venueId === 'ekana-lucknow'
                            ? 29.0
                            : spec.venueId === 'mca-pune'
                              ? 27.8
                              : spec.venueId === 'sawai-mansingh-jaipur'
                                ? 37.8
                                : 28.5,
                spec.venueId === 'sawai-mansingh-jaipur'
                  ? -117.5
                  : -scoreboardRadius * spec.aspectZ,
              ]}
              rotation={[0, Math.PI, 0]}
            >
              <mesh castShadow>
                <boxGeometry
                  args={
                    spec.venueId === 'sawai-mansingh-jaipur'
                      ? [24, 9.6, 1.3]
                      : [26, 11.5, 1.4]
                  }
                />
                <meshStandardMaterial color="#0B1120" roughness={0.4} metalness={0.7} />
              </mesh>
              <mesh position={[0, 0, -0.76]} rotation={[0, Math.PI, 0]}>
                <planeGeometry
                  args={
                    spec.venueId === 'sawai-mansingh-jaipur'
                      ? [22.4, 8.4]
                      : [24.4, 10.2]
                  }
                />
                <meshStandardMaterial
                  map={textures.scoreboard ?? undefined}
                  emissive="#FFFFFF"
                  emissiveMap={textures.scoreboard ?? undefined}
                  emissiveIntensity={isNight ? 0.95 : 0.45}
                />
              </mesh>
              {spec.venueId === 'sawai-mansingh-jaipur' &&
                [-8.0, 8.0].map((sx) => (
                  <mesh key={`jai-sb-leg-s-${sx}`} position={[sx, -8.2, 0]}>
                    <boxGeometry args={[0.85, 7.0, 0.85]} />
                    <meshStandardMaterial color="#334155" roughness={0.45} metalness={0.78} />
                  </mesh>
                ))}
            </group>
          )}

          {/* 4 Panoramic Stair / Elevator Core Towers, Concourse F&B Kiosks & Entry Gate Portals (omitted on low-rise open HPCA & compact Holkar) */}
          {spec.venueId !== 'hpca-dharamshala' && spec.venueId !== 'holkar-indore' && perimeterCores.map((core) => (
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

                  {/* Exterior structural columns & inclined cantilever roof back-stay struts (omitted on open-air HPCA bowl) */}
                  {spec.venueId !== 'hpca-dharamshala' && detail.columns.map((col, cIdx) => (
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

                  {/* Sculpted Scalloped Roof Canopy + Underside Radial Truss + Edge Ring Tubes (dedicated shells handle all 11 upgraded venues) */}
                  {spec.venueId !== 'eden-gardens' && spec.venueId !== 'chinnaswamy' && spec.venueId !== 'hpca-dharamshala' && spec.venueId !== 'ma-chidambaram-chennai' && spec.venueId !== 'arun-jaitley-delhi' && spec.venueId !== 'rajiv-gandhi-hyderabad' && spec.venueId !== 'ekana-lucknow' && spec.venueId !== 'mca-pune' && spec.venueId !== 'sawai-mansingh-jaipur' && spec.venueId !== 'holkar-indore' && canopyGeo && (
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
                  {spec.venueId !== 'eden-gardens' && spec.venueId !== 'chinnaswamy' && spec.venueId !== 'hpca-dharamshala' && spec.venueId !== 'ma-chidambaram-chennai' && spec.venueId !== 'arun-jaitley-delhi' && spec.venueId !== 'rajiv-gandhi-hyderabad' && spec.venueId !== 'ekana-lucknow' && spec.venueId !== 'mca-pune' && spec.venueId !== 'sawai-mansingh-jaipur' && spec.venueId !== 'holkar-indore' && trussGeo && (
                    <lineSegments geometry={trussGeo}>
                      <lineBasicMaterial color="#64748B" />
                    </lineSegments>
                  )}
                  {spec.venueId !== 'eden-gardens' && spec.venueId !== 'chinnaswamy' && spec.venueId !== 'hpca-dharamshala' && spec.venueId !== 'ma-chidambaram-chennai' && spec.venueId !== 'arun-jaitley-delhi' && spec.venueId !== 'rajiv-gandhi-hyderabad' && spec.venueId !== 'ekana-lucknow' && spec.venueId !== 'mca-pune' && spec.venueId !== 'sawai-mansingh-jaipur' && spec.venueId !== 'holkar-indore' && innerRingTube && (
                    <mesh geometry={innerRingTube}>
                      <meshStandardMaterial color="#475569" roughness={0.32} metalness={0.85} />
                    </mesh>
                  )}
                  {spec.venueId !== 'eden-gardens' && spec.venueId !== 'chinnaswamy' && spec.venueId !== 'hpca-dharamshala' && spec.venueId !== 'ma-chidambaram-chennai' && spec.venueId !== 'arun-jaitley-delhi' && spec.venueId !== 'rajiv-gandhi-hyderabad' && spec.venueId !== 'ekana-lucknow' && spec.venueId !== 'mca-pune' && spec.venueId !== 'sawai-mansingh-jaipur' && spec.venueId !== 'holkar-indore' && outerRingTube && (
                    <mesh geometry={outerRingTube}>
                      <meshStandardMaterial color="#334155" roughness={0.36} metalness={0.82} />
                    </mesh>
                  )}

                  {/* Secondary mid-span structural steel purlin arc (adds roof underside depth) */}
                  {spec.venueId !== 'eden-gardens' && spec.venueId !== 'chinnaswamy' && spec.venueId !== 'hpca-dharamshala' && spec.venueId !== 'ma-chidambaram-chennai' && spec.venueId !== 'arun-jaitley-delhi' && spec.venueId !== 'rajiv-gandhi-hyderabad' && spec.venueId !== 'ekana-lucknow' && spec.venueId !== 'mca-pune' && spec.venueId !== 'sawai-mansingh-jaipur' && spec.venueId !== 'holkar-indore' && stand.hasRoofOverhang && (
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

                  {/* Exterior spandrel arcade beam breaking up plain concrete wall (dedicated shells handle all 11 upgraded venues) */}
                  {spec.venueId !== 'wankhede' && spec.venueId !== 'eden-gardens' && spec.venueId !== 'chinnaswamy' && spec.venueId !== 'hpca-dharamshala' && spec.venueId !== 'ma-chidambaram-chennai' && spec.venueId !== 'arun-jaitley-delhi' && spec.venueId !== 'rajiv-gandhi-hyderabad' && spec.venueId !== 'ekana-lucknow' && spec.venueId !== 'mca-pune' && spec.venueId !== 'sawai-mansingh-jaipur' && spec.venueId !== 'holkar-indore' && (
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
                  )}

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

                  {/* Eden Gardens Dr. B.C. Roy Club House arched glazing & fascia + stand fascia signage */}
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
                  {spec.venueId === 'eden-gardens' && stand.tier >= 2 && (
                    <StandFasciaSign
                      label={stand.shortLabel}
                      accentHex={stand.isPavilion ? '#D97706' : '#0D9488'}
                      width={stand.endAngleRad - stand.startAngleRad > 0.3 ? 26 : 18}
                      position={[
                        Math.cos(detail.midTheta) * (stand.innerRadiusX - 0.6),
                        stand.baseElevationY - 0.4,
                        Math.sin(detail.midTheta) * (stand.innerRadiusX - 0.6) * spec.aspectZ,
                      ]}
                      rotationY={-detail.midTheta - Math.PI / 2}
                    />
                  )}

                  {/* HPCA Dharamshala stand fascia signage (no floating white roof box on open-air stands) */}
                  {spec.venueId === 'hpca-dharamshala' && (stand.tier >= 2 || stand.id === 'north-terrace') && (
                    <StandFasciaSign
                      label={stand.shortLabel}
                      accentHex={stand.isPavilion ? '#B91C1C' : '#D97706'}
                      width={stand.endAngleRad - stand.startAngleRad > 0.35 ? 24 : 18}
                      position={[
                        Math.cos(detail.midTheta) * (stand.innerRadiusX - 0.55),
                        stand.tier === 1 ? stand.baseElevationY + 1.4 : stand.baseElevationY - 0.4,
                        Math.sin(detail.midTheta) * (stand.innerRadiusX - 0.55) * spec.aspectZ,
                      ]}
                      rotationY={-detail.midTheta - Math.PI / 2}
                    />
                  )}

                  {/* Chinnaswamy stand fascia name signage */}
                  {spec.venueId === 'chinnaswamy' && stand.tier >= 2 && (
                    <StandFasciaSign
                      label={stand.shortLabel}
                      accentHex={stand.isPavilion ? '#DC2626' : '#F59E0B'}
                      width={stand.endAngleRad - stand.startAngleRad > 0.3 ? 24 : 16}
                      position={[
                        Math.cos(detail.midTheta) * (stand.innerRadiusX - 0.55),
                        stand.baseElevationY - 0.38,
                        Math.sin(detail.midTheta) * (stand.innerRadiusX - 0.55) * spec.aspectZ,
                      ]}
                      rotationY={-detail.midTheta - Math.PI / 2}
                    />
                  )}

                  {/* Chepauk stand fascia name signage */}
                  {spec.venueId === 'ma-chidambaram-chennai' && stand.tier >= 2 && (
                    <StandFasciaSign
                      label={stand.shortLabel}
                      accentHex={stand.isPavilion ? '#FACC15' : '#0284C7'}
                      width={stand.endAngleRad - stand.startAngleRad > 0.35 ? 24 : 18}
                      position={[
                        Math.cos(detail.midTheta) * (stand.innerRadiusX - 0.55),
                        stand.baseElevationY - 0.38,
                        Math.sin(detail.midTheta) * (stand.innerRadiusX - 0.55) * spec.aspectZ,
                      ]}
                      rotationY={-detail.midTheta - Math.PI / 2}
                    />
                  )}

                  {/* Arun Jaitley Stadium (Kotla) stand fascia name signage */}
                  {spec.venueId === 'arun-jaitley-delhi' && stand.tier >= 2 && (
                    <StandFasciaSign
                      label={stand.shortLabel}
                      accentHex={stand.isPavilion ? '#DC2626' : '#1D4ED8'}
                      width={stand.endAngleRad - stand.startAngleRad > 0.35 ? 24 : 18}
                      position={[
                        Math.cos(detail.midTheta) * (stand.innerRadiusX - 0.55),
                        stand.baseElevationY - 0.38,
                        Math.sin(detail.midTheta) * (stand.innerRadiusX - 0.55) * spec.aspectZ,
                      ]}
                      rotationY={-detail.midTheta - Math.PI / 2}
                    />
                  )}

                  {/* Uppal (Hyderabad) stand fascia name signage */}
                  {spec.venueId === 'rajiv-gandhi-hyderabad' && stand.tier >= 2 && (
                    <StandFasciaSign
                      label={stand.shortLabel}
                      accentHex={stand.isPavilion ? '#F59E0B' : '#F97316'}
                      width={stand.endAngleRad - stand.startAngleRad > 0.35 ? 26 : 18}
                      position={[
                        Math.cos(detail.midTheta) * (stand.innerRadiusX - 0.55),
                        stand.baseElevationY - 0.38,
                        Math.sin(detail.midTheta) * (stand.innerRadiusX - 0.55) * spec.aspectZ,
                      ]}
                      rotationY={-detail.midTheta - Math.PI / 2}
                    />
                  )}

                  {/* Ekana (Lucknow) stand fascia name signage */}
                  {spec.venueId === 'ekana-lucknow' && stand.tier >= 2 && (
                    <StandFasciaSign
                      label={stand.shortLabel}
                      accentHex={stand.isPavilion ? '#F97316' : '#0EA5E9'}
                      width={stand.endAngleRad - stand.startAngleRad > 0.35 ? 26 : 18}
                      position={[
                        Math.cos(detail.midTheta) * (stand.innerRadiusX - 0.55),
                        stand.baseElevationY - 0.38,
                        Math.sin(detail.midTheta) * (stand.innerRadiusX - 0.55) * spec.aspectZ,
                      ]}
                      rotationY={-detail.midTheta - Math.PI / 2}
                    />
                  )}

                  {/* MCA Pune stand fascia name signage */}
                  {spec.venueId === 'mca-pune' && stand.tier >= 2 && (
                    <StandFasciaSign
                      label={stand.shortLabel}
                      accentHex={stand.isPavilion ? '#EA580C' : '#334155'}
                      width={stand.endAngleRad - stand.startAngleRad > 0.35 ? 26 : 18}
                      position={[
                        Math.cos(detail.midTheta) * (stand.innerRadiusX - 0.55),
                        stand.baseElevationY - 0.38,
                        Math.sin(detail.midTheta) * (stand.innerRadiusX - 0.55) * spec.aspectZ,
                      ]}
                      rotationY={-detail.midTheta - Math.PI / 2}
                    />
                  )}

                  {/* Sawai Mansingh (Jaipur) stand fascia name signage */}
                  {spec.venueId === 'sawai-mansingh-jaipur' && stand.tier >= 2 && (
                    <StandFasciaSign
                      label={stand.shortLabel}
                      accentHex={stand.isPavilion ? '#EC4899' : '#1D4ED8'}
                      width={stand.endAngleRad - stand.startAngleRad > 0.35 ? 26 : 18}
                      position={[
                        Math.cos(detail.midTheta) * (stand.innerRadiusX - 0.55),
                        stand.baseElevationY - 0.38,
                        Math.sin(detail.midTheta) * (stand.innerRadiusX - 0.55) * spec.aspectZ,
                      ]}
                      rotationY={-detail.midTheta - Math.PI / 2}
                    />
                  )}

                  {/* Holkar Cricket Stadium (Indore) stand fascia name signage */}
                  {spec.venueId === 'holkar-indore' && stand.tier >= 2 && (
                    <StandFasciaSign
                      label={stand.shortLabel}
                      accentHex={stand.isPavilion ? '#DC2626' : '#1D4ED8'}
                      width={stand.endAngleRad - stand.startAngleRad > 0.35 ? 24 : 18}
                      position={[
                        Math.cos(detail.midTheta) * (stand.innerRadiusX - 0.55),
                        stand.baseElevationY - 0.38,
                        Math.sin(detail.midTheta) * (stand.innerRadiusX - 0.55) * spec.aspectZ,
                      ]}
                      rotationY={-detail.midTheta - Math.PI / 2}
                    />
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

          {/* Wankhede exterior architectural facade, Garware/MCA massing, canopy petals, anchored pylons & plinth */}
          {spec.venueId === 'wankhede' && (
            <>
              <WankhedeExteriorShell spec={spec} isNight={isNight} />
              <WankhedeCantileverCables spec={spec} />
            </>
          )}

          {/* Eden Gardens layered exterior facade, Dr. B.C. Roy Club House massing, portals & plinth */}
          {spec.venueId === 'eden-gardens' && (
            <EdenGardensExteriorShell spec={spec} isNight={isNight} />
          )}

          {/* M. Chinnaswamy stepped exterior facade, KSCA Pavilion, solar roof arc, portals & plinth */}
          {spec.venueId === 'chinnaswamy' && (
            <ChinnaswamyExteriorShell
              spec={spec}
              isNight={isNight}
              solarTexture={textures.solarPanelGrid ?? null}
            />
          )}

          {/* HPCA Dharamshala Himalayan/Tibetan pavilion, sloping crimson canopies, open north bank & portals */}
          {spec.venueId === 'hpca-dharamshala' && (
            <HpcaDharamshalaExteriorShell spec={spec} isNight={isNight} />
          )}

          {/* M. A. Chidambaram (Chepauk) Hopkins-style scalloped tensile membrane roof bays & Anna Pavilion */}
          {spec.venueId === 'ma-chidambaram-chennai' && (
            <ChepaukExteriorShell spec={spec} isNight={isNight} />
          )}

          {/* Arun Jaitley Stadium (Feroz Shah Kotla) steep 3-tier concrete bowl & Old Club House */}
          {spec.venueId === 'arun-jaitley-delhi' && (
            <ArunJaitleyExteriorShell spec={spec} isNight={isNight} />
          )}

          {/* Rajiv Gandhi International Stadium (Uppal, Hyderabad) swept wing canopies & VVS Laxman Pavilion */}
          {spec.venueId === 'rajiv-gandhi-hyderabad' && (
            <UppalExteriorShell spec={spec} isNight={isNight} />
          )}

          {/* Ekana Cricket Stadium (Lucknow) symmetrical halo canopy & South Pavilion */}
          {spec.venueId === 'ekana-lucknow' && (
            <EkanaExteriorShell spec={spec} isNight={isNight} />
          )}

          {/* MCA International Stadium (Gahunje, Pune) Sahyadri petal canopies & South Pavilion */}
          {spec.venueId === 'mca-pune' && (
            <McaPuneExteriorShell spec={spec} isNight={isNight} />
          )}

          {/* Sawai Mansingh Stadium (Jaipur) Pink City colonnade shell & RCA Pavilion */}
          {spec.venueId === 'sawai-mansingh-jaipur' && (
            <SmsJaipurExteriorShell spec={spec} isNight={isNight} />
          )}

          {/* Holkar Cricket Stadium (Indore) compact wing canopies & MPCA Pavilion */}
          {spec.venueId === 'holkar-indore' && (
            <HolkarIndoreExteriorShell spec={spec} isNight={isNight} />
          )}

          {/* Read-Only Reused NMS v2 Contoured Molded Chairs + 3-Tier Distance LOD */}
          <InstancedLodChairs
            catalog={seatCatalog}
            lodTier={lodTier}
            selectedSeatA={selectedSeatA}
            selectedSeatB={selectedSeatB}
            pickingEnabled={pickingEnabled}
            onSelectSeat={onSelectSeat}
          />

          {/* Floodlight Masts: Eden tapered lattice; Chinnaswamy tapered unipole + angled LED banks; 4-chord lattice for Wankhede/HPCA */}
          {towers.map((t) => {
            if (spec.venueId === 'eden-gardens') {
              return (
                <EdenTaperedFloodlightMast
                  key={`tower-${t.idx}`}
                  position={[t.x, 0, t.z]}
                  rotationY={-t.theta + Math.PI / 2}
                  height={geos.mastHeight}
                  isNight={isNight}
                />
              );
            }
            if (spec.venueId === 'chinnaswamy') {
              return (
                <ChinnaswamyFloodlightMast
                  key={`tower-${t.idx}`}
                  position={[t.x, 0, t.z]}
                  rotationY={-t.theta + Math.PI / 2}
                  height={geos.mastHeight}
                  isNight={isNight}
                />
              );
            }
            if (spec.venueId === 'hpca-dharamshala') {
              return (
                <HpcaFloodlightMast
                  key={`tower-${t.idx}`}
                  position={[t.x, 0, t.z]}
                  rotationY={-t.theta + Math.PI / 2}
                  height={geos.mastHeight}
                  isNight={isNight}
                />
              );
            }
            if (spec.venueId === 'ma-chidambaram-chennai') {
              return (
                <ChepaukFloodlightMast
                  key={`tower-${t.idx}`}
                  position={[t.x, 0, t.z]}
                  rotationY={-t.theta + Math.PI / 2}
                  height={geos.mastHeight}
                  isNight={isNight}
                />
              );
            }
            if (spec.venueId === 'arun-jaitley-delhi') {
              return (
                <ArunJaitleyFloodlightMast
                  key={`tower-${t.idx}`}
                  position={[t.x, 0, t.z]}
                  rotationY={-t.theta + Math.PI / 2}
                  height={geos.mastHeight}
                  isNight={isNight}
                />
              );
            }
            if (spec.venueId === 'rajiv-gandhi-hyderabad') {
              return (
                <UppalFloodlightMast
                  key={`tower-${t.idx}`}
                  position={[t.x, 0, t.z]}
                  rotationY={-t.theta + Math.PI / 2}
                  height={geos.mastHeight}
                  isNight={isNight}
                />
              );
            }
            if (spec.venueId === 'ekana-lucknow') {
              return (
                <EkanaFloodlightMast
                  key={`tower-${t.idx}`}
                  position={[t.x, 0, t.z]}
                  rotationY={-t.theta + Math.PI / 2}
                  height={geos.mastHeight}
                  isNight={isNight}
                />
              );
            }
            if (spec.venueId === 'mca-pune') {
              return (
                <McaPuneFloodlightMast
                  key={`tower-${t.idx}`}
                  position={[t.x, 0, t.z]}
                  rotationY={-t.theta + Math.PI / 2}
                  height={geos.mastHeight}
                  isNight={isNight}
                />
              );
            }
            if (spec.venueId === 'sawai-mansingh-jaipur') {
              // Offset radially outward (+8m) so all 4 masts clear canopy overhangs and scoreboard frames cleanly
              const clearRadius = maxOuter + 22;
              return (
                <SmsJaipurFloodlightMast
                  key={`tower-${t.idx}`}
                  position={[
                    Math.cos(t.theta) * clearRadius,
                    0,
                    Math.sin(t.theta) * clearRadius * spec.aspectZ,
                  ]}
                  rotationY={-t.theta + Math.PI / 2}
                  height={geos.mastHeight}
                  isNight={isNight}
                />
              );
            }
            if (spec.venueId === 'holkar-indore') {
              const clearRadius = maxOuter + 22;
              return (
                <HolkarIndoreFloodlightMast
                  key={`tower-${t.idx}`}
                  position={[
                    Math.cos(t.theta) * clearRadius,
                    0,
                    Math.sin(t.theta) * clearRadius * spec.aspectZ,
                  ]}
                  rotationY={-t.theta + Math.PI / 2}
                  height={geos.mastHeight}
                  isNight={isNight}
                />
              );
            }
            const isWankhede = spec.venueId === 'wankhede';
            return (
              <group
                key={`tower-${t.idx}`}
                position={[t.x, 0, t.z]}
                rotation={[0, -t.theta + Math.PI / 2, 0]}
              >
                <lineSegments geometry={geos.latticeMastGeo}>
                  <lineBasicMaterial color="#94A3B8" />
                </lineSegments>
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

          {/* 3-Band Parallax Snow-Capped Dhauladhar Himalayan Range — forested slopes rising directly behind red-roofed pavilion (-Z) */}
          {geos.dhauladharBands && (
            <group name="hpca-dhauladhar-parallax-range" rotation={[0, Math.PI, 0]}>
              <mesh
                geometry={geos.dhauladharBands.nearFoothills}
                scale={[0.84, 1.42, 0.72]}
                position={[0, -2, -8]}
              >
                <meshStandardMaterial vertexColors roughness={0.94} side={THREE.DoubleSide} />
              </mesh>
              <mesh
                geometry={geos.dhauladharBands.midRidges}
                scale={[0.76, 1.52, 0.66]}
                position={[0, -3, -12]}
              >
                <meshStandardMaterial
                  vertexColors
                  roughness={0.88}
                  side={THREE.DoubleSide}
                />
              </mesh>
              <mesh
                geometry={geos.dhauladharBands.farSnowPeaks}
                scale={[0.7, 1.58, 0.62]}
                position={[0, -4, -16]}
              >
                <meshStandardMaterial
                  vertexColors
                  roughness={0.8}
                  side={THREE.DoubleSide}
                  emissive={isNight ? '#93C5FD' : '#E2E8F0'}
                  emissiveIntensity={isNight ? 0.14 : 0.1}
                  fog={false}
                />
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
