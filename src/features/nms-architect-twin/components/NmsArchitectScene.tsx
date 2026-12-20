import {
  Component,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
  type MutableRefObject,
  type ReactNode,
} from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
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
import { CricketGround } from './CricketGround';
import { SeatingBowl } from './SeatingBowl';
import { RoofAndFacade } from './RoofAndFacade';
import { InteriorConcourse } from './InteriorConcourse';
import { PodiumAndCampus } from './PodiumAndCampus';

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
}

function SmoothCameraController({
  transitionRef,
  cameraRef,
  controlsRef,
}: {
  transitionRef: MutableRefObject<CameraTransitionState>;
  cameraRef: MutableRefObject<THREE.PerspectiveCamera | null>;
  controlsRef: MutableRefObject<ComponentRef<typeof OrbitControls> | null>;
}) {
  useFrame((_, delta) => {
    const state = transitionRef.current;
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!state.active || !cam || !ctrl) return;

    const alpha = Math.min(1, Math.max(0.06, delta * 5.5));
    cam.position.lerp(state.position, alpha);
    ctrl.target.lerp(state.target, alpha);
    ctrl.update();

    if (
      cam.position.distanceTo(state.position) < 0.08 &&
      ctrl.target.distanceTo(state.target) < 0.08
    ) {
      cam.position.copy(state.position);
      ctrl.target.copy(state.target);
      ctrl.update();
      state.active = false;
    }
  });

  return null;
}

function LodMonitor({
  lodMode,
  onTierChange,
}: {
  lodMode: NmsLodMode;
  onTierChange: (tier: NmsLodTier) => void;
}) {
  const lastTierRef = useRef<NmsLodTier>(2);

  useFrame(({ camera }) => {
    if (lodMode !== 'auto') return;
    const dist = camera.position.length();
    const nextTier = resolveLodFromDistance(dist, lastTierRef.current);
    if (nextTier !== lastTierRef.current) {
      lastTierRef.current = nextTier;
      onTierChange(nextTier);
    }
  });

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
  lightingMode: NmsLightingPresetId;
  lodMode?: NmsLodMode;
  onResolvedLodChange?: (tier: NmsLodTier) => void;
  layers: NmsLayerVisibility;
  selectedZoneId: NmsArchitecturalZoneId | null;
  selectedSectorId?: string | null;
  onSelectZone: (zone: NmsArchitecturalZoneId) => void;
  heightClassName?: string;
}

export default function NmsArchitectScene({
  cameraPresetId,
  cameraToken,
  customCameraFocus = null,
  lightingMode,
  lodMode = 'auto',
  onResolvedLodChange,
  layers,
  selectedZoneId,
  selectedSectorId = null,
  onSelectZone,
  heightClassName = 'h-[560px] lg:h-[640px]',
}: NmsArchitectSceneProps) {
  const [contextLostMessage, setContextLostMessage] = useState<string | null>(null);
  const [canvasKey, setCanvasKey] = useState(0);

  const activePreset = useMemo(
    () =>
      NMS_CAMERA_PRESETS.find((p) => p.id === cameraPresetId) ?? NMS_CAMERA_PRESETS[0],
    [cameraPresetId],
  );

  const desiredCamera = customCameraFocus ?? {
    position: activePreset.position,
    target: activePreset.target,
  };

  const [autoLodTier, setAutoLodTier] = useState<NmsLodTier>(() => {
    const [x, y, z] = desiredCamera.position;
    return resolveLodFromDistance(Math.hypot(x, y, z));
  });

  const effectiveLod: NmsLodTier = lodMode === 'auto' ? autoLodTier : lodMode;

  useEffect(() => {
    onResolvedLodChange?.(effectiveLod);
  }, [effectiveLod, onResolvedLodChange]);

  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<ComponentRef<typeof OrbitControls> | null>(null);

  const transitionRef = useRef<CameraTransitionState>({
    active: false,
    position: new THREE.Vector3(...desiredCamera.position),
    target: new THREE.Vector3(...desiredCamera.target),
  });

  const textures = useMemo(() => createNmsProceduralTextures(), []);

  useEffect(() => {
    return () => {
      textures.dispose();
    };
  }, [textures]);

  useEffect(() => {
    transitionRef.current = {
      active: true,
      position: new THREE.Vector3(...desiredCamera.position),
      target: new THREE.Vector3(...desiredCamera.target),
    };
  }, [desiredCamera.position, desiredCamera.target, cameraToken]);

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
          shadows
          dpr={[1, 2]}
          camera={{
            position: [...activePreset.position],
            fov: activePreset.fov,
            near: 0.5,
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
            shadow-mapSize-width={2048}
            shadow-mapSize-height={2048}
            shadow-camera-near={30}
            shadow-camera-far={820}
            shadow-camera-left={-260}
            shadow-camera-right={260}
            shadow-camera-top={260}
            shadow-camera-bottom={-260}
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
            textures={textures}
            selectedZoneId={selectedZoneId}
            selectedSectorId={selectedSectorId}
            onSelectZone={onSelectZone}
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

          <LodMonitor lodMode={lodMode} onTierChange={setAutoLodTier} />

          <SmoothCameraController
            transitionRef={transitionRef}
            cameraRef={cameraRef}
            controlsRef={controlsRef}
          />

          <OrbitControls
            ref={controlsRef}
            makeDefault
            enableDamping
            dampingFactor={0.07}
            enablePan
            enableZoom
            minDistance={activePreset.minDistance}
            maxDistance={activePreset.maxDistance}
            maxPolarAngle={Math.PI * 0.495}
            onStart={() => {
              transitionRef.current.active = false;
            }}
          />
        </Canvas>
      </div>
    </SceneErrorBoundary>
  );
}
