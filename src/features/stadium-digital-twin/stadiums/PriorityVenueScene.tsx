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
          className="h-[70vh] min-h-[540px] w-full rounded-2xl border border-[#F43F5E]/40 bg-[#0B0E14] p-6 flex flex-col items-center justify-center text-center space-y-3"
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
}

function SmoothVenueCamera({
  goalRef,
  cameraRef,
  controlsRef,
}: {
  goalRef: MutableRefObject<CameraGoal>;
  cameraRef: MutableRefObject<THREE.PerspectiveCamera | null>;
  controlsRef: MutableRefObject<ComponentRef<typeof OrbitControls> | null>;
}) {
  const invalidate = useThree((s) => s.invalidate);
  useFrame((_, delta) => {
    const goal = goalRef.current;
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!goal.active || !cam || !ctrl) return;

    const alpha = Math.min(1, Math.max(0.08, delta * 5.6));
    cam.position.lerp(goal.position, alpha);
    ctrl.target.lerp(goal.target, alpha);
    if (Math.abs(cam.fov - goal.fov) > 0.05) {
      cam.fov = THREE.MathUtils.lerp(cam.fov, goal.fov, alpha);
      cam.updateProjectionMatrix();
    }
    ctrl.update();
    invalidate();

    if (
      cam.position.distanceTo(goal.position) < 0.05 &&
      ctrl.target.distanceTo(goal.target) < 0.05
    ) {
      cam.position.copy(goal.position);
      ctrl.target.copy(goal.target);
      cam.fov = goal.fov;
      cam.updateProjectionMatrix();
      ctrl.update();
      goal.active = false;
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

function InstancedSeatsMesh({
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

  const seatGeo = useMemo(() => new THREE.BoxGeometry(0.56, 0.58, 0.48), []);
  useEffect(() => () => seatGeo.dispose(), [seatGeo]);

  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    for (let i = 0; i < catalog.length; i++) {
      const seat = catalog[i];
      dummy.position.set(seat.worldPosition[0], seat.worldPosition[1] + 0.28, seat.worldPosition[2]);
      dummy.rotation.set(0, seat.rotY, 0);
      const isSelected =
        seat.seatId === selectedSeatA?.seatId || seat.seatId === selectedSeatB?.seatId;
      dummy.scale.setScalar(isSelected ? 1.45 : 1.0);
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
      args={[seatGeo, undefined, catalog.length]}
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
      <meshStandardMaterial roughness={0.52} metalness={0.08} />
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
  onSelectSeat,
  onResetScene,
}: PriorityVenueSceneProps) {
  const isNight = lightingMode === 'night';
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<ComponentRef<typeof OrbitControls> | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const goalRef = useRef<CameraGoal>({
    active: false,
    position: new THREE.Vector3(...activePreset.position),
    target: new THREE.Vector3(...activePreset.target),
    fov: activePreset.fov,
  });

  useEffect(() => {
    if (inSeatView && spectatorRig) {
      goalRef.current = {
        active: true,
        position: new THREE.Vector3(...spectatorRig.cameraPosition),
        target: new THREE.Vector3(...spectatorRig.lookTarget),
        fov: spectatorRig.fov,
      };
      return;
    }
    goalRef.current = {
      active: true,
      position: new THREE.Vector3(...activePreset.position),
      target: new THREE.Vector3(...activePreset.target),
      fov: activePreset.fov,
    };
  }, [activePreset, inSeatView, spectatorRig]);

  const geos = useMemo(() => {
    const fieldGeo = new THREE.CircleGeometry(1, 96);
    fieldGeo.rotateX(-Math.PI / 2);
    fieldGeo.scale(spec.fieldRadiusX, 1, spec.fieldRadiusZ);

    const ropePts: THREE.Vector3[] = [];
    for (let i = 0; i <= 96; i++) {
      const a = (i / 96) * Math.PI * 2;
      ropePts.push(
        new THREE.Vector3(
          Math.cos(a) * spec.boundaryRopeRadiusX,
          0.16,
          Math.sin(a) * spec.boundaryRopeRadiusZ,
        ),
      );
    }
    const ropeGeo = new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3(ropePts, true),
      96,
      0.22,
      8,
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
            innerRadiusX: s.innerRadiusX - 1.5,
            outerRadiusX: s.outerRadiusX + 3.2,
            aspectZ: spec.aspectZ,
            startAngleRad: s.startAngleRad - 0.02,
            endAngleRad: s.endAngleRad + 0.02,
            innerY:
              spec.roofStyle === 'tibetan_sloping'
                ? s.topElevationY + 2.6
                : s.topElevationY + 5.2,
            outerY:
              spec.roofStyle === 'tibetan_sloping'
                ? s.topElevationY + 7.4
                : s.topElevationY + 3.8,
            waveAmpY:
              spec.roofStyle === 'folded_teflon'
                ? 1.55
                : spec.roofStyle === 'tensile_solar'
                  ? 0.9
                  : 0.25,
            waveFreq: spec.roofStyle === 'folded_teflon' ? 10 : 5,
          })
        : null,
    }));

    const dhauladharGeo =
      spec.environmentStyle === 'himalayan_dhauladhar'
        ? buildDhauladharRangeGeometry(430, -14, 152)
        : null;

    return { fieldGeo, ropeGeo, standGeos, dhauladharGeo };
  }, [spec]);

  useEffect(() => {
    return () => {
      geos.fieldGeo.dispose();
      geos.ropeGeo.dispose();
      geos.standGeos.forEach((sg) => {
        sg.bowlGeo.dispose();
        sg.canopyGeo?.dispose();
      });
      geos.dhauladharGeo?.dispose();
    };
  }, [geos]);

  // Distinct floodlight mast placements per venue
  const towers = useMemo(() => {
    const count = spec.floodlightTowerCount;
    const baseRadius = Math.max(...spec.stands.map((s) => s.outerRadiusX)) + 11;
    const height =
      spec.floodlightStyle === 'tall_mast'
        ? 62
        : spec.floodlightStyle === 'angled_mast'
          ? 52
          : 44;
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

  // Perimeter trees ONLY for garden-city (Chinnaswamy / Cubbon Park) & Himalayan foothills (Dharamshala)
  const trees = useMemo(() => {
    if (
      spec.environmentStyle !== 'garden_city_trees' &&
      spec.environmentStyle !== 'himalayan_dhauladhar'
    ) {
      return [];
    }
    const baseR = Math.max(...spec.stands.map((s) => s.outerRadiusX)) + 26;
    const count = spec.environmentStyle === 'himalayan_dhauladhar' ? 38 : 30;
    return Array.from({ length: count }, (_, i) => {
      const a = (i / count) * Math.PI * 2;
      const rJitter = (i % 3) * 10;
      const h = spec.environmentStyle === 'himalayan_dhauladhar' ? 14 + (i % 4) * 3 : 10 + (i % 3) * 2.5;
      return {
        i,
        x: Math.cos(a) * (baseR + rJitter),
        z: Math.sin(a) * (baseR + rJitter) * spec.aspectZ,
        h,
      };
    });
  }, [spec]);

  const invalidationKey = `${spec.venueId}-${activePreset.id}-${lightingMode}-${inSeatView}-${selectedSeatA?.seatId ?? ''}-${selectedSeatB?.seatId ?? ''}`;

  return (
    <VenueSceneErrorBoundary onReset={onResetScene}>
      <div className="relative h-[70vh] min-h-[540px] w-full overflow-hidden rounded-2xl border border-white/10 bg-[#05080F]">
        <Canvas
          shadows
          frameloop="demand"
          dpr={[1, 1.75]}
          camera={{
            position: [...activePreset.position],
            fov: activePreset.fov,
            near: 0.35,
            far: 1500,
          }}
          gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping }}
          onCreated={({ camera }) => {
            cameraRef.current = camera as THREE.PerspectiveCamera;
          }}
        >
          <color attach="background" args={[isNight ? '#040811' : spec.skyDayTop]} />
          <fog attach="fog" args={[isNight ? '#070E1D' : spec.fogDayColor, 280, 920]} />

          <ambientLight intensity={isNight ? 0.25 : 0.78} />
          <directionalLight
            position={[160, 220, 120]}
            intensity={isNight ? 0.5 : 1.55}
            color={isNight ? '#93C5FD' : '#FFF7E8'}
            castShadow
            shadow-mapSize={[1024, 1024]}
            shadow-camera-left={-180}
            shadow-camera-right={180}
            shadow-camera-top={180}
            shadow-camera-bottom={-180}
          />
          <directionalLight position={[-140, 80, -140]} intensity={0.35} color="#BAE6FD" />

          <Environment resolution={128} frames={1}>
            <Lightformer
              form="ring"
              intensity={isNight ? 0.5 : 1.2}
              position={[0, 110, 0]}
              scale={150}
              rotation={[Math.PI / 2, 0, 0]}
              color="#E0F2FE"
            />
          </Environment>

          <DemandInvalidator trigger={invalidationKey} />
          <SmoothVenueCamera
            goalRef={goalRef}
            cameraRef={cameraRef}
            controlsRef={controlsRef}
          />

          <OrbitControls
            ref={controlsRef}
            makeDefault
            enableDamping
            dampingFactor={0.075}
            minDistance={inSeatView ? 0.04 : 8}
            maxDistance={inSeatView ? 0.35 : 540}
            maxPolarAngle={inSeatView ? Math.PI * 0.85 : Math.PI * 0.495}
            target={[...activePreset.target]}
            onStart={() => {
              goalRef.current.active = false;
              setIsDragging(true);
            }}
            onEnd={() => setIsDragging(false)}
          />

          {/* Ground plane */}
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.25, 0]} receiveShadow>
            <planeGeometry args={[1200, 1200]} />
            <meshStandardMaterial
              color={
                spec.environmentStyle === 'himalayan_dhauladhar'
                  ? isNight
                    ? '#0F221A'
                    : '#254C32'
                  : spec.environmentStyle === 'urban_coastal'
                    ? isNight
                      ? '#0B1726'
                      : '#1C2E3F'
                    : isNight
                      ? '#0B131B'
                      : '#1C2D26'
              }
              roughness={0.95}
            />
          </mesh>

          {/* Playing field oval */}
          <mesh geometry={geos.fieldGeo} receiveShadow position={[0, 0.02, 0]}>
            <meshStandardMaterial
              color={isNight ? '#286435' : spec.grassPrimaryColor}
              roughness={0.86}
            />
          </mesh>

          {/* Match boundary rope */}
          <mesh geometry={geos.ropeGeo}>
            <meshStandardMaterial
              color="#F8FAFC"
              emissive={isNight ? '#CBD5E1' : '#000000'}
              emissiveIntensity={isNight ? 0.25 : 0}
            />
          </mesh>

          {/* 22-yard cricket pitch strip & wooden stumps */}
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.05, 0]} receiveShadow>
            <planeGeometry args={[3.05, 22.56]} />
            <meshStandardMaterial color="#C8AE82" roughness={0.88} />
          </mesh>
          {[-10.06, 10.06].map((zEnd, eIdx) => (
            <group key={`wk-${eIdx}`} position={[0, 0.06, zEnd]}>
              <mesh rotation={[-Math.PI / 2, 0, 0]}>
                <planeGeometry args={[2.64, 0.07]} />
                <meshBasicMaterial color="#FFFFFF" />
              </mesh>
              {[-0.114, 0, 0.114].map((sx, sIdx) => (
                <mesh key={sIdx} position={[sx, 0.36, 0]}>
                  <cylinderGeometry args={[0.022, 0.022, 0.72, 6]} />
                  <meshStandardMaterial color="#E7D3AE" />
                </mesh>
              ))}
            </group>
          ))}

          {/* Stadium-Specific Terraced Stands, Pavilions, Roof Canopies & Solar Panels */}
          {geos.standGeos.map(({ stand, bowlGeo, canopyGeo }) => (
            <group key={stand.id}>
              <mesh geometry={bowlGeo} castShadow receiveShadow>
                <meshStandardMaterial
                  color={stand.isPavilion ? spec.exteriorColor : spec.concreteColor}
                  roughness={0.82}
                />
              </mesh>

              {canopyGeo && (
                <mesh geometry={canopyGeo} castShadow receiveShadow>
                  <meshStandardMaterial
                    color={
                      stand.hasSolarArray
                        ? '#172554'
                        : stand.isPavilion && spec.roofStyle === 'tibetan_sloping'
                          ? '#991B1B'
                          : spec.roofColor
                    }
                    roughness={stand.hasSolarArray ? 0.22 : 0.42}
                    metalness={stand.hasSolarArray ? 0.78 : 0.2}
                    side={THREE.DoubleSide}
                  />
                </mesh>
              )}
            </group>
          ))}

          {/* Shared GPU-Instanced Selectable Individual Seats (ESTIMATED_NON_BOOKABLE) */}
          <InstancedSeatsMesh
            catalog={seatCatalog}
            selectedSeatA={selectedSeatA}
            selectedSeatB={selectedSeatB}
            pickingEnabled={pickingEnabled}
            isDragging={isDragging}
            onSelectSeat={onSelectSeat}
          />

          {/* Stadium-Specific Floodlight Towers */}
          {towers.map((t) => (
            <group
              key={`tower-${t.idx}`}
              position={[t.x, 0, t.z]}
              rotation={[0, -t.theta + Math.PI / 2, 0]}
            >
              <mesh position={[0, t.height * 0.5, 0]} castShadow>
                <cylinderGeometry args={[0.75, 1.85, t.height, 8]} />
                <meshStandardMaterial color="#64748B" roughness={0.45} metalness={0.75} />
              </mesh>
              <mesh position={[0, t.height + 1.8, 0.8]}>
                <boxGeometry args={[10.5, 5.4, 1.2]} />
                <meshStandardMaterial
                  color="#F8FAFC"
                  emissive="#E0F2FE"
                  emissiveIntensity={isNight ? 3.2 : 0.15}
                  toneMapped={false}
                />
              </mesh>
            </group>
          ))}

          {/* Dhauladhar Snow-Capped Himalayan Backdrop — STRICTLY HPCA Dharamshala ONLY */}
          {geos.dhauladharGeo && (
            <mesh geometry={geos.dhauladharGeo}>
              <meshStandardMaterial
                vertexColors
                roughness={0.88}
                metalness={0.04}
                side={THREE.DoubleSide}
              />
            </mesh>
          )}

          {/* Garden-City Trees (Cubbon Park) / Himalayan Foothill Pines */}
          {trees.map((tr) => (
            <group key={`tree-${tr.i}`} position={[tr.x, 0, tr.z]}>
              <mesh position={[0, 2.5, 0]}>
                <cylinderGeometry args={[0.5, 0.7, 5, 6]} />
                <meshStandardMaterial color="#4A3728" roughness={0.95} />
              </mesh>
              <mesh position={[0, 5 + tr.h * 0.4, 0]}>
                {spec.environmentStyle === 'himalayan_dhauladhar' ? (
                  <coneGeometry args={[4.6, tr.h, 7]} />
                ) : (
                  <dodecahedronGeometry args={[5.8, 0]} />
                )}
                <meshStandardMaterial
                  color={spec.environmentStyle === 'himalayan_dhauladhar' ? '#1E4631' : '#266335'}
                  roughness={0.92}
                />
              </mesh>
            </group>
          ))}
        </Canvas>
      </div>
    </VenueSceneErrorBoundary>
  );
}

export const PriorityVenueScene = memo(PriorityVenueSceneComponent);
export default PriorityVenueScene;
