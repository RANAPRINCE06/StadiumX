import {
  Component,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
  type KeyboardEvent,
  type MutableRefObject,
  type ReactNode,
} from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { computeDirectionalCameraPreset } from '../utils/digitalTwinCoordinates';
import {
  computeSeatPerspectiveCameraPreset,
  computeSectorFocusCameraPreset,
  extractVisualSeatSelection,
} from '../utils/seatExplorationUtils';
import { useDigitalTwinModel } from '../hooks/useDigitalTwinModel';
import type {
  DigitalTwinCameraPreset,
  DigitalTwinCameraPresetId,
  DigitalTwinLoadError,
  DigitalTwinSpatialOverlayItem,
} from '../types/digitalTwin';
import type {
  SeatCameraFocusMode,
  SelectedSeatTarget,
  VisualSeatSelection,
} from '../types/seatExploration';
import { DigitalTwinErrorState } from './DigitalTwinErrorState';
import { DigitalTwinLoadingState } from './DigitalTwinLoadingState';
import { DigitalTwinModel } from './DigitalTwinModel';
import { DigitalTwinOverlayMarkers } from './DigitalTwinOverlayMarkers';
import { DigitalTwinToolbar } from './DigitalTwinToolbar';
import type { DigitalTwinLayerVisibility } from '../models/nmsEstimatedReference';

interface CanvasErrorBoundaryProps {
  onReset?: () => void;
  onSwitchTo2D?: () => void;
  children: ReactNode;
}

interface CanvasErrorBoundaryState {
  error: DigitalTwinLoadError | null;
}

class CanvasErrorBoundary extends Component<
  CanvasErrorBoundaryProps,
  CanvasErrorBoundaryState
> {
  state: CanvasErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): CanvasErrorBoundaryState {
    return {
      error: {
        code: 'WEBGL_UNAVAILABLE',
        message: error.message || 'Unable to initialize 3D WebGL scene.',
      },
    };
  }

  render() {
    if (this.state.error) {
      return (
        <DigitalTwinErrorState
          error={this.state.error}
          onRetry={() => {
            this.setState({ error: null });
            this.props.onReset?.();
          }}
          onSwitchTo2D={this.props.onSwitchTo2D}
        />
      );
    }
    return this.props.children;
  }
}

interface CameraTransitionState {
  active: boolean;
  targetPosition: THREE.Vector3;
  targetLookAt: THREE.Vector3;
}

function SmoothCameraRig({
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
    if (!state.active || !cam || !ctrl) {
      return;
    }

    const alpha = Math.min(1, Math.max(0.08, delta * 7));
    cam.position.lerp(state.targetPosition, alpha);
    ctrl.target.lerp(state.targetLookAt, alpha);
    ctrl.update();

    if (
      cam.position.distanceTo(state.targetPosition) < 0.05 &&
      ctrl.target.distanceTo(state.targetLookAt) < 0.05
    ) {
      cam.position.copy(state.targetPosition);
      ctrl.target.copy(state.targetLookAt);
      ctrl.update();
      state.active = false;
    }
  });

  return null;
}

export interface DigitalTwinCanvasProps {
  assetUrl: string;
  stadiumName: string;
  stadiumCode: string;
  expectedChecksumSha256?: string | null;
  requiresAuth?: boolean;
  overlayMarkers?: readonly DigitalTwinSpatialOverlayItem[];
  selectedOverlayId?: string | null;
  onSelectOverlay?: (overlayId: string) => void;
  layerVisibility?: DigitalTwinLayerVisibility;
  selectedBlockName?: string | null;
  onSelectBlock?: (meshName: string | null) => void;
  selectedSeatTarget?: SelectedSeatTarget | null;
  selectedSeat?: VisualSeatSelection | null;
  cameraFocusMode?: SeatCameraFocusMode;
  cameraFocusToken?: number;
  onSelectSeatFromScene?: (seat: VisualSeatSelection) => void;
  onSceneLoaded?: (scene: THREE.Group | null) => void;
  onClearCameraFocus?: () => void;
  onExitSeatPerspective?: () => void;
  onReturnToOverview?: () => void;
  onSwitchTo2D?: () => void;
}

export default function DigitalTwinCanvas({
  assetUrl,
  stadiumName,
  stadiumCode,
  expectedChecksumSha256 = null,
  requiresAuth = false,
  overlayMarkers = [],
  selectedOverlayId = null,
  onSelectOverlay,
  layerVisibility,
  selectedBlockName = null,
  onSelectBlock,
  selectedSeatTarget = null,
  selectedSeat = null,
  cameraFocusMode = 'overview',
  cameraFocusToken = 0,
  onSelectSeatFromScene,
  onSceneLoaded,
  onClearCameraFocus,
  onExitSeatPerspective,
  onReturnToOverview,
  onSwitchTo2D,
}: DigitalTwinCanvasProps) {
  const [reloadToken, setReloadToken] = useState(0);
  const [showReferenceAxes, setShowReferenceAxes] = useState(true);
  const [showModel, setShowModel] = useState(true);
  const [wireframe, setWireframe] = useState(false);
  const [lightingMode, setLightingMode] = useState<'daylight' | 'evening'>('daylight');
  const [activePreset, setActivePreset] =
    useState<DigitalTwinCameraPresetId>('isometric');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [contextLostError, setContextLostError] =
    useState<DigitalTwinLoadError | null>(null);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<ComponentRef<typeof OrbitControls> | null>(null);
  const transitionRef = useRef<CameraTransitionState>({
    active: false,
    targetPosition: new THREE.Vector3(120, 85, 160),
    targetLookAt: new THREE.Vector3(0, 0, 0),
  });

  const { phase, scene, bounds, error } = useDigitalTwinModel({
    assetUrl,
    enabled: Boolean(assetUrl),
    expectedChecksumSha256,
    requiresAuth,
    reloadToken,
  });

  const cameraPreset = useMemo(() => {
    if (cameraFocusMode === 'seat' && selectedSeat) {
      return computeSeatPerspectiveCameraPreset(selectedSeat, bounds);
    }
    if (cameraFocusMode === 'sector' && selectedBlockName) {
      return computeSectorFocusCameraPreset(selectedBlockName, bounds);
    }
    return computeDirectionalCameraPreset(activePreset, bounds);
  }, [activePreset, bounds, cameraFocusMode, selectedBlockName, selectedSeat]);

  const startTransition = useCallback(
    (preset: DigitalTwinCameraPreset, immediate = false) => {
      const cam = cameraRef.current;
      const ctrl = controlsRef.current;
      if (!cam || !ctrl) {
        return;
      }
      cam.near = preset.near;
      cam.far = preset.far;
      cam.updateProjectionMatrix();
      ctrl.minDistance = preset.minDistance;
      ctrl.maxDistance = preset.maxDistance;

      if (immediate) {
        transitionRef.current.active = false;
        cam.position.set(...preset.position);
        ctrl.target.set(...preset.target);
        ctrl.update();
        return;
      }

      transitionRef.current.targetPosition.set(...preset.position);
      transitionRef.current.targetLookAt.set(...preset.target);
      transitionRef.current.active = true;
    },
    [],
  );

  useEffect(() => {
    if (phase === 'ready') {
      const fit = computeDirectionalCameraPreset('isometric', bounds);
      startTransition(fit, true);
    }
  }, [phase, bounds, startTransition]);

  useEffect(() => {
    if (phase === 'ready') {
      onSceneLoaded?.(scene ?? null);
    } else {
      onSceneLoaded?.(null);
    }
  }, [phase, scene, onSceneLoaded]);

  useEffect(() => {
    if (phase !== 'ready' || cameraFocusToken <= 0) {
      return;
    }
    if (cameraFocusMode === 'seat' && selectedSeat) {
      startTransition(computeSeatPerspectiveCameraPreset(selectedSeat, bounds), false);
    } else if (cameraFocusMode === 'sector' && selectedBlockName) {
      startTransition(computeSectorFocusCameraPreset(selectedBlockName, bounds), false);
    } else if (cameraFocusMode === 'overview') {
      setActivePreset('isometric');
      startTransition(computeDirectionalCameraPreset('isometric', bounds), false);
    }
  }, [
    phase,
    cameraFocusToken,
    cameraFocusMode,
    selectedSeat,
    selectedBlockName,
    bounds,
    startTransition,
  ]);

  useEffect(() => {
    if (typeof document === 'undefined') {
      return;
    }
    const handleFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', handleFsChange);
    };
  }, []);

  const handleSelectPreset = useCallback(
    (presetId: DigitalTwinCameraPresetId) => {
      onClearCameraFocus?.();
      setActivePreset(presetId);
      const next = computeDirectionalCameraPreset(presetId, bounds);
      startTransition(next, false);
    },
    [bounds, onClearCameraFocus, startTransition],
  );

  const handleResetOrFit = useCallback(() => {
    setActivePreset('isometric');
    onReturnToOverview?.();
    const fit = computeDirectionalCameraPreset('isometric', bounds);
    startTransition(fit, false);
  }, [bounds, onReturnToOverview, startTransition]);

  const handleZoom = useCallback(
    (factor: number) => {
      const cam = cameraRef.current;
      const ctrl = controlsRef.current;
      if (!cam || !ctrl) {
        return;
      }
      transitionRef.current.active = false;
      const offset = cam.position.clone().sub(ctrl.target);
      if (offset.lengthSq() === 0) {
        offset.set(1, 1, 1);
      }
      const nextLength = THREE.MathUtils.clamp(
        offset.length() * factor,
        cameraPreset.minDistance,
        cameraPreset.maxDistance,
      );
      offset.setLength(nextLength);
      cam.position.copy(ctrl.target).add(offset);
      ctrl.update();
    },
    [cameraPreset.minDistance, cameraPreset.maxDistance],
  );

  const handleToggleFullscreen = async () => {
    const el = containerRef.current;
    if (!el || typeof document === 'undefined') {
      return;
    }
    try {
      if (!document.fullscreenElement && typeof el.requestFullscreen === 'function') {
        await el.requestFullscreen();
      } else if (
        document.fullscreenElement &&
        typeof document.exitFullscreen === 'function'
      ) {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore fullscreen policy restrictions cleanly
    }
  };

  const handleContainerKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const tag = (event.target as HTMLElement | null)?.tagName?.toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select') {
      return;
    }
    switch (event.key) {
      case '+':
      case '=':
        event.preventDefault();
        handleZoom(0.8);
        break;
      case '-':
      case '_':
        event.preventDefault();
        handleZoom(1.25);
        break;
      case 'r':
      case 'R':
      case 'f':
      case 'F':
        event.preventDefault();
        handleResetOrFit();
        break;
      case '1':
        handleSelectPreset('isometric');
        break;
      case '2':
        handleSelectPreset('front');
        break;
      case '3':
        handleSelectPreset('back');
        break;
      case '4':
        handleSelectPreset('left');
        break;
      case '5':
        handleSelectPreset('right');
        break;
      case '6':
        handleSelectPreset('top');
        break;
      case '7':
        handleSelectPreset('interior');
        break;
      case '8':
        handleSelectPreset('underside');
        break;
      case 'w':
      case 'W':
        setWireframe((v) => !v);
        break;
      case 'm':
      case 'M':
        setShowModel((v) => !v);
        break;
      case 'Escape':
        if (cameraFocusMode === 'seat') {
          onExitSeatPerspective?.();
        }
        break;
      default:
        break;
    }
  };

  if (contextLostError) {
    return (
      <DigitalTwinErrorState
        error={contextLostError}
        onRetry={() => {
          setContextLostError(null);
          setReloadToken((n) => n + 1);
        }}
        onSwitchTo2D={onSwitchTo2D}
      />
    );
  }

  if (phase === 'error' && error) {
    return (
      <DigitalTwinErrorState
        error={error}
        onRetry={() => setReloadToken((n) => n + 1)}
        onSwitchTo2D={onSwitchTo2D}
      />
    );
  }

  return (
    <CanvasErrorBoundary
      onReset={() => setReloadToken((n) => n + 1)}
      onSwitchTo2D={onSwitchTo2D}
    >
      <div
        ref={containerRef}
        tabIndex={0}
        onKeyDown={handleContainerKeyDown}
        className="space-y-3 outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 rounded-2xl"
        data-testid="digital-twin-canvas-container"
      >
        <DigitalTwinToolbar
          onZoomIn={() => handleZoom(0.8)}
          onZoomOut={() => handleZoom(1.25)}
          onFitToView={handleResetOrFit}
          onResetCamera={handleResetOrFit}
          showReferenceAxes={showReferenceAxes}
          onToggleReferenceAxes={() => setShowReferenceAxes((v) => !v)}
          activePreset={activePreset}
          onSelectPreset={handleSelectPreset}
          showModel={showModel}
          onToggleModelVisibility={() => setShowModel((v) => !v)}
          wireframe={wireframe}
          onToggleWireframe={() => setWireframe((v) => !v)}
          lightingMode={lightingMode}
          onToggleLightingMode={() =>
            setLightingMode((m) => (m === 'daylight' ? 'evening' : 'daylight'))
          }
          isFullscreen={isFullscreen}
          onToggleFullscreen={() => {
            void handleToggleFullscreen();
          }}
          disabled={phase !== 'ready'}
        />

        {phase === 'loading' && (
          <DigitalTwinLoadingState
            label={`Loading verified 3D model for ${stadiumName} (${stadiumCode})...`}
          />
        )}

        <div
          className={
            isFullscreen
              ? 'relative w-full h-[calc(100vh-120px)] rounded-2xl border border-[rgba(130,144,168,0.24)] bg-[#060B15] overflow-hidden shadow-2xl'
              : 'relative w-full h-[360px] sm:h-[460px] lg:h-[580px] rounded-2xl border border-[rgba(130,144,168,0.24)] bg-[#060B15] overflow-hidden shadow-2xl'
          }
          role="region"
          aria-label={`Interactive 3D Digital Twin viewport for ${stadiumName}`}
        >
          {/* Floating Minimal 3D Stage HUD (pointer-events-none wrapper) */}
          <div className="pointer-events-none absolute top-3.5 left-3.5 right-3.5 z-10 flex flex-wrap items-start justify-between gap-2">
            <div className="pointer-events-auto inline-flex items-center gap-2 rounded-xl border border-[rgba(130,144,168,0.24)] bg-[#080D18]/80 backdrop-blur-md px-3 py-1.5 text-xs">
              <span className="w-2 h-2 rounded-full bg-[#00D9FF]" aria-hidden="true" />
              <span className="font-headline font-semibold text-text-primary">
                {stadiumName}
              </span>
              <span className="font-mono text-[11px] text-text-secondary">
                {cameraFocusMode === 'seat'
                  ? 'Spectator Eye View'
                  : cameraFocusMode === 'sector'
                    ? 'Stand Sector Focus'
                    : 'Aerial Overview'}
              </span>
            </div>

            {(cameraFocusMode === 'seat' || cameraFocusMode === 'sector') && (
              <div className="pointer-events-auto flex flex-wrap items-center gap-2">
                {cameraFocusMode === 'seat' && onExitSeatPerspective && (
                  <button
                    type="button"
                    onClick={onExitSeatPerspective}
                    className="rounded-xl border border-[#00D9FF]/45 bg-[#080D18]/85 hover:bg-[#18243A] backdrop-blur-md px-3 py-1.5 text-xs font-semibold text-[#8CEEFF] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00D9FF]"
                  >
                    Exit Spectator View
                  </button>
                )}
                {onReturnToOverview && (
                  <button
                    type="button"
                    onClick={onReturnToOverview}
                    className="rounded-xl border border-[rgba(130,144,168,0.28)] bg-[#080D18]/85 hover:bg-[#18243A] backdrop-blur-md px-3 py-1.5 text-xs font-medium text-text-primary transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00D9FF]"
                  >
                    Overview
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="pointer-events-none absolute bottom-3 left-3.5 right-3.5 z-10 hidden sm:flex items-center justify-between text-[11px] text-text-secondary">
            <span className="rounded-lg bg-[#080D18]/72 backdrop-blur-sm border border-[rgba(130,144,168,0.16)] px-2.5 py-1">
              Drag to orbit • Scroll to zoom • Click a stand or chair to inspect sightline
            </span>
          </div>
          <Canvas
            shadows
            dpr={[1, 2]}
            gl={{
              antialias: true,
              toneMapping: THREE.ACESFilmicToneMapping,
              toneMappingExposure: lightingMode === 'daylight' ? 1.06 : 0.96,
            }}
            camera={{
              fov: 45,
              position: cameraPreset.position,
              near: cameraPreset.near,
              far: cameraPreset.far,
            }}
            onCreated={({ camera, gl }) => {
              cameraRef.current = camera as THREE.PerspectiveCamera;
              gl.domElement.addEventListener('webglcontextlost', (event) => {
                event.preventDefault();
                setContextLostError({
                  code: 'WEBGL_UNAVAILABLE',
                  message:
                    'The browser lost the WebGL graphics context. Switch to 2D Spatial View or retry initialization.',
                });
              });
              gl.domElement.addEventListener('webglcontextrestored', () => {
                setContextLostError(null);
              });
            }}
          >
            {lightingMode === 'daylight' ? (
              <>
                <color attach="background" args={['#0b1420']} />
                <fog attach="fog" args={['#0b1420', 520, 1450]} />
                <hemisphereLight args={['#f8fafc', '#1e293b', 0.85]} />
                <directionalLight
                  position={[155, 225, 130]}
                  intensity={1.75}
                  color="#fff7ed"
                  castShadow
                  shadow-mapSize-width={2048}
                  shadow-mapSize-height={2048}
                  shadow-camera-near={20}
                  shadow-camera-far={650}
                  shadow-camera-left={-220}
                  shadow-camera-right={220}
                  shadow-camera-top={220}
                  shadow-camera-bottom={-220}
                  shadow-bias={-0.0004}
                />
                <directionalLight position={[-140, 110, -140]} intensity={0.65} color="#cbd5e1" />
                <directionalLight position={[0, -90, 0]} intensity={0.4} color="#94a3b8" />
              </>
            ) : (
              <>
                <color attach="background" args={['#04070d']} />
                <fog attach="fog" args={['#04070d', 440, 1250]} />
                <hemisphereLight args={['#38bdf8', '#090d16', 0.45]} />
                <directionalLight
                  position={[95, 195, 105]}
                  intensity={1.15}
                  color="#e0f2fe"
                  castShadow
                  shadow-mapSize-width={2048}
                  shadow-mapSize-height={2048}
                  shadow-camera-near={20}
                  shadow-camera-far={650}
                  shadow-camera-left={-220}
                  shadow-camera-right={220}
                  shadow-camera-top={220}
                  shadow-camera-bottom={-220}
                  shadow-bias={-0.0004}
                />
                <pointLight position={[0, 38, -110]} intensity={1.25} distance={260} decay={1.4} color="#e0f2fe" />
                <pointLight position={[0, 38, 110]} intensity={1.25} distance={260} decay={1.4} color="#e0f2fe" />
                <pointLight position={[-98, 38, 0]} intensity={1.15} distance={260} decay={1.4} color="#e0f2fe" />
                <pointLight position={[98, 38, 0]} intensity={1.15} distance={260} decay={1.4} color="#e0f2fe" />
              </>
            )}

            {showReferenceAxes && (
              <>
                <gridHelper args={[200, 20, '#0ea5e9', '#1e293b']} />
                <axesHelper args={[35]} />
              </>
            )}

            {scene && (
              <DigitalTwinModel
                scene={scene}
                visible={showModel}
                wireframe={wireframe}
                layerVisibility={layerVisibility}
                selectedBlockName={selectedBlockName}
                onSelectBlock={onSelectBlock}
                selectedSeatTarget={selectedSeatTarget}
                onSelectSeat={
                  onSelectSeatFromScene
                    ? (target) => {
                        const extracted = extractVisualSeatSelection({
                          stadiumCode,
                          stadiumName,
                          scene,
                          target,
                        });
                        if (extracted) {
                          onSelectSeatFromScene(extracted);
                        }
                      }
                    : undefined
                }
              />
            )}

            {selectedSeat && cameraFocusMode !== 'seat' && (
              <group
                position={[
                  selectedSeat.position3D.x,
                  selectedSeat.position3D.y + 1.05,
                  selectedSeat.position3D.z,
                ]}
              >
                <mesh rotation={[-Math.PI / 2, 0, 0]}>
                  <ringGeometry args={[0.75, 1.25, 24]} />
                  <meshBasicMaterial color="#facc15" side={THREE.DoubleSide} />
                </mesh>
              </group>
            )}

            <DigitalTwinOverlayMarkers
              markers={overlayMarkers}
              selectedOverlayId={selectedOverlayId}
              onSelectOverlay={onSelectOverlay}
            />

            <SmoothCameraRig
              transitionRef={transitionRef}
              cameraRef={cameraRef}
              controlsRef={controlsRef}
            />

            <OrbitControls
              ref={controlsRef}
              makeDefault
              enableDamping
              dampingFactor={0.08}
              enablePan
              enableZoom
              minDistance={cameraPreset.minDistance}
              maxDistance={cameraPreset.maxDistance}
              maxPolarAngle={Math.PI * 0.6}
              onStart={() => {
                transitionRef.current.active = false;
              }}
            />
          </Canvas>
        </div>
      </div>
    </CanvasErrorBoundary>
  );
}
