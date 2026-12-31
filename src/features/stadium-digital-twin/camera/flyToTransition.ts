import * as THREE from 'three';

export type CameraTransitionKind =
  | 'enter_seat'
  | 'switch_seat'
  | 'exit_seat'
  | 'preset'
  | 'intro';

export interface CameraFlyToState {
  active: boolean;
  kind: CameraTransitionKind;
  elapsed: number;
  duration: number;
  startPos: THREE.Vector3;
  startTarget: THREE.Vector3;
  startFov: number;
  endPos: THREE.Vector3;
  endTarget: THREE.Vector3;
  endFov: number;
  arcLift: number;
  reducedMotion: boolean;
}

export interface CameraFlyToSample {
  position: THREE.Vector3;
  target: THREE.Vector3;
  fov: number;
  progress: number;
  eased: number;
  done: boolean;
}

export interface OrbitBoundsConfig {
  minDistance: number;
  maxDistance: number;
  maxPolarAngle: number;
}

export const SEAT_HEAD_LOOK_OFFSET_METERS = 0.18;
export const SEAT_MIN_DISTANCE_METERS = 0.04;
export const SEAT_MAX_DISTANCE_METERS = 0.35;
export const SEAT_MAX_POLAR_ANGLE_RAD = Math.PI * 0.85;
export const ORBIT_MIN_DISTANCE_METERS = 8;
export const ORBIT_MAX_DISTANCE_METERS = 540;
export const ORBIT_MAX_POLAR_ANGLE_RAD = Math.PI * 0.488;
export const TRANSITION_MAX_DISTANCE_METERS = 620;

export function easeInOutCubic(t: number): number {
  const x = Math.min(1, Math.max(0, t));
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function getTransitionDurationSeconds(kind: CameraTransitionKind): number {
  switch (kind) {
    case 'enter_seat':
      return 1.25;
    case 'switch_seat':
      return 1.15;
    case 'exit_seat':
      return 1.15;
    case 'intro':
      return 1.65;
    case 'preset':
    default:
      return 0.9;
  }
}

/**
 * Computes a gentle broadcast arc lift (in meters) peaking at mid-flight (t = 0.5)
 * and returning strictly to 0 at t = 0 and t = 1 so start and end poses are exact.
 */
export function computeArcLiftMeters(
  startPos: THREE.Vector3,
  endPos: THREE.Vector3,
  kind: CameraTransitionKind,
): number {
  const dist = startPos.distanceTo(endPos);
  if (dist < 1.5) return 0;

  switch (kind) {
    case 'enter_seat':
      // Noticeable broadcast swoop-in that clears seating bowl rim without clipping overhead
      return Math.min(22, Math.max(3, dist * 0.14));
    case 'exit_seat':
      return Math.min(20, Math.max(3, dist * 0.12));
    case 'switch_seat':
      // Subtle lift when hopping between seats to stay inside canopy envelope
      return Math.min(4.5, Math.max(0.8, dist * 0.06));
    case 'preset':
      return Math.min(14, dist * 0.08);
    case 'intro':
    default:
      return 0;
  }
}

/**
 * Places OrbitControls target 0.18 m in front of the camera eye along the gaze vector
 * toward the pitch so seat-view head-look rotation pivots naturally at the seat.
 */
export function computeHeadLookTarget(
  eyePos: readonly [number, number, number] | THREE.Vector3,
  pitchLookTarget: readonly [number, number, number] | THREE.Vector3,
  offsetMeters = SEAT_HEAD_LOOK_OFFSET_METERS,
): { eyePos: THREE.Vector3; gazeDir: THREE.Vector3; headLookTarget: THREE.Vector3 } {
  const eye =
    eyePos instanceof THREE.Vector3
      ? eyePos.clone()
      : new THREE.Vector3(eyePos[0], eyePos[1], eyePos[2]);
  const pitch =
    pitchLookTarget instanceof THREE.Vector3
      ? pitchLookTarget.clone()
      : new THREE.Vector3(pitchLookTarget[0], pitchLookTarget[1], pitchLookTarget[2]);

  const gazeDir = pitch.sub(eye).normalize();
  const headLookTarget = eye.clone().addScaledVector(gazeDir, offsetMeters);
  return { eyePos: eye, gazeDir, headLookTarget };
}

/**
 * Returns OrbitControls distance & polar bounds.
 * CRITICAL: `maxDistance = 0.35` is engaged ONLY after arriving at the seat
 * (`inSeatView && !isTransitioning`), never mid-flight.
 */
export function resolveControlsBounds(opts: {
  inSeatView: boolean;
  isTransitioning: boolean;
  seatLocked: boolean;
}): OrbitBoundsConfig {
  if (opts.inSeatView && !opts.isTransitioning && opts.seatLocked) {
    return {
      minDistance: SEAT_MIN_DISTANCE_METERS,
      maxDistance: SEAT_MAX_DISTANCE_METERS,
      maxPolarAngle: SEAT_MAX_POLAR_ANGLE_RAD,
    };
  }
  if (opts.inSeatView || opts.isTransitioning) {
    return {
      minDistance: SEAT_MIN_DISTANCE_METERS,
      maxDistance: TRANSITION_MAX_DISTANCE_METERS,
      maxPolarAngle: SEAT_MAX_POLAR_ANGLE_RAD,
    };
  }
  return {
    minDistance: ORBIT_MIN_DISTANCE_METERS,
    maxDistance: ORBIT_MAX_DISTANCE_METERS,
    maxPolarAngle: ORBIT_MAX_POLAR_ANGLE_RAD,
  };
}

export function createCameraFlyToState(params: {
  kind: CameraTransitionKind;
  startPos: THREE.Vector3;
  startTarget: THREE.Vector3;
  startFov: number;
  endPos: THREE.Vector3;
  endTarget: THREE.Vector3;
  endFov: number;
  reducedMotion?: boolean;
  durationOverride?: number;
}): CameraFlyToState {
  const reduced = params.reducedMotion ?? prefersReducedMotion();
  const duration = reduced
    ? 0
    : (params.durationOverride ?? getTransitionDurationSeconds(params.kind));

  return {
    active: true,
    kind: params.kind,
    elapsed: 0,
    duration,
    startPos: params.startPos.clone(),
    startTarget: params.startTarget.clone(),
    startFov: params.startFov,
    endPos: params.endPos.clone(),
    endTarget: params.endTarget.clone(),
    endFov: params.endFov,
    arcLift: reduced
      ? 0
      : computeArcLiftMeters(params.startPos, params.endPos, params.kind),
    reducedMotion: reduced,
  };
}

export function sampleCameraFlyTo(
  state: CameraFlyToState,
  elapsedSeconds: number,
  outPosition = new THREE.Vector3(),
  outTarget = new THREE.Vector3(),
): CameraFlyToSample {
  if (state.reducedMotion || state.duration <= 0 || elapsedSeconds >= state.duration) {
    outPosition.copy(state.endPos);
    outTarget.copy(state.endTarget);
    return {
      position: outPosition,
      target: outTarget,
      fov: state.endFov,
      progress: 1,
      eased: 1,
      done: true,
    };
  }

  const progress = Math.min(1, Math.max(0, elapsedSeconds / state.duration));
  const eased = easeInOutCubic(progress);
  const arcOffsetY = Math.sin(Math.PI * eased) * state.arcLift;

  outPosition.lerpVectors(state.startPos, state.endPos, eased);
  outPosition.y += arcOffsetY;

  outTarget.lerpVectors(state.startTarget, state.endTarget, eased);
  const fov = THREE.MathUtils.lerp(state.startFov, state.endFov, eased);

  return {
    position: outPosition,
    target: outTarget,
    fov,
    progress,
    eased,
    done: false,
  };
}
