import type {
  Venue3DReadinessMetadata,
  VenueCoordinateReferenceState,
  VenueLevelElevationSummary,
} from '@/shared/types/venue';
import type {
  DigitalTwinCameraPreset,
  DigitalTwinCameraPresetId,
  DigitalTwinModelBounds,
  DigitalTwinSpatialFrameSummary,
  StadiumLocalPoint3D,
  ThreeJsPoint3D,
} from '../types/digitalTwin';

export const DIGITAL_TWIN_AXIS_MAPPING_LABEL =
  'Stadium Local SRID 0 (+X East, +Y North, +Z Up) -> Three.js Y-Up (+X East, +Y Elevation, -Z North)';

function assertFiniteMetric(value: number, label: string): void {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`Invalid non-finite metric coordinate for ${label}`);
  }
}

/**
 * Converts Stadium-Local Cartesian metric coordinates (SRID 0: X East, Y North, Z Elevation)
 * into Three.js right-handed Y-up coordinates (X East, Y Elevation, Z = -North).
 * Mirrors `CoordinateTransformationServiceImpl.localToThreeJs()` on the Java backend.
 */
export function localToThreeJsPoint(local: {
  x: number;
  y: number;
  z?: number;
  frame?: 'SRID_0_LOCAL';
}): ThreeJsPoint3D {
  const localX = local.x;
  const localY = local.y;
  const localZ = local.z ?? 0;

  assertFiniteMetric(localX, 'localX');
  assertFiniteMetric(localY, 'localY');
  assertFiniteMetric(localZ, 'localZ');

  return {
    x: roundMillimeter(localX),
    y: roundMillimeter(localZ),
    z: roundMillimeter(-localY),
    frame: 'THREE_JS_Y_UP',
  };
}

/**
 * Converts Three.js scene coordinates back to Stadium-Local metric coordinates (SRID 0).
 * Mirrors `CoordinateTransformationServiceImpl.threeJsToLocal()` on the Java backend.
 */
export function threeJsToLocalPoint(three: {
  x: number;
  y: number;
  z: number;
  frame?: 'THREE_JS_Y_UP';
}): StadiumLocalPoint3D {
  assertFiniteMetric(three.x, 'threeJsX');
  assertFiniteMetric(three.y, 'threeJsY');
  assertFiniteMetric(three.z, 'threeJsZ');

  return {
    x: roundMillimeter(three.x),
    y: roundMillimeter(-three.z),
    z: roundMillimeter(three.y),
    frame: 'SRID_0_LOCAL',
  };
}

function roundMillimeter(value: number): number {
  const rounded = Math.round(value * 1000) / 1000;
  return Object.is(rounded, -0) ? 0 : rounded;
}

/**
 * Builds an explicit spatial frame summary for the 3D viewer from backend metadata
 * without promoting unverified/fallback coordinates or fabricating level dimensions.
 */
export function buildDigitalTwinSpatialFrameSummary(params: {
  readiness3D: Venue3DReadinessMetadata | null;
  coordinateReferenceState: VenueCoordinateReferenceState | null;
}): DigitalTwinSpatialFrameSummary {
  const { readiness3D, coordinateReferenceState } = params;
  const crs = coordinateReferenceState?.coordinateReference ?? null;
  const crsVerified = Boolean(coordinateReferenceState?.isVerified && crs !== null);

  const rawLevels: readonly VenueLevelElevationSummary[] = readiness3D?.levels ?? [];
  const levels = [...rawLevels]
    .sort((a, b) => a.levelIndex - b.levelIndex)
    .map((lvl) => {
      const threePt = localToThreeJsPoint({
        x: 0,
        y: 0,
        z: lvl.elevationMeters,
      });
      return {
        levelId: lvl.levelId,
        levelIndex: lvl.levelIndex,
        name: lvl.name,
        localElevationMeters: lvl.elevationMeters,
        threeJsY: threePt.y,
        levelType: lvl.levelType,
        status: lvl.status,
      };
    });

  return {
    sceneFrame: 'THREE_JS_Y_UP',
    localMetricFrame: 'SRID_0_LOCAL',
    axisMappingLabel: DIGITAL_TWIN_AXIS_MAPPING_LABEL,
    crsVerified,
    projectedSrid: crsVerified && crs ? crs.projectedSrid : null,
    geographicSrid: crsVerified && crs ? crs.geographicSrid : null,
    unitOfMeasure: crsVerified && crs ? crs.unitOfMeasure : null,
    coordinateVersion: crsVerified && crs ? crs.coordinateVersion : null,
    trueNorthBearingDegrees: crsVerified && crs ? crs.trueNorthBearingDegrees : null,
    crsProvenanceStatus:
      coordinateReferenceState?.rawProvenanceStatus ?? crs?.provenanceStatus ?? null,
    levels,
  };
}

export const DEFAULT_DIGITAL_TWIN_CAMERA_PRESET: DigitalTwinCameraPreset = {
  position: [120, 85, 160],
  target: [0, 0, 0],
  near: 0.5,
  far: 4000,
  minDistance: 5,
  maxDistance: 1200,
};

/**
 * Computes deterministic perspective camera bounds that frame a validated 3D model
 * from the requested canonical viewing angle without producing invalid/extreme states.
 */
export function computeDirectionalCameraPreset(
  presetId: DigitalTwinCameraPresetId,
  bounds: DigitalTwinModelBounds | null,
): DigitalTwinCameraPreset {
  if (!bounds || !Number.isFinite(bounds.boundingSphereRadius) || bounds.boundingSphereRadius <= 0) {
    const base = DEFAULT_DIGITAL_TWIN_CAMERA_PRESET;
    const distance = 217;
    const offsets: Record<DigitalTwinCameraPresetId, [number, number, number]> = {
      isometric: [120, 85, 160],
      front: [0, 35, distance],
      back: [0, 35, -distance],
      left: [-distance, 35, 0],
      right: [distance, 35, 0],
      top: [0, distance, 0.5],
      interior: [0, 26, -112],
      underside: [0, 12, -55],
    };
    const fallbackTargets: Partial<Record<DigitalTwinCameraPresetId, [number, number, number]>> = {
      interior: [0, 2, 24],
      underside: [0, 39, -125],
    };
    return {
      ...base,
      position: offsets[presetId],
      target: fallbackTargets[presetId] ?? base.target,
    };
  }

  const radius = Math.max(bounds.boundingSphereRadius, 1);
  const { center } = bounds;
  const distance = Math.max(radius * 2.2, 8);

  const offsets: Record<DigitalTwinCameraPresetId, [number, number, number]> = {
    isometric: [distance * 0.65, distance * 0.45, distance * 0.72],
    front: [0, distance * 0.16, distance],
    back: [0, distance * 0.16, -distance],
    left: [-distance, distance * 0.16, 0],
    right: [distance, distance * 0.16, 0],
    // Small +Z epsilon keeps Three.js up-vector stable directly overhead
    top: [0, distance * 1.15, Math.max(radius * 0.02, 0.1)],
    interior: [0, Math.max(radius * 0.075, 4), -radius * 0.44],
    underside: [0, -Math.max(radius * 0.03, 1.5), -radius * 0.2],
  };

  const targetOverrides: Partial<Record<DigitalTwinCameraPresetId, [number, number, number]>> = {
    interior: [center.x, Math.max(center.y - radius * 0.08, 1), center.z + radius * 0.1],
    underside: [center.x, center.y + radius * 0.09, center.z - radius * 0.52],
  };

  const [dx, dy, dz] = offsets[presetId];

  return {
    position: [
      roundMillimeter(center.x + dx),
      roundMillimeter(center.y + dy),
      roundMillimeter(center.z + dz),
    ],
    target: targetOverrides[presetId] ?? [center.x, center.y, center.z],
    near: Math.max(radius / 500, 0.1),
    far: Math.max(distance * 20, 2000),
    minDistance: Math.max(radius * 0.15, 1),
    maxDistance: Math.max(distance * 5, 500),
  };
}

/**
 * Computes deterministic isometric perspective camera bounds framing a validated 3D model.
 */
export function computeFitCameraPreset(
  bounds: DigitalTwinModelBounds | null,
): DigitalTwinCameraPreset {
  return computeDirectionalCameraPreset('isometric', bounds);
}
