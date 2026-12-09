import {
  Component,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
  type ReactNode,
} from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { computeFitCameraPreset } from '../utils/digitalTwinCoordinates';
import { useDigitalTwinModel } from '../hooks/useDigitalTwinModel';
import type { DigitalTwinLoadError } from '../types/digitalTwin';
import { DigitalTwinErrorState } from './DigitalTwinErrorState';
import { DigitalTwinLoadingState } from './DigitalTwinLoadingState';
import { DigitalTwinModel } from './DigitalTwinModel';
import { DigitalTwinToolbar } from './DigitalTwinToolbar';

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

export interface DigitalTwinCanvasProps {
  assetUrl: string;
  stadiumName: string;
  stadiumCode: string;
  expectedChecksumSha256?: string | null;
  requiresAuth?: boolean;
  onSwitchTo2D?: () => void;
}

export default function DigitalTwinCanvas({
  assetUrl,
  stadiumName,
  stadiumCode,
  expectedChecksumSha256 = null,
  requiresAuth = false,
  onSwitchTo2D,
}: DigitalTwinCanvasProps) {
  const [reloadToken, setReloadToken] = useState(0);
  const [showReferenceAxes, setShowReferenceAxes] = useState(true);
  const [contextLostError, setContextLostError] =
    useState<DigitalTwinLoadError | null>(null);

  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<ComponentRef<typeof OrbitControls> | null>(null);

  const { phase, scene, bounds, error } = useDigitalTwinModel({
    assetUrl,
    enabled: Boolean(assetUrl),
    expectedChecksumSha256,
    requiresAuth,
    reloadToken,
  });

  const cameraPreset = useMemo(() => computeFitCameraPreset(bounds), [bounds]);

  const applyCameraPreset = useCallback(() => {
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam || !ctrl) {
      return;
    }
    cam.position.set(...cameraPreset.position);
    cam.near = cameraPreset.near;
    cam.far = cameraPreset.far;
    cam.updateProjectionMatrix();
    ctrl.target.set(...cameraPreset.target);
    ctrl.update();
  }, [cameraPreset]);

  useEffect(() => {
    if (phase === 'ready') {
      applyCameraPreset();
    }
  }, [phase, applyCameraPreset]);

  const handleZoom = (factor: number) => {
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam || !ctrl) {
      return;
    }
    const offset = cam.position.clone().sub(ctrl.target);
    const nextLength = THREE.MathUtils.clamp(
      offset.length() * factor,
      cameraPreset.minDistance,
      cameraPreset.maxDistance,
    );
    offset.setLength(nextLength);
    cam.position.copy(ctrl.target).add(offset);
    ctrl.update();
  };

  if (contextLostError) {
    return (
      <DigitalTwinErrorState
        error={contextLostError}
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
      <div className="space-y-3" data-testid="digital-twin-canvas-container">
        <DigitalTwinToolbar
          onZoomIn={() => handleZoom(0.8)}
          onZoomOut={() => handleZoom(1.25)}
          onFitToView={applyCameraPreset}
          onResetCamera={applyCameraPreset}
          showReferenceAxes={showReferenceAxes}
          onToggleReferenceAxes={() => setShowReferenceAxes((v) => !v)}
          disabled={phase !== 'ready'}
        />

        {phase === 'loading' && (
          <DigitalTwinLoadingState
            label={`Loading verified 3D model for ${stadiumName} (${stadiumCode})...`}
          />
        )}

        <div
          className="relative w-full h-80 sm:h-96 lg:h-[460px] rounded-2xl border border-white/15 bg-[#05080d] overflow-hidden"
          role="region"
          aria-label={`Interactive 3D Digital Twin viewport for ${stadiumName}`}
        >
          <Canvas
            dpr={[1, 2]}
            camera={{
              fov: 45,
              position: cameraPreset.position,
              near: cameraPreset.near,
              far: cameraPreset.far,
            }}
            onCreated={({ camera, gl }) => {
              cameraRef.current = camera as THREE.PerspectiveCamera;
              gl.domElement.addEventListener(
                'webglcontextlost',
                (event) => {
                  event.preventDefault();
                  setContextLostError({
                    code: 'WEBGL_UNAVAILABLE',
                    message:
                      'The browser lost the WebGL graphics context. Switch to 2D Spatial View or reload the page.',
                  });
                },
                { once: true },
              );
            }}
          >
            <color attach="background" args={['#05080d']} />
            <ambientLight intensity={0.65} />
            <directionalLight position={[120, 200, 140]} intensity={1.15} />
            <directionalLight position={[-120, 80, -100]} intensity={0.45} />

            {showReferenceAxes && (
              <>
                <gridHelper args={[200, 20, '#0ea5e9', '#1e293b']} />
                <axesHelper args={[35]} />
              </>
            )}

            {scene && <DigitalTwinModel scene={scene} />}

            <OrbitControls
              ref={controlsRef}
              makeDefault
              enableDamping
              dampingFactor={0.08}
              enablePan
              enableZoom
              minDistance={cameraPreset.minDistance}
              maxDistance={cameraPreset.maxDistance}
              maxPolarAngle={Math.PI * 0.495}
            />
          </Canvas>
        </div>
      </div>
    </CanvasErrorBoundary>
  );
}
