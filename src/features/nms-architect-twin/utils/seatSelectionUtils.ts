import * as THREE from 'three';
import {
  NMS_ARCHITECTURAL_SPEC,
  resolveNmsSeatColorHex,
} from '../nmsArchitectData';

export type NmsSeatTier = 'LOWER' | 'UPPER';

export type NmsInteractionMode = 'explore' | 'select_seat' | 'spectator_view';

export type NmsQuadrantId = 'E' | 'S' | 'W' | 'N';

export const NMS_QUADRANT_IDS: readonly NmsQuadrantId[] = ['E', 'S', 'W', 'N'];

export const NMS_QUADRANT_CENTER_POINTS: Readonly<
  Record<NmsQuadrantId, readonly [number, number, number]>
> = {
  E: [122, 18, 0],
  S: [0, 18, 131],
  W: [-122, 18, 0],
  N: [0, 18, -131],
};

export function resolveQuadrantFromTheta(thetaRad: number): NmsQuadrantId {
  const deg = ((thetaRad * 180) / Math.PI + 360) % 360;
  if (deg >= 45 && deg < 135) return 'S';
  if (deg >= 135 && deg < 225) return 'W';
  if (deg >= 225 && deg < 315) return 'N';
  return 'E';
}

export function partitionSeatCatalogByQuadrant(
  catalog: readonly NmsSeatSelectionRecord[],
): Record<NmsQuadrantId, NmsSeatSelectionRecord[]> {
  const out: Record<NmsQuadrantId, NmsSeatSelectionRecord[]> = {
    E: [],
    S: [],
    W: [],
    N: [],
  };
  for (let i = 0; i < catalog.length; i++) {
    const seat = catalog[i];
    out[resolveQuadrantFromTheta(seat.theta)].push(seat);
  }
  return out;
}

export interface NmsSeatSelectionRecord {
  readonly seatId: string;
  readonly instanceIndex: number;
  readonly tier: NmsSeatTier;
  readonly bayIndex: number;
  readonly sectionCode: string;
  readonly standLabel: string;
  readonly rowNumber: number;
  readonly seatNumber: number;
  readonly colorHex: number;
  readonly worldPosition: readonly [number, number, number];
  readonly theta: number;
  readonly rotY: number;
  readonly forwardDirection: readonly [number, number, number];
  readonly provenance: 'ESTIMATED_GEOMETRY';
}

export interface NmsSpectatorCameraRig {
  readonly eyePosition: readonly [number, number, number];
  readonly initialCameraPosition: readonly [number, number, number];
  readonly headPivotTarget: readonly [number, number, number];
  readonly pitchFocusPoint: readonly [number, number, number];
  readonly forwardDirection: readonly [number, number, number];
  readonly fov: number;
}

const COMPASS_STAND_BANDS: readonly {
  centerDeg: number;
  code: string;
  label: string;
}[] = [
  { centerDeg: 0, code: 'E', label: 'East Stand' },
  { centerDeg: 45, code: 'SE', label: 'South-East Bowl' },
  { centerDeg: 90, code: 'S', label: 'South Stand (Adani End)' },
  { centerDeg: 135, code: 'SW', label: 'South-West Bowl' },
  { centerDeg: 180, code: 'W', label: 'West Clubhouse Flank' },
  { centerDeg: 225, code: 'NW', label: 'North-West Bowl' },
  { centerDeg: 270, code: 'N', label: 'North Stand (Reliance End)' },
  { centerDeg: 315, code: 'NE', label: 'North-East Bowl' },
];

export function resolveStandMetaFromAngle(
  thetaRad: number,
  bayIndex: number,
  tier: NmsSeatTier,
): { standLabel: string; sectionCode: string } {
  const deg = ((thetaRad * 180) / Math.PI + 360) % 360;
  let nearest = COMPASS_STAND_BANDS[0];
  let bestDiff = 360;
  for (const band of COMPASS_STAND_BANDS) {
    const raw = Math.abs(deg - band.centerDeg);
    const diff = Math.min(raw, 360 - raw);
    if (diff < bestDiff) {
      bestDiff = diff;
      nearest = band;
    }
  }
  const blockSubIndex = (bayIndex % 6) + 1;
  const tierCode = tier === 'LOWER' ? 'L' : 'U';
  return {
    standLabel: nearest.label,
    sectionCode: `${nearest.code}${tierCode}${blockSubIndex}`,
  };
}

function padTwo(n: number): string {
  return String(n).padStart(2, '0');
}

function padThree(n: number): string {
  return String(n).padStart(3, '0');
}

/**
 * Generates deterministic, globally unique seat metadata and exact world-space transforms
 * directly from the physical concrete step & molded chair layout constants.
 */
export function generateNmsSeatCatalog(tier: NmsSeatTier): NmsSeatSelectionRecord[] {
  const g = NMS_ARCHITECTURAL_SPEC.geometry;
  const bays = g.structuralBayCount;
  const isUpper = tier === 'UPPER';

  const steps = isUpper ? g.upperBowlStepCount : g.lowerBowlStepCount;
  const innerRx = isUpper ? g.upperBowlInnerRadiusX : g.lowerBowlInnerRadiusX;
  const outerRx = isUpper ? g.upperBowlOuterRadiusX : g.lowerBowlOuterRadiusX;
  const startY = isUpper ? g.upperBowlStartY : g.lowerBowlStartY;
  const endY = isUpper ? g.upperBowlEndY : g.lowerBowlEndY;
  const firstRowStep = 1;
  const lastRowStep = isUpper ? steps - 4 : steps - 3;
  const totalRows = lastRowStep - firstRowStep + 1;
  const minCols = isUpper ? 12 : 10;
  const aisleTargetWidth = isUpper ? 0.66 : 0.64;

  const catalog: NmsSeatSelectionRecord[] = [];

  for (let s = firstRowStep; s <= lastRowStep; s++) {
    const tCenter = (s + 0.5) / steps;
    const rx = innerRx + (outerRx - innerRx) * tCenter;
    const y = startY + (endY - startY) * ((s + 1) / steps);
    const arcPerBay = (Math.PI * rx * (1 + g.bowlAspectZ)) / bays;
    const aisleMargin = Math.min(0.18, aisleTargetWidth / arcPerBay);
    const usableArc = arcPerBay * (1 - 2 * aisleMargin);
    const colsInBay = Math.max(minCols, Math.round(usableArc / 0.62));
    const rowIdx = s - firstRowStep;
    const rowNumber = rowIdx + 1;

    for (let b = 0; b < bays; b++) {
      const hasVomitoryHere = isUpper
        ? b % 2 === 1 && s >= 7 && s <= 9
        : b % 2 === 0 && s >= 14 && s <= 16;

      let baySeatCounter = 0;
      for (let c = 0; c < colsInBay; c++) {
        const colFrac = aisleMargin + ((c + 0.5) / colsInBay) * (1 - 2 * aisleMargin);
        if (hasVomitoryHere && Math.abs(colFrac - 0.5) < 0.14) continue;
        const theta = ((b + colFrac) / bays) * Math.PI * 2;
        const x = Math.cos(theta) * rx;
        const z = Math.sin(theta) * rx * g.bowlAspectZ;
        const deg = ((theta * 180) / Math.PI + 360) % 360;
        if (!isUpper && s < 14 && ((deg > 83 && deg < 97) || (deg > 263 && deg < 277))) {
          continue;
        }

        baySeatCounter += 1;
        const rotY = Math.atan2(-x * g.bowlAspectZ, -z / g.bowlAspectZ);
        const fx = Math.sin(rotY);
        const fz = Math.cos(rotY);
        const { standLabel, sectionCode } = resolveStandMetaFromAngle(theta, b, tier);
        const seatId = `NMS-${tier}-${sectionCode}-ROW-${padTwo(rowNumber)}-SEAT-${padThree(
          baySeatCounter,
        )}`;

        catalog.push({
          seatId,
          instanceIndex: catalog.length,
          tier,
          bayIndex: b,
          sectionCode,
          standLabel,
          rowNumber,
          seatNumber: baySeatCounter,
          colorHex: resolveNmsSeatColorHex(b, rowIdx, isUpper, colFrac, totalRows),
          worldPosition: [x, y, z],
          theta,
          rotY,
          forwardDirection: [fx, 0, fz],
          provenance: 'ESTIMATED_GEOMETRY',
        });
      }
    }
  }

  return catalog;
}

export function pickNmsSeatByInstanceId(
  catalog: readonly NmsSeatSelectionRecord[],
  instanceId: number | undefined,
): NmsSeatSelectionRecord | null {
  if (instanceId === undefined || instanceId < 0 || instanceId >= catalog.length) {
    return null;
  }
  return catalog[instanceId] ?? null;
}

/**
 * Derives realistic human eye-level camera positioning (~1.20m above the 0.23m seat pan)
 * anchored forward of the backrest along the seat's actual world-space orientation, looking
 * directly across the cricket playing surface.
 */
export function computeSpectatorCameraFromSeat(
  seat: NmsSeatSelectionRecord,
): NmsSpectatorCameraRig {
  const [sx, sy, sz] = seat.worldPosition;
  const [fx, , fz] = seat.forwardDirection;

  // Molded seat pan sits at sy + 0.23m; seated eye height = 1.20m above pan (within 1.15-1.30m)
  const seatPanHeightMeters = 0.23;
  const eyeAbovePanMeters = 1.2;
  const forwardClearanceMeters = 0.2;

  const eyeX = sx + fx * forwardClearanceMeters;
  const eyeY = sy + seatPanHeightMeters + eyeAbovePanMeters;
  const eyeZ = sz + fz * forwardClearanceMeters;

  const pitchFocusPoint: readonly [number, number, number] = [0, 1.5, 0];
  const gazeVec = new THREE.Vector3(
    pitchFocusPoint[0] - eyeX,
    pitchFocusPoint[1] - eyeY,
    pitchFocusPoint[2] - eyeZ,
  ).normalize();

  // Place OrbitControls camera 8cm behind eyePivot looking straight through eyePosition (+gazeVec),
  // remaining cleanly forward of the chair backrest (-0.11m..0m) for zero-clipping head look rotation.
  const pivotRadius = 0.08;
  const initialCameraPosition: readonly [number, number, number] = [
    eyeX - gazeVec.x * pivotRadius,
    eyeY - gazeVec.y * pivotRadius,
    eyeZ - gazeVec.z * pivotRadius,
  ];

  return {
    eyePosition: [eyeX, eyeY, eyeZ],
    initialCameraPosition,
    headPivotTarget: [eyeX, eyeY, eyeZ],
    pitchFocusPoint,
    forwardDirection: seat.forwardDirection,
    fov: 54,
  };
}

/**
 * Clamps the spectator's OrbitControls head-pivot vector `(camera.position - target)` to
 * comfortable horizontal (+/- 62 deg) and vertical (-30 deg down to +22 deg up) gaze limits
 * relative to the seat's true pitch-facing normal, without +/- PI discontinuities.
 */
export function clampSpectatorHeadLookOffset(
  offset: THREE.Vector3,
  forwardDirection: readonly [number, number, number],
  pivotRadius = 0.08,
): void {
  // camera looks along lookDir = -offset
  const look = offset.clone().negate().normalize();
  const baseX = forwardDirection[0];
  const baseZ = forwardDirection[2];
  const baseHorizLen = Math.hypot(baseX, baseZ) || 1;
  const bx = baseX / baseHorizLen;
  const bz = baseZ / baseHorizLen;

  const horizLen = Math.hypot(look.x, look.z) || 1e-5;
  const hx = look.x / horizLen;
  const hz = look.z / horizLen;

  // Signed horizontal yaw angle between look direction (hx, hz) and seat forward (bx, bz)
  const dot = THREE.MathUtils.clamp(bx * hx + bz * hz, -1, 1);
  const cross = bx * hz - bz * hx;
  const yaw = THREE.MathUtils.clamp(Math.atan2(cross, dot), -1.08, 1.08);

  const clampedPitch = THREE.MathUtils.clamp(Math.asin(THREE.MathUtils.clamp(look.y, -1, 1)), -0.52, 0.38);

  const cosPitch = Math.cos(clampedPitch);
  const rotHorizX = bx * Math.cos(yaw) - bz * Math.sin(yaw);
  const rotHorizZ = bx * Math.sin(yaw) + bz * Math.cos(yaw);

  const clampedLookX = rotHorizX * cosPitch;
  const clampedLookY = Math.sin(clampedPitch);
  const clampedLookZ = rotHorizZ * cosPitch;

  offset.set(
    -clampedLookX * pivotRadius,
    -clampedLookY * pivotRadius,
    -clampedLookZ * pivotRadius,
  );
}

export interface NmsSeatBayBucket {
  readonly bayIndex: number;
  readonly box: THREE.Box3;
  readonly localIndices: readonly number[];
}

export interface NmsSeatSpatialIndex {
  readonly overallBox: THREE.Box3;
  readonly buckets: readonly NmsSeatBayBucket[];
}

/**
 * Builds a tight 2-level Axis-Aligned Bounding Box (AABB) spatial index per bay
 * inside a quadrant seat batch so pointer raycasting skips 95%+ of seats cleanly.
 */
export function buildSeatSpatialIndex(
  seats: readonly NmsSeatSelectionRecord[],
): NmsSeatSpatialIndex {
  const byBay = new Map<number, number[]>();
  const overallBox = new THREE.Box3();

  for (let i = 0; i < seats.length; i++) {
    const s = seats[i];
    let list = byBay.get(s.bayIndex);
    if (!list) {
      list = [];
      byBay.set(s.bayIndex, list);
    }
    list.push(i);
  }

  const buckets: NmsSeatBayBucket[] = [];
  const pt = new THREE.Vector3();

  byBay.forEach((indices, bayIndex) => {
    const box = new THREE.Box3();
    for (let k = 0; k < indices.length; k++) {
      const pos = seats[indices[k]].worldPosition;
      pt.set(pos[0], pos[1], pos[2]);
      box.expandByPoint(pt);
    }
    // Pad tightly around physical chair dimensions (0.48m W x 0.66m H x 0.36m D)
    box.min.addScalar(-0.45);
    box.max.add(new THREE.Vector3(0.45, 0.85, 0.45));
    overallBox.union(box);
    buckets.push({ bayIndex, box, localIndices: indices });
  });

  return { overallBox, buckets };
}

const _invMatrix = new THREE.Matrix4();
const _meshInvMatrix = new THREE.Matrix4();
const _instMatrix = new THREE.Matrix4();
const _worldMatrix = new THREE.Matrix4();
const _meshLocalRay = new THREE.Ray();
const _seatLocalRay = new THREE.Ray();
const _seatLocalBox = new THREE.Box3(
  new THREE.Vector3(-0.26, -0.02, -0.18),
  new THREE.Vector3(0.26, 0.68, 0.36),
);
const _hitResults: THREE.Intersection[] = [];

/**
 * Spatial-bucket accelerated raycast for Three.js InstancedMesh seats:
 * tests quadrant AABB -> ~12 bay AABBs -> compact seat AABB -> LOD 3 proxy mesh triangles.
 */
export function raycastQuadrantSeatsAccelerated(
  instancedMesh: THREE.InstancedMesh,
  spatialIndex: NmsSeatSpatialIndex,
  proxyMesh: THREE.Mesh,
  raycaster: THREE.Raycaster,
  intersects: THREE.Intersection[],
): void {
  if (spatialIndex.buckets.length === 0) return;

  _meshInvMatrix.copy(instancedMesh.matrixWorld).invert();
  _meshLocalRay.copy(raycaster.ray).applyMatrix4(_meshInvMatrix);

  if (!_meshLocalRay.intersectsBox(spatialIndex.overallBox)) return;

  for (let b = 0; b < spatialIndex.buckets.length; b++) {
    const bucket = spatialIndex.buckets[b];
    if (!_meshLocalRay.intersectsBox(bucket.box)) continue;

    const indices = bucket.localIndices;
    for (let k = 0; k < indices.length; k++) {
      const instanceId = indices[k];
      instancedMesh.getMatrixAt(instanceId, _instMatrix);
      _worldMatrix.multiplyMatrices(instancedMesh.matrixWorld, _instMatrix);
      _invMatrix.copy(_worldMatrix).invert();

      _seatLocalRay.copy(raycaster.ray).applyMatrix4(_invMatrix);
      if (!_seatLocalRay.intersectsBox(_seatLocalBox)) continue;

      proxyMesh.matrixWorld.copy(_worldMatrix);
      _hitResults.length = 0;
      proxyMesh.raycast(raycaster, _hitResults);
      for (let h = 0; h < _hitResults.length; h++) {
        const hit = _hitResults[h];
        hit.instanceId = instanceId;
        hit.object = instancedMesh;
        intersects.push(hit);
      }
    }
  }
}
