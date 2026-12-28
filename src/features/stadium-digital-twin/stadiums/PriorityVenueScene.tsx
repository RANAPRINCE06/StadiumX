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
import type { StadiumArchitecturalSpec } from '../registry/stadiumRegistryTypes';
import {
  buildCantileverCanopyArcGeometry,
  buildDhauladharRangeGeometry,
  buildTerracedStandArcGeometry,
} from '../geometry/multiStadiumGeometry';
import {
  buildInner30YardCircleGeometry,
  buildMoldedChairGeometry,
  createSkyDomeMaterial,
} from '../geometry/cinematicStadiumGeometry';
import { createCinematicStadiumTextures } from '../materials/cinematicTextures';
import {
  pickSharedSeatByInstanceId,
  type SharedSeatRecord,
} from '../seating/sharedSeatEngine';
import type { MultiStadiumCameraPreset } from '../camera/stadiumCameraPresets';
import type { StadiumSpectatorCameraRig } from '../seat-view/viewFromSeatEngine';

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
  isIntro?: boolean;
}

function SmoothVenueCamera({
  goalRef,
  cameraRef,
  controlsRef,
  onIntroFinished,
}: {
  goalRef: MutableRefObject<CameraGoal>;
  cameraRef: MutableRefObject<THREE.PerspectiveCamera | null>;
  controlsRef: MutableRefObject<ComponentRef<typeof OrbitControls> | null>;
  onIntroFinished?: () => void;
}) {
  const invalidate = useThree((s) => s.invalidate);
  useFrame((_, delta) => {
    const goal = goalRef.current;
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!goal.active || !cam || !ctrl) return;

    const speed = goal.isIntro ? 1.9 : 5.6;
    const alpha = Math.min(1, Math.max(0.03, delta * speed));
    cam.position.lerp(goal.position, alpha);
    ctrl.target.lerp(goal.target, alpha);
    if (Math.abs(cam.fov - goal.fov) > 0.05) {
      cam.fov = THREE.MathUtils.lerp(cam.fov, goal.fov, alpha);
      cam.updateProjectionMatrix();
    }
    ctrl.update();
    invalidate();

    if (
      cam.position.distanceTo(goal.position) < 0.08 &&
      ctrl.target.distanceTo(goal.target) < 0.08
    ) {
      cam.position.copy(goal.position);
      ctrl.target.copy(goal.target);
      cam.fov = goal.fov;
      cam.updateProjectionMatrix();
      ctrl.update();
      const wasIntro = Boolean(goal.isIntro);
      goal.active = false;
      goal.isIntro = false;
      if (wasIntro) onIntroFinished?.();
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
      <sphereGeometry args={[1250, 32, 20]} />
    </mesh>
  );
}

function InstancedMoldedSeats({
  catalog,
  selectedSeatA,
  selectedSeatB,
  pickingEnabled,
  isDragging,
  onSelectSeat,
}: {
  catalog: readonly SharedSeatRecord[];
  selectedSeatA: SharedSeatRecord | null;
  selectedSeatB: SharedSeatRecord | null;
  pickingEnabled: boolean;
  isDragging: boolean;
  onSelectSeat: (seat: SharedSeatRecord) => void;
}) {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const pointerDownPos = useRef<{ x: number; y: number } | null>(null);

  const chairGeo = useMemo(() => buildMoldedChairGeometry(), []);
  useEffect(() => () => chairGeo.dispose(), [chairGeo]);

  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    for (let i = 0; i < catalog.length; i++) {
      const seat = catalog[i];
      dummy.position.set(seat.worldPosition[0], seat.worldPosition[1], seat.worldPosition[2]);
      dummy.rotation.set(0, seat.rotY, 0);
      const isSelected =
        seat.seatId === selectedSeatA?.seatId || seat.seatId === selectedSeatB?.seatId;
      dummy.scale.setScalar(isSelected ? 1.48 : 1.04);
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
  }, [catalog, selectedSeatA, selectedSeatB]);

  useEffect(() => {
    return () => {
      if (typeof document !== 'undefined') {
        document.body.style.cursor = 'auto';
      }
    };
  }, []);

  const handlePointerDown = (e: ThreeEvent<PointerEvent>) => {
    pointerDownPos.current = { x: e.clientX, y: e.clientY };
  };

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    if (!pickingEnabled || isDragging) return;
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
    <instancedMesh
      ref={meshRef}
      args={[chairGeo, undefined, catalog.length]}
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
      <meshStandardMaterial roughness={0.44} metalness={0.08} />
    </instancedMesh>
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
  const [isDragging, setIsDragging] = useState(false);

  // Build stadium-specific procedural PBR textures (disposed on venue change/unmount)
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

  const goalRef = useRef<CameraGoal>({
    active: introActive,
    isIntro: introActive,
    position: new THREE.Vector3(...activePreset.position),
    target: new THREE.Vector3(...activePreset.target),
    fov: activePreset.fov,
  });

  useEffect(() => {
    if (inSeatView && spectatorRig) {
      goalRef.current = {
        active: true,
        isIntro: false,
        position: new THREE.Vector3(...spectatorRig.cameraPosition),
        target: new THREE.Vector3(...spectatorRig.lookTarget),
        fov: spectatorRig.fov,
      };
      return;
    }
    goalRef.current = {
      active: true,
      isIntro: introActive,
      position: new THREE.Vector3(...activePreset.position),
      target: new THREE.Vector3(...activePreset.target),
      fov: activePreset.fov,
    };
  }, [activePreset, inSeatView, introActive, spectatorRig]);

  const geos = useMemo(() => {
    const fieldGeo = new THREE.CircleGeometry(1, 96);
    fieldGeo.rotateX(-Math.PI / 2);
    fieldGeo.scale(spec.fieldRadiusX, 1, spec.fieldRadiusZ);

    const innerCircleGeo = buildInner30YardCircleGeometry(20.12);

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
    const ropeGeo = new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3(ropePts, true),
      96,
      0.22,
      8,
      true,
    );
    const ledGeo = new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3(ledPts, true),
      96,
      0.52,
      6,
      true,
    );

    const standGeos = spec.stands.map((s) => ({
      stand: s,
      bowlGeo: buildTerracedStandArcGeometry({
        innerRadiusX: s.innerRadiusX,
        outerRadiusX: s.outerRadiusX,
        aspectZ: spec.aspectZ,
        startAngleRad: s.startAngleRad,
        endAngleRad: s.endAngleRad,
        baseY: s.baseElevationY,
        topY: s.topElevationY,
        steps: Math.max(6, Math.min(14, s.rows)),
      }),
      canopyGeo: s.hasRoofOverhang
        ? buildCantileverCanopyArcGeometry({
            innerRadiusX: s.innerRadiusX - 2.0,
            outerRadiusX: s.outerRadiusX + 3.8,
            aspectZ: spec.aspectZ,
            startAngleRad: s.startAngleRad - 0.025,
            endAngleRad: s.endAngleRad + 0.025,
            innerY:
              spec.roofStyle === 'tibetan_sloping'
                ? s.topElevationY + 2.4
                : s.topElevationY + 5.8,
            outerY:
              spec.roofStyle === 'tibetan_sloping'
                ? s.topElevationY + 8.0
                : s.topElevationY + 4.1,
            waveAmpY:
              spec.roofStyle === 'folded_teflon'
                ? 1.75
                : spec.roofStyle === 'tensile_solar'
                  ? 0.95
                  : 0.25,
            waveFreq: spec.roofStyle === 'folded_teflon' ? 10 : 5,
          })
        : null,
    }));

    const dhauladharGeo =
      spec.environmentStyle === 'himalayan_dhauladhar'
        ? buildDhauladharRangeGeometry(430, -14, 158)
        : null;

    return { fieldGeo, innerCircleGeo, ropeGeo, ledGeo, standGeos, dhauladharGeo };
  }, [spec]);

  useEffect(() => {
    return () => {
      geos.fieldGeo.dispose();
      geos.innerCircleGeo.dispose();
      geos.ropeGeo.dispose();
      geos.ledGeo.dispose();
      geos.standGeos.forEach((sg) => {
        sg.bowlGeo.dispose();
        sg.canopyGeo?.dispose();
      });
      geos.dhauladharGeo?.dispose();
    };
  }, [geos]);

  // Distinct structural columns, vomitory portals, and roof steel struts per stand
  const standDetails = useMemo(() => {
    return spec.stands.map((s) => {
      const sweep = s.endAngleRad - s.startAngleRad;
      const colCount = Math.max(4, Math.round((sweep / Math.PI) * 10));
      const columns = Array.from({ length: colCount }, (_, idx) => {
        const theta = s.startAngleRad + (idx / Math.max(1, colCount - 1)) * sweep;
        return {
          theta,
          x: Math.cos(theta) * (s.outerRadiusX + 1.4),
          z: Math.sin(theta) * (s.outerRadiusX + 1.4) * spec.aspectZ,
          h: s.topElevationY + (s.hasRoofOverhang ? 4.4 : 0.8),
        };
      });
      const midTheta = (s.startAngleRad + s.endAngleRad) * 0.5;
      const vomCount = sweep > 0.75 ? 3 : 2;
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
      return { standId: s.id, columns, vomitories, midTheta, stand: s };
    });
  }, [spec]);

  // Floodlight towers
  const towers = useMemo(() => {
    const count = spec.floodlightTowerCount;
    const baseRadius = Math.max(...spec.stands.map((s) => s.outerRadiusX)) + 13;
    const height =
      spec.floodlightStyle === 'tall_mast'
        ? 66
        : spec.floodlightStyle === 'angled_mast'
          ? 54
          : 46;
    return Array.from({ length: count }, (_, idx) => {
      const theta = (idx / count) * Math.PI * 2 + Math.PI / count;
      return {
        idx,
        x: Math.cos(theta) * baseRadius,
        z: Math.sin(theta) * baseRadius * spec.aspectZ,
        theta,
        height,
      };
    });
  }, [spec]);

  // Distinct surrounding context elements (reference-appropriate ONLY)
  const trees = useMemo(() => {
    if (
      spec.environmentStyle !== 'garden_city_trees' &&
      spec.environmentStyle !== 'himalayan_dhauladhar' &&
      spec.environmentStyle !== 'historic_park'
    ) {
      return [];
    }
    const baseR = Math.max(...spec.stands.map((s) => s.outerRadiusX)) + 28;
    const count =
      spec.environmentStyle === 'himalayan_dhauladhar'
        ? 44
        : spec.environmentStyle === 'garden_city_trees'
          ? 38
          : 26;
    return Array.from({ length: count }, (_, i) => {
      const a = (i / count) * Math.PI * 2;
      const rJitter = (i % 3) * 11;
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
  }, [spec]);

  // Stylized contextual urban massing strictly for Wankhede Mumbai (coastal compact urban plot)
  const coastalUrbanBlocks = useMemo(() => {
    if (spec.environmentStyle !== 'urban_coastal') return [];
    const baseR = Math.max(...spec.stands.map((s) => s.outerRadiusX)) + 44;
    return Array.from({ length: 16 }, (_, i) => {
      const a = -0.35 + (i / 15) * Math.PI * 1.15; // East/North urban skyline side; leave Arabian Sea horizon open!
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
  }, [spec]);

  const invalidationKey = `${spec.venueId}-${activePreset.id}-${lightingMode}-${inSeatView}-${introActive}-${selectedSeatA?.seatId ?? ''}-${selectedSeatB?.seatId ?? ''}`;
  const scoreboardRadius = Math.max(...spec.stands.map((s) => s.outerRadiusX)) - 12;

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
            far: 1800,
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
          <fog attach="fog" args={[isNight ? '#0B1528' : '#BBD4EA', 320, 1180]} />

          {/* Physically believable Day / Night lighting rig */}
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
            shadow-camera-left={-190}
            shadow-camera-right={190}
            shadow-camera-top={190}
            shadow-camera-bottom={-190}
            shadow-bias={-0.0004}
          />
          {isNight && (
            <pointLight position={[0, 58, 0]} intensity={3.2} distance={340} decay={1.2} color="#EAF4FF" />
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
          <SmoothVenueCamera
            goalRef={goalRef}
            cameraRef={cameraRef}
            controlsRef={controlsRef}
            onIntroFinished={onIntroFinished}
          />

          <OrbitControls
            ref={controlsRef}
            makeDefault
            enableDamping
            dampingFactor={0.075}
            minDistance={inSeatView ? 0.04 : 8}
            maxDistance={inSeatView ? 0.35 : 540}
            maxPolarAngle={inSeatView ? Math.PI * 0.85 : Math.PI * 0.488}
            target={[...activePreset.target]}
            onStart={() => {
              goalRef.current.active = false;
              goalRef.current.isIntro = false;
              setIsDragging(true);
              onUserInteract?.();
            }}
            onEnd={() => setIsDragging(false)}
          />

          {/* Ground terrain plane */}
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.25, 0]} receiveShadow>
            <planeGeometry args={[1800, 1800]} />
            <meshStandardMaterial
              color={
                spec.environmentStyle === 'himalayan_dhauladhar'
                  ? isNight
                    ? '#0D1E16'
                    : '#264F34'
                  : spec.environmentStyle === 'urban_coastal'
                    ? isNight
                      ? '#081320'
                      : '#22313F'
                    : isNight
                      ? '#091219'
                      : '#1F3128'
              }
              roughness={0.95}
            />
          </mesh>

          {/* Subtle Arabian Sea coastal horizon shimmer strictly for Wankhede Mumbai */}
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

          {/* Match boundary rope */}
          <mesh geometry={geos.ropeGeo}>
            <meshStandardMaterial
              color="#FFFFFF"
              emissive={isNight ? '#CBD5E1' : '#000000'}
              emissiveIntensity={isNight ? 0.25 : 0}
              roughness={0.4}
            />
          </mesh>

          {/* Pitch-side LED advertising ribbon */}
          <mesh geometry={geos.ledGeo}>
            <meshStandardMaterial
              map={textures.ledRibbon ?? undefined}
              color={isNight ? '#FFFFFF' : '#CBD5E1'}
              emissive={spec.accentColor}
              emissiveIntensity={isNight ? 0.95 : 0.25}
              roughness={0.3}
            />
          </mesh>

          {/* Rolled clay 22-yard cricket pitch strip with creases */}
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.05, 0]} receiveShadow>
            <planeGeometry args={[3.15, 22.56]} />
            <meshStandardMaterial
              map={textures.pitchClay ?? undefined}
              color={isNight ? '#E8DEC9' : '#FFFFFF'}
              roughness={0.9}
            />
          </mesh>

          {/* 3D wickets & bails at both ends */}
          {[-10.06, 10.06].map((zEnd, eIdx) => (
            <group key={`wk-${eIdx}`} position={[0, 0.05, zEnd]}>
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
          ))}

          {/* North & South dual-post white sightscreens behind bowler's arms */}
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

          {/* Twin Team Dugouts behind boundary rope near Main Pavilion */}
          {[-14, 14].map((dx, dIdx) => (
            <group
              key={`dugout-${dIdx}`}
              position={[dx, 0.02, -spec.boundaryRopeRadiusZ - 4.2]}
            >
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

          {/* Giant Stadium LED Scoreboard */}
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

          {/* Stadium-Specific Terraced Stands, Textured Canopies, Columns, Vomitories & Roof Struts */}
          {geos.standGeos.map(({ stand, bowlGeo, canopyGeo }, idx) => {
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

                {/* Structural exterior concrete columns & inclined roof cantilever back-stay struts */}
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
                          Math.cos(col.theta) * (stand.outerRadiusX - 3.6),
                          stand.topElevationY + 4.2,
                          Math.sin(col.theta) * (stand.outerRadiusX - 3.6) * spec.aspectZ,
                        ]}
                        rotation={[0.38, -col.theta + Math.PI / 2, 0]}
                      >
                        <boxGeometry args={[0.45, 0.45, 11.8]} />
                        <meshStandardMaterial color="#475569" roughness={0.36} metalness={0.82} />
                      </mesh>
                    )}
                  </group>
                ))}

                {/* Tier-front parapet safety railing (omitted on Dharamshala lower tier for zero-fence authenticity) */}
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
                          64,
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

                {/* Dark vomitory spectator access tunnels */}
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

                {/* Textured Roof Canopy */}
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
                      color={
                        stand.hasSolarArray
                          ? '#FFFFFF'
                          : isCrimsonRoof
                            ? '#FFFFFF'
                            : spec.roofColor
                      }
                      roughness={stand.hasSolarArray ? 0.22 : isCrimsonRoof ? 0.48 : 0.36}
                      metalness={stand.hasSolarArray ? 0.78 : isCrimsonRoof ? 0.35 : 0.14}
                      side={THREE.DoubleSide}
                    />
                  </mesh>
                )}

                {/* Iconic Eden Gardens Dr. B.C. Roy Club House fascia & arched hospitality glazing */}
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

                {/* Wankhede coastal pergola trim (Mahimtura / RTF 8.65m + 5m pergola reference) */}
                {spec.venueId === 'wankhede' && stand.hasRoofOverhang && (
                  <mesh
                    position={[
                      Math.cos(detail.midTheta) * (stand.outerRadiusX + 3.8),
                      stand.topElevationY + 3.9,
                      Math.sin(detail.midTheta) * (stand.outerRadiusX + 3.8) * spec.aspectZ,
                    ]}
                    rotation={[0, -detail.midTheta + Math.PI / 2, 0]}
                  >
                    <boxGeometry args={[24, 0.55, 2.8]} />
                    <meshStandardMaterial color="#E2E8F0" roughness={0.4} metalness={0.62} />
                  </mesh>
                )}

                {/* HPCA Dharamshala white Tibetan/Himachali roof fascia eaves trim */}
                {spec.venueId === 'hpca-dharamshala' && stand.hasRoofOverhang && (
                  <mesh
                    position={[
                      Math.cos(detail.midTheta) * (stand.innerRadiusX - 1.6),
                      stand.topElevationY + 2.35,
                      Math.sin(detail.midTheta) * (stand.innerRadiusX - 1.6) * spec.aspectZ,
                    ]}
                    rotation={[0, -detail.midTheta + Math.PI / 2, 0]}
                  >
                    <boxGeometry args={[26, 0.65, 0.7]} />
                    <meshStandardMaterial color="#F8FAFC" roughness={0.55} />
                  </mesh>
                )}

                {/* Chinnaswamy 400 kW solar PV array anodized frame trim */}
                {stand.hasSolarArray && (
                  <mesh
                    position={[
                      Math.cos(detail.midTheta) * (stand.outerRadiusX + 3.6),
                      stand.topElevationY + 4.1,
                      Math.sin(detail.midTheta) * (stand.outerRadiusX + 3.6) * spec.aspectZ,
                    ]}
                    rotation={[0, -detail.midTheta + Math.PI / 2, 0]}
                  >
                    <boxGeometry args={[32, 0.6, 0.8]} />
                    <meshStandardMaterial color="#334155" roughness={0.3} metalness={0.85} />
                  </mesh>
                )}
              </group>
            );
          })}

          {/* Ergonomic Molded GPU-Instanced Spectator Chairs (ESTIMATED_NON_BOOKABLE) */}
          <InstancedMoldedSeats
            catalog={seatCatalog}
            selectedSeatA={selectedSeatA}
            selectedSeatB={selectedSeatB}
            pickingEnabled={pickingEnabled}
            isDragging={isDragging}
            onSelectSeat={onSelectSeat}
          />

          {/* Stadium Floodlight Masts + Subtle Controlled Night Light Cones */}
          {towers.map((t) => (
            <group
              key={`tower-${t.idx}`}
              position={[t.x, 0, t.z]}
              rotation={[0, -t.theta + Math.PI / 2, 0]}
            >
              <mesh position={[0, t.height * 0.5, 0]} castShadow>
                <cylinderGeometry args={[0.72, 1.95, t.height, 8]} />
                <meshStandardMaterial color="#64748B" roughness={0.4} metalness={0.8} />
              </mesh>
              <mesh position={[0, t.height + 2.0, 0.9]}>
                <boxGeometry args={[12.5, 6.2, 1.4]} />
                <meshStandardMaterial
                  color="#F8FAFC"
                  emissive="#E0F2FE"
                  emissiveIntensity={isNight ? 3.2 : 0.14}
                  toneMapped={false}
                />
              </mesh>
              {isNight && (
                <mesh position={[0, t.height * 0.52, -26]} rotation={[0.92, 0, 0]}>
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
          ))}

          {/* Dhauladhar Snow-Capped Himalayan Range — STRICTLY HPCA Dharamshala ONLY */}
          {geos.dhauladharGeo && (
            <mesh geometry={geos.dhauladharGeo}>
              <meshStandardMaterial
                vertexColors
                roughness={0.9}
                metalness={0.03}
                side={THREE.DoubleSide}
              />
            </mesh>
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
