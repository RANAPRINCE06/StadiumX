import { memo, useCallback, useEffect, useMemo, useRef } from 'react';
import type { ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  NMS_ARCHITECTURAL_SPEC,
  NMS_STAND_SECTORS,
  type NmsArchitecturalZoneId,
  type NmsLightingPresetId,
  type NmsStandSectorSpec,
} from '../nmsArchitectData';
import type { NmsLodTier } from '../utils/lodUtils';
import type { NmsProceduralTextureSet } from '../utils/proceduralTextures';
import {
  buildSeatSpatialIndex,
  generateNmsSeatCatalog,
  NMS_QUADRANT_IDS,
  partitionSeatCatalogByQuadrant,
  pickNmsSeatByInstanceId,
  raycastQuadrantSeatsAccelerated,
  resolveQuadrantFromTheta,
  type NmsQuadrantId,
  type NmsSeatSelectionRecord,
} from '../utils/seatSelectionUtils';

interface SeatingBowlProps {
  showLowerBowl: boolean;
  showUpperBowl: boolean;
  lightingMode: NmsLightingPresetId;
  lodTier: NmsLodTier;
  quadrantLods?: Readonly<Record<NmsQuadrantId, NmsLodTier>>;
  textures: NmsProceduralTextureSet;
  selectedZoneId: NmsArchitecturalZoneId | null;
  selectedSectorId?: string | null;
  selectedSeat?: NmsSeatSelectionRecord | null;
  hoveredSeat?: NmsSeatSelectionRecord | null;
  selectionEnabled?: boolean;
  hoverPickingEnabled?: boolean;
  isOrbitDragging?: boolean;
  onSelectZone: (zone: NmsArchitecturalZoneId) => void;
  onHoverSeat?: (seat: NmsSeatSelectionRecord | null) => void;
  onSelectSeat?: (seat: NmsSeatSelectionRecord) => void;
}

/**
 * Generates an elliptical concrete terraced tier geometry with radial steps
 * and a clean exterior raker backing shell.
 */
function buildEllipticalTerracedTier(params: {
  innerRadiusX: number;
  outerRadiusX: number;
  aspectZ: number;
  startY: number;
  endY: number;
  steps: number;
  radialSegments: number;
}): THREE.BufferGeometry {
  const {
    innerRadiusX,
    outerRadiusX,
    aspectZ,
    startY,
    endY,
    steps,
    radialSegments,
  } = params;

  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const profile: Array<[number, number]> = [];
  profile.push([innerRadiusX, 0]);
  profile.push([innerRadiusX, startY]);

  for (let s = 0; s < steps; s++) {
    const t0 = s / steps;
    const t1 = (s + 1) / steps;
    const r0 = innerRadiusX + (outerRadiusX - innerRadiusX) * t0;
    const r1 = innerRadiusX + (outerRadiusX - innerRadiusX) * t1;
    const y1 = startY + (endY - startY) * t1;
    profile.push([r0, y1]);
    profile.push([r1, y1]);
    if (s === steps - 1) {
      profile.push([outerRadiusX + 2.2, y1 + 0.6]);
      profile.push([outerRadiusX + 2.8, startY - 1.2]);
      profile.push([innerRadiusX, 0]);
    }
  }

  const pLen = profile.length;
  for (let i = 0; i <= radialSegments; i++) {
    const theta = (i / radialSegments) * Math.PI * 2;
    const cos = Math.cos(theta);
    const sin = Math.sin(theta);

    for (let j = 0; j < pLen; j++) {
      const [rx, y] = profile[j];
      positions.push(cos * rx, y, sin * (rx * aspectZ));
      normals.push(cos, 0.35, sin);
      uvs.push((i / radialSegments) * 24, j / pLen);
    }
  }

  for (let i = 0; i < radialSegments; i++) {
    for (let j = 0; j < pLen - 1; j++) {
      const a = i * pLen + j;
      const b = (i + 1) * pLen + j;
      const c = (i + 1) * pLen + (j + 1);
      const d = i * pLen + (j + 1);
      indices.push(a, b, d, b, c, d);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Creates a smooth ring ribbon geometry between inner & outer elliptical curves at constant elevation Y.
 */
function buildEllipticalRingBelt(params: {
  innerRadiusX: number;
  outerRadiusX: number;
  aspectZ: number;
  bottomY: number;
  topY: number;
  radialSegments: number;
}): THREE.BufferGeometry {
  const { innerRadiusX, outerRadiusX, aspectZ, bottomY, topY, radialSegments } = params;
  const profile: Array<[number, number]> = [
    [innerRadiusX, bottomY],
    [outerRadiusX, bottomY],
    [outerRadiusX, topY],
    [innerRadiusX, topY],
    [innerRadiusX, bottomY],
  ];
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const pLen = profile.length;

  for (let i = 0; i <= radialSegments; i++) {
    const theta = (i / radialSegments) * Math.PI * 2;
    const cos = Math.cos(theta);
    const sin = Math.sin(theta);
    for (let j = 0; j < pLen; j++) {
      const [r, y] = profile[j];
      positions.push(cos * r, y, sin * r * aspectZ);
      uvs.push((i / radialSegments) * 24, j / (pLen - 1));
    }
  }
  for (let i = 0; i < radialSegments; i++) {
    for (let j = 0; j < pLen - 1; j++) {
      const a = i * pLen + j;
      const b = (i + 1) * pLen + j;
      const c = (i + 1) * pLen + (j + 1);
      const d = i * pLen + (j + 1);
      indices.push(a, b, d, b, c, d);
    }
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

function mergeNormalizedParts(
  parts: THREE.BufferGeometry[],
  fallbackSize: [number, number, number],
): THREE.BufferGeometry {
  const normalized = parts.map((part) => {
    const nonIndexed = part.index ? part.toNonIndexed() : part;
    if (nonIndexed !== part) part.dispose();
    return nonIndexed;
  });
  const merged = mergeGeometries(normalized, false);
  normalized.forEach((p) => p.dispose());
  return merged ?? new THREE.BoxGeometry(...fallbackSize);
}

/**
 * Contoured armless injection-molded polypropylene spectator chair prototype (1:1 meters),
 * tuned for low triangle budgets while preserving sculpted silhouette & physical depth:
 * - LOD 1: Smooth curved petal/shield backrest (`curveSegments: 2`) with concave wrap,
 *   rear stiffening rib, lower hinge knuckle, and dished waterfall seat pan (~124 tris).
 * - LOD 2: Streamlined curved shell (`curveSegments: 1`) without rear rib/hinge (~54 tris).
 * - LOD 3: Lightweight low-poly L-wedge silhouette (24 tris) + raycast proxy geometry.
 */
export function buildSpectatorChairShellGeometry(lod: NmsLodTier): THREE.BufferGeometry {
  if (lod === 3) {
    const parts: THREE.BufferGeometry[] = [];
    const pan = new THREE.BoxGeometry(0.45, 0.045, 0.34);
    pan.translate(0, 0.22, 0.14);
    parts.push(pan);

    const back = new THREE.BoxGeometry(0.46, 0.42, 0.042);
    back.rotateX(-0.19);
    back.translate(0, 0.44, -0.11);
    parts.push(back);

    return mergeNormalizedParts(parts, [0.46, 0.64, 0.38]);
  }

  const parts: THREE.BufferGeometry[] = [];
  const curveSegments = lod === 1 ? 2 : 1;

  // Tapered petal backrest profile with smooth rounded top shoulders (no armrests)
  const backShape = new THREE.Shape();
  backShape.moveTo(-0.16, 0.0);
  backShape.lineTo(0.16, 0.0);
  backShape.quadraticCurveTo(0.22, 0.14, 0.23, 0.29);
  backShape.quadraticCurveTo(0.23, 0.39, 0.15, 0.415);
  backShape.quadraticCurveTo(0.0, 0.435, -0.15, 0.415);
  backShape.quadraticCurveTo(-0.23, 0.39, -0.23, 0.29);
  backShape.quadraticCurveTo(-0.22, 0.14, -0.16, 0.0);

  const backrest = new THREE.ExtrudeGeometry(backShape, {
    depth: 0.032,
    bevelEnabled: false,
    curveSegments,
  });

  // Concave ergonomic wrap-around curve so backrest cups the spectator's back
  const backPos = backrest.attributes.position;
  for (let i = 0; i < backPos.count; i++) {
    const vx = backPos.getX(i);
    const wrapZ = Math.pow(Math.min(1, Math.abs(vx) / 0.24), 2) * 0.052;
    backPos.setZ(i, backPos.getZ(i) + wrapZ);
  }
  backrest.rotateX(-0.19);
  backrest.translate(0, 0.235, -0.105);
  backrest.computeVertexNormals();
  parts.push(backrest);

  // Rounded-corner injection-molded seat pan (front facing +Z toward pitch)
  const panShape = new THREE.Shape();
  const pw = 0.22;
  const pd = 0.33;
  const pr = 0.055;
  panShape.moveTo(-pw + 0.02, 0);
  panShape.lineTo(pw - 0.02, 0);
  panShape.quadraticCurveTo(pw, 0, pw, 0.03);
  panShape.lineTo(pw, pd - pr);
  panShape.quadraticCurveTo(pw, pd, pw - pr, pd);
  panShape.lineTo(-pw + pr, pd);
  panShape.quadraticCurveTo(-pw, pd, -pw, pd - pr);
  panShape.lineTo(-pw, 0.03);
  panShape.quadraticCurveTo(-pw, 0, -pw + 0.02, 0);

  const seatPan = new THREE.ExtrudeGeometry(panShape, {
    depth: 0.034,
    bevelEnabled: false,
    curveSegments,
  });
  seatPan.rotateX(Math.PI / 2);
  const panPos = seatPan.attributes.position;
  for (let i = 0; i < panPos.count; i++) {
    const vx = panPos.getX(i);
    const vy = panPos.getY(i);
    const dish = Math.max(0, 0.015 - vx * vx * 0.28);
    panPos.setY(i, vy - dish);
  }
  seatPan.rotateX(-0.04);
  seatPan.translate(0, 0.225, -0.02);
  seatPan.computeVertexNormals();
  parts.push(seatPan);

  if (lod === 1) {
    // Molded rear structural spine rib & lower hinge pivot bar
    const spine = new THREE.BoxGeometry(0.055, 0.27, 0.024);
    spine.rotateX(-0.19);
    spine.translate(0, 0.41, -0.142);
    parts.push(spine);

    const hingeBar = new THREE.CylinderGeometry(0.016, 0.016, 0.28, 5);
    hingeBar.rotateZ(Math.PI / 2);
    hingeBar.translate(0, 0.205, -0.075);
    parts.push(hingeBar);
  }

  return mergeNormalizedParts(parts, [0.46, 0.64, 0.38]);
}

/**
 * Separate powder-coated galvanized steel riser mounting bracket & leg assembly (LOD 1)
 * rendered only in the active close-up quadrant (60 tris per chair).
 */
export function buildSeatRiserBracketGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  [-0.14, 0.14].forEach((lx) => {
    const leg = new THREE.BoxGeometry(0.034, 0.205, 0.044);
    leg.translate(lx, 0.102, -0.075);
    parts.push(leg);

    const foot = new THREE.BoxGeometry(0.072, 0.022, 0.1);
    foot.translate(lx, 0.011, -0.09);
    parts.push(foot);
  });

  // Cross-tie structural steel bar linking both riser legs under seat pan
  const tie = new THREE.BoxGeometry(0.3, 0.028, 0.036);
  tie.translate(0, 0.175, -0.075);
  parts.push(tie);

  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return merged ?? new THREE.BoxGeometry(0.32, 0.2, 0.26);
}

/**
 * Wider padded VIP & Hospitality Club armchair prototype for Adani Pavilion & corporate deck.
 */
export function buildVipClubReclinerPrototype(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const base = new THREE.BoxGeometry(0.74, 0.18, 0.56);
  base.translate(0, 0.22, 0.08);
  parts.push(base);

  const back = new THREE.BoxGeometry(0.72, 0.66, 0.14);
  back.rotateX(-0.18);
  back.translate(0, 0.58, -0.18);
  parts.push(back);

  const leftArm = new THREE.BoxGeometry(0.09, 0.28, 0.52);
  leftArm.translate(-0.36, 0.36, 0.06);
  parts.push(leftArm);

  const rightArm = new THREE.BoxGeometry(0.09, 0.28, 0.52);
  rightArm.translate(0.36, 0.36, 0.06);
  parts.push(rightArm);

  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return merged ?? new THREE.BoxGeometry(0.78, 0.85, 0.62);
}

function angularDiffDeg(thetaRad: number, targetDeg: number): number {
  const deg = ((thetaRad * 180) / Math.PI + 360) % 360;
  const t = ((targetDeg % 360) + 360) % 360;
  const diff = Math.abs(deg - t);
  return Math.min(diff, 360 - diff);
}

interface QuadrantSeatBatchProps {
  seats: readonly NmsSeatSelectionRecord[];
  quadrantLod: NmsLodTier;
  seatProto: THREE.BufferGeometry;
  pickingProxyGeom: THREE.BufferGeometry;
  bracketProto: THREE.BufferGeometry;
  seatMaterial: THREE.MeshStandardMaterial;
  bracketMaterial: THREE.MeshStandardMaterial;
  selectedSector: NmsStandSectorSpec | null;
  selectionEnabled: boolean;
  hoverPickingEnabled: boolean;
  isOrbitDragging: boolean;
  onPointerDown: (e: ThreeEvent<PointerEvent>) => void;
  onPointerMove: (e: ThreeEvent<PointerEvent>, seats: readonly NmsSeatSelectionRecord[]) => void;
  onPointerOut: () => void;
  onClick: (e: ThreeEvent<MouseEvent>, seats: readonly NmsSeatSelectionRecord[]) => void;
}

const QuadrantSeatBatch = memo(function QuadrantSeatBatch({
  seats,
  quadrantLod,
  seatProto,
  pickingProxyGeom,
  bracketProto,
  seatMaterial,
  bracketMaterial,
  selectedSector,
  selectionEnabled,
  hoverPickingEnabled,
  isOrbitDragging,
  onPointerDown,
  onPointerMove,
  onPointerOut,
  onClick,
}: QuadrantSeatBatchProps) {
  const seatsRef = useRef<THREE.InstancedMesh | null>(null);
  const bracketsRef = useRef<THREE.InstancedMesh | null>(null);
  const spatialIndex = useMemo(() => buildSeatSpatialIndex(seats), [seats]);
  const proxyMesh = useMemo(
    () => new THREE.Mesh(pickingProxyGeom, seatMaterial),
    [pickingProxyGeom, seatMaterial],
  );

  // Install 2-level bay AABB + LOD 3 proxy raycast so hover picking runs in sub-millisecond time
  useEffect(() => {
    const mesh = seatsRef.current;
    if (!mesh) return;
    mesh.raycast = (raycaster, intersects) => {
      if (!selectionEnabled) return;
      raycastQuadrantSeatsAccelerated(mesh, spatialIndex, proxyMesh, raycaster, intersects);
    };
  }, [proxyMesh, spatialIndex, selectionEnabled, quadrantLod]);

  // Populate instance matrices once per quadrant mount/LOD geometry change + tight bounds for frustum culling
  useEffect(() => {
    const mesh = seatsRef.current;
    if (!mesh || seats.length === 0) return;
    const dummy = new THREE.Object3D();
    for (let i = 0; i < seats.length; i++) {
      const item = seats[i];
      dummy.position.set(
        item.worldPosition[0],
        item.worldPosition[1],
        item.worldPosition[2],
      );
      dummy.rotation.set(0, item.rotY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      if (bracketsRef.current && quadrantLod === 1) {
        bracketsRef.current.setMatrixAt(i, dummy.matrix);
      }
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingBox();
    mesh.computeBoundingSphere();

    if (bracketsRef.current && quadrantLod === 1) {
      bracketsRef.current.instanceMatrix.needsUpdate = true;
      bracketsRef.current.computeBoundingBox();
      bracketsRef.current.computeBoundingSphere();
    }
  }, [seats, quadrantLod]);

  // Update only instance colors when selected sector changes (skips all matrix recomputation)
  useEffect(() => {
    const mesh = seatsRef.current;
    if (!mesh || seats.length === 0) return;
    const color = new THREE.Color();
    const highlightColor = new THREE.Color('#34d399');

    for (let i = 0; i < seats.length; i++) {
      const item = seats[i];
      const inSelectedSector =
        selectedSector !== null && angularDiffDeg(item.theta, selectedSector.angleDeg) <= 22;
      if (inSelectedSector) {
        mesh.setColorAt(i, highlightColor);
      } else {
        color.setHex(item.colorHex);
        mesh.setColorAt(i, color);
      }
    }
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [seats, selectedSector, quadrantLod]);

  if (seats.length === 0) return null;

  const enableHoverHandlers = selectionEnabled && hoverPickingEnabled && !isOrbitDragging;

  return (
    <group>
      <instancedMesh
        key={`q-seats-${quadrantLod}`}
        ref={seatsRef}
        args={[seatProto, seatMaterial, seats.length]}
        receiveShadow
        onPointerDown={selectionEnabled ? onPointerDown : undefined}
        onPointerMove={enableHoverHandlers ? (e) => onPointerMove(e, seats) : undefined}
        onPointerOut={enableHoverHandlers ? onPointerOut : undefined}
        onClick={selectionEnabled ? (e) => onClick(e, seats) : undefined}
      />
      {quadrantLod === 1 && (
        <instancedMesh
          ref={bracketsRef}
          args={[bracketProto, bracketMaterial, seats.length]}
        />
      )}
    </group>
  );
});

/**
 * Renders Narendra Modi Stadium's massive 2-tier precast concrete bowl with:
 * - Frustum-culled quadrant-partitioned molded polypropylene spectator chairs across 3 LODs
 * - Separate galvanized steel riser mounting brackets in active LOD 1 quadrants
 * - 48 radial staircase handrails, block curbs & 48 recessed vomitory tunnel entrances
 * - Accessible wheelchair promenade, glazed corporate suites & VIP Club recliners
 * - Adani South Pavilion complex + twin upper-bowl HD Jumbo LED Video Walls
 */
function SeatingBowlComponent({
  showLowerBowl,
  showUpperBowl,
  lightingMode,
  lodTier,
  quadrantLods,
  textures,
  selectedZoneId,
  selectedSectorId = null,
  selectedSeat = null,
  hoveredSeat = null,
  selectionEnabled = true,
  hoverPickingEnabled = true,
  isOrbitDragging = false,
  onSelectZone,
  onHoverSeat,
  onSelectSeat,
}: SeatingBowlProps) {
  const g = NMS_ARCHITECTURAL_SPEC.geometry;

  const vipSeatsRef = useRef<THREE.InstancedMesh | null>(null);
  const lowerStairRailsRef = useRef<THREE.InstancedMesh | null>(null);
  const upperStairRailsRef = useRef<THREE.InstancedMesh | null>(null);
  const lowerRailPostRef = useRef<THREE.InstancedMesh | null>(null);
  const upperRailPostRef = useRef<THREE.InstancedMesh | null>(null);
  const lowerSectionDividerRef = useRef<THREE.InstancedMesh | null>(null);
  const upperSectionDividerRef = useRef<THREE.InstancedMesh | null>(null);
  const lowerVomitoryRef = useRef<THREE.InstancedMesh | null>(null);
  const upperVomitoryRef = useRef<THREE.InstancedMesh | null>(null);
  const lowerVomThroatRef = useRef<THREE.InstancedMesh | null>(null);
  const upperVomThroatRef = useRef<THREE.InstancedMesh | null>(null);
  const vomPortalSignRef = useRef<THREE.InstancedMesh | null>(null);
  const vomCheekWallRef = useRef<THREE.InstancedMesh | null>(null);
  const vomAccessStairsRef = useRef<THREE.InstancedMesh | null>(null);
  const wheelchairBayRef = useRef<THREE.InstancedMesh | null>(null);
  const suiteInteriorPodRef = useRef<THREE.InstancedMesh | null>(null);
  const suiteDiningTableRef = useRef<THREE.InstancedMesh | null>(null);
  const rakerFinsRef = useRef<THREE.InstancedMesh | null>(null);
  const mullionRef = useRef<THREE.InstancedMesh | null>(null);

  const pointerDownScreenRef = useRef<{ x: number; y: number } | null>(null);
  const lastHoverScreenRef = useRef<{ x: number; y: number }>({ x: -999, y: -999 });
  const hoverRafRef = useRef<number | null>(null);
  const pendingHoverSeatRef = useRef<NmsSeatSelectionRecord | null>(null);
  const prevCursorRef = useRef<string>('');
  const isHoveringSeatRef = useRef<boolean>(false);

  const isBowlHighlighted = selectedZoneId === 'seating_bowl';
  const isSuiteHighlighted = selectedZoneId === 'pavilion_suites';

  const selectedSector = useMemo(
    () => NMS_STAND_SECTORS.find((s) => s.id === selectedSectorId) ?? null,
    [selectedSectorId],
  );

  const geometries = useMemo(() => {
    const lowerBowlGeom = buildEllipticalTerracedTier({
      innerRadiusX: g.lowerBowlInnerRadiusX,
      outerRadiusX: g.lowerBowlOuterRadiusX,
      aspectZ: g.bowlAspectZ,
      startY: g.lowerBowlStartY,
      endY: g.lowerBowlEndY,
      steps: g.lowerBowlStepCount,
      radialSegments: 144,
    });

    const upperBowlGeom = buildEllipticalTerracedTier({
      innerRadiusX: g.upperBowlInnerRadiusX,
      outerRadiusX: g.upperBowlOuterRadiusX,
      aspectZ: g.bowlAspectZ,
      startY: g.upperBowlStartY,
      endY: g.upperBowlEndY,
      steps: g.upperBowlStepCount,
      radialSegments: 144,
    });

    const midConcourseGeom = buildEllipticalRingBelt({
      innerRadiusX: g.lowerBowlOuterRadiusX - 2.0,
      outerRadiusX: g.upperBowlOuterRadiusX + 1.5,
      aspectZ: g.bowlAspectZ,
      bottomY: g.concourseDeckY - 0.8,
      topY: g.concourseDeckY + 0.5,
      radialSegments: 144,
    });

    const corporateGlassGeom = buildEllipticalRingBelt({
      innerRadiusX: g.lowerBowlOuterRadiusX - 0.6,
      outerRadiusX: g.lowerBowlOuterRadiusX + 12.5,
      aspectZ: g.bowlAspectZ,
      bottomY: g.corporateBoxBottomY,
      topY: g.corporateBoxTopY,
      radialSegments: 144,
    });

    const accessibleRailGeom = buildEllipticalRingBelt({
      innerRadiusX: g.lowerBowlOuterRadiusX - 1.9,
      outerRadiusX: g.lowerBowlOuterRadiusX - 1.55,
      aspectZ: g.bowlAspectZ,
      bottomY: g.concourseDeckY + 0.5,
      topY: g.concourseDeckY + 1.65,
      radialSegments: 144,
    });

    const ledFasciaGeom = buildEllipticalRingBelt({
      innerRadiusX: g.upperBowlInnerRadiusX - 0.8,
      outerRadiusX: g.upperBowlInnerRadiusX,
      aspectZ: g.bowlAspectZ,
      bottomY: g.upperBowlStartY - 1.4,
      topY: g.upperBowlStartY + 0.1,
      radialSegments: 144,
    });

    const balustradeGeom = buildEllipticalRingBelt({
      innerRadiusX: g.lowerBowlInnerRadiusX - 0.35,
      outerRadiusX: g.lowerBowlInnerRadiusX + 0.1,
      aspectZ: g.bowlAspectZ,
      bottomY: g.lowerBowlStartY,
      topY: g.lowerBowlStartY + 1.25,
      radialSegments: 144,
    });

    const concreteFrontWallGeom = buildEllipticalRingBelt({
      innerRadiusX: g.lowerBowlInnerRadiusX - 0.55,
      outerRadiusX: g.lowerBowlInnerRadiusX + 0.05,
      aspectZ: g.bowlAspectZ,
      bottomY: 0,
      topY: g.lowerBowlStartY + 0.1,
      radialSegments: 144,
    });

    const upperTierRetainingGeom = buildEllipticalRingBelt({
      innerRadiusX: g.upperBowlOuterRadiusX + 0.8,
      outerRadiusX: g.upperBowlOuterRadiusX + 2.2,
      aspectZ: g.bowlAspectZ,
      bottomY: g.upperBowlEndY - 0.6,
      topY: g.upperBowlEndY + 1.5,
      radialSegments: 144,
    });

    const seatProtoLod1 = buildSpectatorChairShellGeometry(1);
    const seatProtoLod2 = buildSpectatorChairShellGeometry(2);
    const seatProtoLod3 = buildSpectatorChairShellGeometry(3);
    const seatBracketProto = buildSeatRiserBracketGeometry();
    const vipProto = buildVipClubReclinerPrototype();

    return {
      lowerBowlGeom,
      upperBowlGeom,
      midConcourseGeom,
      corporateGlassGeom,
      accessibleRailGeom,
      ledFasciaGeom,
      balustradeGeom,
      concreteFrontWallGeom,
      upperTierRetainingGeom,
      seatProtoLod1,
      seatProtoLod2,
      seatProtoLod3,
      seatBracketProto,
      vipProto,
    };
  }, [g]);

  useEffect(() => {
    return () => {
      Object.values(geometries).forEach((geom) => geom.dispose());
    };
  }, [geometries]);

  const materials = useMemo(() => {
    const seatMaterial = new THREE.MeshStandardMaterial({
      roughness: 0.44,
      metalness: 0.04,
    });
    const bracketMaterial = new THREE.MeshStandardMaterial({
      color: '#263140',
      bumpMap: textures.brushedSteelBumpTexture ?? undefined,
      bumpScale: 0.015,
      metalness: 0.74,
      roughness: 0.34,
    });
    return { seatMaterial, bracketMaterial };
  }, [textures.brushedSteelBumpTexture]);

  useEffect(() => {
    return () => {
      materials.seatMaterial.dispose();
      materials.bracketMaterial.dispose();
    };
  }, [materials]);

  const effectiveQuadrantLods: Readonly<Record<NmsQuadrantId, NmsLodTier>> = quadrantLods ?? {
    E: lodTier,
    S: lodTier,
    W: lodTier,
    N: lodTier,
  };

  const getProtoForLod = useCallback(
    (tier: NmsLodTier) =>
      tier === 1
        ? geometries.seatProtoLod1
        : tier === 2
          ? geometries.seatProtoLod2
          : geometries.seatProtoLod3,
    [geometries],
  );

  const hoveredSeatProto = hoveredSeat
    ? getProtoForLod(effectiveQuadrantLods[resolveQuadrantFromTheta(hoveredSeat.theta)])
    : geometries.seatProtoLod2;

  const selectedSeatProto = selectedSeat
    ? getProtoForLod(effectiveQuadrantLods[resolveQuadrantFromTheta(selectedSeat.theta)])
    : geometries.seatProtoLod2;

  const lowerSeatsByQuadrant = useMemo(
    () => partitionSeatCatalogByQuadrant(generateNmsSeatCatalog('LOWER')),
    [],
  );
  const upperSeatsByQuadrant = useMemo(
    () => partitionSeatCatalogByQuadrant(generateNmsSeatCatalog('UPPER')),
    [],
  );

  // Safe cursor restoration + rAF hover cleanup on unmount, drag start, or bowl toggle
  useEffect(() => {
    const restoreCursor = () => {
      if (hoverRafRef.current !== null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(hoverRafRef.current);
        hoverRafRef.current = null;
      }
      if (typeof document !== 'undefined' && isHoveringSeatRef.current) {
        document.body.style.cursor = prevCursorRef.current || '';
        isHoveringSeatRef.current = false;
      }
      onHoverSeat?.(null);
    };

    if (!selectionEnabled || !hoverPickingEnabled || isOrbitDragging || (!showLowerBowl && !showUpperBowl)) {
      restoreCursor();
    }

    return () => {
      if (hoverRafRef.current !== null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(hoverRafRef.current);
        hoverRafRef.current = null;
      }
      if (typeof document !== 'undefined' && isHoveringSeatRef.current) {
        document.body.style.cursor = prevCursorRef.current || '';
        isHoveringSeatRef.current = false;
      }
    };
  }, [selectionEnabled, hoverPickingEnabled, isOrbitDragging, showLowerBowl, showUpperBowl, onHoverSeat]);

  const handleSeatPointerDown = useCallback((e: ThreeEvent<PointerEvent>) => {
    pointerDownScreenRef.current = { x: e.clientX, y: e.clientY };
  }, []);

  const handleSeatPointerMove = useCallback(
    (e: ThreeEvent<PointerEvent>, catalog: readonly NmsSeatSelectionRecord[]) => {
      if (!selectionEnabled || !hoverPickingEnabled || isOrbitDragging || e.buttons !== 0) {
        return;
      }
      e.stopPropagation();

      const dx = e.clientX - lastHoverScreenRef.current.x;
      const dy = e.clientY - lastHoverScreenRef.current.y;
      if (dx * dx + dy * dy < 9) return; // Skip micro-jitter (< 3px)
      lastHoverScreenRef.current.x = e.clientX;
      lastHoverScreenRef.current.y = e.clientY;

      const seat = pickNmsSeatByInstanceId(catalog, e.instanceId);
      pendingHoverSeatRef.current = seat;

      if (seat && typeof document !== 'undefined' && !isHoveringSeatRef.current) {
        prevCursorRef.current = document.body.style.cursor;
        document.body.style.cursor = 'pointer';
        isHoveringSeatRef.current = true;
      }

      if (hoverRafRef.current === null && typeof requestAnimationFrame === 'function') {
        hoverRafRef.current = requestAnimationFrame(() => {
          hoverRafRef.current = null;
          onHoverSeat?.(pendingHoverSeatRef.current);
        });
      } else if (typeof requestAnimationFrame !== 'function') {
        onHoverSeat?.(seat);
      }
    },
    [selectionEnabled, hoverPickingEnabled, isOrbitDragging, onHoverSeat],
  );

  const handleSeatPointerOut = useCallback(() => {
    if (hoverRafRef.current !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(hoverRafRef.current);
      hoverRafRef.current = null;
    }
    pendingHoverSeatRef.current = null;
    if (typeof document !== 'undefined' && isHoveringSeatRef.current) {
      document.body.style.cursor = prevCursorRef.current || '';
      isHoveringSeatRef.current = false;
    }
    onHoverSeat?.(null);
  }, [onHoverSeat]);

  const handleSeatClick = useCallback(
    (e: ThreeEvent<MouseEvent>, catalog: readonly NmsSeatSelectionRecord[]) => {
      if (!selectionEnabled) return;
      if (pointerDownScreenRef.current) {
        const dx = e.clientX - pointerDownScreenRef.current.x;
        const dy = e.clientY - pointerDownScreenRef.current.y;
        if (Math.hypot(dx, dy) > 5) return;
      }
      const seat = pickNmsSeatByInstanceId(catalog, e.instanceId);
      if (seat) {
        e.stopPropagation();
        onSelectSeat?.(seat);
      }
    },
    [selectionEnabled, onSelectSeat],
  );

  // 192 VIP Club Recliners on Mid-Concourse Terrace & South Adani Members Balcony
  const vipSeatCount = 192;
  useEffect(() => {
    const vip = vipSeatsRef.current;
    if (!vip || !showLowerBowl) return;
    const dummy = new THREE.Object3D();
    for (let i = 0; i < vipSeatCount; i++) {
      const theta = (i / vipSeatCount) * Math.PI * 2;
      const rx = g.lowerBowlOuterRadiusX - 0.35;
      const x = Math.cos(theta) * rx;
      const z = Math.sin(theta) * rx * g.bowlAspectZ;
      dummy.position.set(x, g.concourseDeckY + 0.6, z);
      dummy.rotation.set(0, Math.atan2(-x, -z), 0);
      dummy.scale.set(1.15, 1.15, 1.15);
      dummy.updateMatrix();
      vip.setMatrixAt(i, dummy.matrix);
    }
    vip.instanceMatrix.needsUpdate = true;
    vip.computeBoundingSphere();
  }, [g, showLowerBowl]);

  useEffect(() => {
    const bays = g.structuralBayCount;
    const dummy = new THREE.Object3D();

    const orientSegment = (a: THREE.Vector3, b: THREE.Vector3) => {
      const mid = a.clone().add(b).multiplyScalar(0.5);
      const dir = b.clone().sub(a);
      const len = dir.length();
      dummy.position.copy(mid);
      dummy.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
      dummy.scale.set(1, len, 1);
      dummy.updateMatrix();
    };

    // Stair handrails, handrail vertical stanchions & raised concrete section divider curbs
    if (showLowerBowl) {
      for (let i = 0; i < bays; i++) {
        const theta = (i / bays) * Math.PI * 2;
        const pIn = new THREE.Vector3(
          Math.cos(theta) * (g.lowerBowlInnerRadiusX + 1.5),
          g.lowerBowlStartY + 1.0,
          Math.sin(theta) * (g.lowerBowlInnerRadiusX + 1.5) * g.bowlAspectZ,
        );
        const pOut = new THREE.Vector3(
          Math.cos(theta) * (g.lowerBowlOuterRadiusX - 1.5),
          g.lowerBowlEndY + 0.9,
          Math.sin(theta) * (g.lowerBowlOuterRadiusX - 1.5) * g.bowlAspectZ,
        );
        if (lowerStairRailsRef.current) {
          orientSegment(pIn, pOut);
          lowerStairRailsRef.current.setMatrixAt(i, dummy.matrix);
        }
        if (lowerSectionDividerRef.current) {
          const pInBase = pIn.clone().setY(g.lowerBowlStartY + 0.12);
          const pOutBase = pOut.clone().setY(g.lowerBowlEndY + 0.12);
          orientSegment(pInBase, pOutBase);
          lowerSectionDividerRef.current.setMatrixAt(i, dummy.matrix);
        }
        if (lowerRailPostRef.current && lodTier <= 2) {
          [0.12, 0.38, 0.64, 0.9].forEach((f, pIdx) => {
            const pt = pIn.clone().lerp(pOut, f);
            dummy.position.set(pt.x, pt.y - 0.45, pt.z);
            dummy.rotation.set(0, -theta, 0);
            dummy.scale.set(1, 1, 1);
            dummy.updateMatrix();
            lowerRailPostRef.current!.setMatrixAt(i * 4 + pIdx, dummy.matrix);
          });
        }
      }
      if (lowerStairRailsRef.current) lowerStairRailsRef.current.instanceMatrix.needsUpdate = true;
      if (lowerSectionDividerRef.current) lowerSectionDividerRef.current.instanceMatrix.needsUpdate = true;
      if (lowerRailPostRef.current && lodTier <= 2) lowerRailPostRef.current.instanceMatrix.needsUpdate = true;
    }

    if (showUpperBowl) {
      for (let i = 0; i < bays; i++) {
        const theta = (i / bays) * Math.PI * 2;
        const pIn = new THREE.Vector3(
          Math.cos(theta) * (g.upperBowlInnerRadiusX + 1.8),
          g.upperBowlStartY + 1.05,
          Math.sin(theta) * (g.upperBowlInnerRadiusX + 1.8) * g.bowlAspectZ,
        );
        const pOut = new THREE.Vector3(
          Math.cos(theta) * (g.upperBowlOuterRadiusX - 1.8),
          g.upperBowlEndY + 0.9,
          Math.sin(theta) * (g.upperBowlOuterRadiusX - 1.8) * g.bowlAspectZ,
        );
        if (upperStairRailsRef.current) {
          orientSegment(pIn, pOut);
          upperStairRailsRef.current.setMatrixAt(i, dummy.matrix);
        }
        if (upperSectionDividerRef.current) {
          const pInBase = pIn.clone().setY(g.upperBowlStartY + 0.12);
          const pOutBase = pOut.clone().setY(g.upperBowlEndY + 0.12);
          orientSegment(pInBase, pOutBase);
          upperSectionDividerRef.current.setMatrixAt(i, dummy.matrix);
        }
        if (upperRailPostRef.current && lodTier <= 2) {
          [0.12, 0.38, 0.64, 0.9].forEach((f, pIdx) => {
            const pt = pIn.clone().lerp(pOut, f);
            dummy.position.set(pt.x, pt.y - 0.45, pt.z);
            dummy.rotation.set(0, -theta, 0);
            dummy.scale.set(1, 1, 1);
            dummy.updateMatrix();
            upperRailPostRef.current!.setMatrixAt(i * 4 + pIdx, dummy.matrix);
          });
        }
      }
      if (upperStairRailsRef.current) upperStairRailsRef.current.instanceMatrix.needsUpdate = true;
      if (upperSectionDividerRef.current) upperSectionDividerRef.current.instanceMatrix.needsUpdate = true;
      if (upperRailPostRef.current && lodTier <= 2) upperRailPostRef.current.instanceMatrix.needsUpdate = true;
    }

    // 24 Lower + 24 Upper Recessed Vomitory Tunnels, Cheek Retaining Walls, Signage & Stairs
    const vomCount = bays / 2;
    if (lowerVomitoryRef.current && lowerVomThroatRef.current && showLowerBowl) {
      for (let i = 0; i < vomCount; i++) {
        const b = i * 2;
        const theta = ((b + 0.5) / bays) * Math.PI * 2;
        const cos = Math.cos(theta);
        const sin = Math.sin(theta);
        const rx = g.lowerBowlInnerRadiusX + (g.lowerBowlOuterRadiusX - g.lowerBowlInnerRadiusX) * 0.72;
        const y = g.lowerBowlStartY + (g.lowerBowlEndY - g.lowerBowlStartY) * 0.72;
        dummy.position.set(cos * rx, y + 1.4, sin * rx * g.bowlAspectZ);
        dummy.rotation.set(0, -theta + Math.PI / 2, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        lowerVomitoryRef.current.setMatrixAt(i, dummy.matrix);

        dummy.position.set(
          cos * (rx + 0.6),
          y + 1.1,
          sin * (rx + 0.6) * g.bowlAspectZ,
        );
        dummy.updateMatrix();
        lowerVomThroatRef.current.setMatrixAt(i, dummy.matrix);

        if (vomPortalSignRef.current) {
          dummy.position.set(cos * (rx - 0.9), y + 2.55, sin * (rx - 0.9) * g.bowlAspectZ);
          dummy.rotation.set(0, -theta + Math.PI / 2, 0);
          dummy.updateMatrix();
          vomPortalSignRef.current.setMatrixAt(i, dummy.matrix);
        }

        if (vomCheekWallRef.current) {
          [-1.85, 1.85].forEach((lat, wIdx) => {
            dummy.position.set(
              cos * rx - sin * lat,
              y + 1.0,
              sin * rx * g.bowlAspectZ + cos * lat,
            );
            dummy.rotation.set(0, -theta + Math.PI / 2, 0);
            dummy.updateMatrix();
            vomCheekWallRef.current!.setMatrixAt(i * 2 + wIdx, dummy.matrix);
          });
        }

        if (vomAccessStairsRef.current) {
          dummy.position.set(cos * (rx - 1.9), y - 0.15, sin * (rx - 1.9) * g.bowlAspectZ);
          dummy.rotation.set(0, -theta + Math.PI / 2, 0);
          dummy.updateMatrix();
          vomAccessStairsRef.current.setMatrixAt(i, dummy.matrix);
        }
      }
      lowerVomitoryRef.current.instanceMatrix.needsUpdate = true;
      lowerVomThroatRef.current.instanceMatrix.needsUpdate = true;
      if (vomPortalSignRef.current) vomPortalSignRef.current.instanceMatrix.needsUpdate = true;
      if (vomCheekWallRef.current) vomCheekWallRef.current.instanceMatrix.needsUpdate = true;
      if (vomAccessStairsRef.current) vomAccessStairsRef.current.instanceMatrix.needsUpdate = true;
    }

    if (upperVomitoryRef.current && upperVomThroatRef.current && showUpperBowl) {
      for (let i = 0; i < vomCount; i++) {
        const b = i * 2 + 1;
        const theta = ((b + 0.5) / bays) * Math.PI * 2;
        const cos = Math.cos(theta);
        const sin = Math.sin(theta);
        const rx = g.upperBowlInnerRadiusX + (g.upperBowlOuterRadiusX - g.upperBowlInnerRadiusX) * 0.36;
        const y = g.upperBowlStartY + (g.upperBowlEndY - g.upperBowlStartY) * 0.36;
        dummy.position.set(cos * rx, y + 1.5, sin * rx * g.bowlAspectZ);
        dummy.rotation.set(0, -theta + Math.PI / 2, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        upperVomitoryRef.current.setMatrixAt(i, dummy.matrix);

        dummy.position.set(
          cos * (rx + 0.6),
          y + 1.2,
          sin * (rx + 0.6) * g.bowlAspectZ,
        );
        dummy.updateMatrix();
        upperVomThroatRef.current.setMatrixAt(i, dummy.matrix);

        if (vomPortalSignRef.current) {
          dummy.position.set(cos * (rx - 0.9), y + 2.65, sin * (rx - 0.9) * g.bowlAspectZ);
          dummy.rotation.set(0, -theta + Math.PI / 2, 0);
          dummy.updateMatrix();
          vomPortalSignRef.current.setMatrixAt(vomCount + i, dummy.matrix);
        }

        if (vomCheekWallRef.current) {
          [-1.85, 1.85].forEach((lat, wIdx) => {
            dummy.position.set(
              cos * rx - sin * lat,
              y + 1.05,
              sin * rx * g.bowlAspectZ + cos * lat,
            );
            dummy.rotation.set(0, -theta + Math.PI / 2, 0);
            dummy.updateMatrix();
            vomCheekWallRef.current!.setMatrixAt(vomCount * 2 + i * 2 + wIdx, dummy.matrix);
          });
        }

        if (vomAccessStairsRef.current) {
          dummy.position.set(cos * (rx - 1.9), y - 0.15, sin * (rx - 1.9) * g.bowlAspectZ);
          dummy.rotation.set(0, -theta + Math.PI / 2, 0);
          dummy.updateMatrix();
          vomAccessStairsRef.current.setMatrixAt(vomCount + i, dummy.matrix);
        }
      }
      upperVomitoryRef.current.instanceMatrix.needsUpdate = true;
      upperVomThroatRef.current.instanceMatrix.needsUpdate = true;
      if (vomPortalSignRef.current) vomPortalSignRef.current.instanceMatrix.needsUpdate = true;
      if (vomCheekWallRef.current) vomCheekWallRef.current.instanceMatrix.needsUpdate = true;
      if (vomAccessStairsRef.current) vomAccessStairsRef.current.instanceMatrix.needsUpdate = true;
    }

    if (wheelchairBayRef.current && showLowerBowl) {
      for (let i = 0; i < 24; i++) {
        const theta = (i / 24) * Math.PI * 2;
        const rx = g.lowerBowlOuterRadiusX - 0.8;
        dummy.position.set(
          Math.cos(theta) * rx,
          g.concourseDeckY + 0.65,
          Math.sin(theta) * rx * g.bowlAspectZ,
        );
        dummy.rotation.set(0, -theta, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        wheelchairBayRef.current.setMatrixAt(i, dummy.matrix);
      }
      wheelchairBayRef.current.instanceMatrix.needsUpdate = true;
    }

    if (suiteInteriorPodRef.current && showLowerBowl) {
      for (let i = 0; i < bays; i++) {
        const theta = ((i + 0.5) / bays) * Math.PI * 2;
        const rx = g.lowerBowlOuterRadiusX + 5.2;
        dummy.position.set(
          Math.cos(theta) * rx,
          g.corporateBoxBottomY + 1.4,
          Math.sin(theta) * rx * g.bowlAspectZ,
        );
        dummy.rotation.set(0, -theta, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        suiteInteriorPodRef.current.setMatrixAt(i, dummy.matrix);
      }
      suiteInteriorPodRef.current.instanceMatrix.needsUpdate = true;
    }

    if (suiteDiningTableRef.current && showLowerBowl && lodTier === 1) {
      for (let i = 0; i < bays; i++) {
        const theta = ((i + 0.5) / bays) * Math.PI * 2;
        const rx = g.lowerBowlOuterRadiusX + 2.4;
        dummy.position.set(
          Math.cos(theta) * rx,
          g.corporateBoxBottomY + 0.9,
          Math.sin(theta) * rx * g.bowlAspectZ,
        );
        dummy.rotation.set(0, -theta, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        suiteDiningTableRef.current.setMatrixAt(i, dummy.matrix);
      }
      suiteDiningTableRef.current.instanceMatrix.needsUpdate = true;
    }

    if (rakerFinsRef.current && showUpperBowl) {
      for (let i = 0; i < bays; i++) {
        const theta = (i / bays) * Math.PI * 2;
        const rx = g.upperBowlOuterRadiusX - 8;
        dummy.position.set(
          Math.cos(theta) * rx,
          26.5,
          Math.sin(theta) * rx * g.bowlAspectZ,
        );
        dummy.rotation.set(0, -theta, -0.58);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        rakerFinsRef.current.setMatrixAt(i, dummy.matrix);
      }
      rakerFinsRef.current.instanceMatrix.needsUpdate = true;
    }

    if (mullionRef.current && showLowerBowl) {
      const mullionCount = 96;
      for (let i = 0; i < mullionCount; i++) {
        const theta = (i / mullionCount) * Math.PI * 2;
        const rx = g.lowerBowlOuterRadiusX + 0.2;
        dummy.position.set(
          Math.cos(theta) * rx,
          (g.corporateBoxBottomY + g.corporateBoxTopY) * 0.5,
          Math.sin(theta) * rx * g.bowlAspectZ,
        );
        dummy.rotation.set(0, -theta, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        mullionRef.current.setMatrixAt(i, dummy.matrix);
      }
      mullionRef.current.instanceMatrix.needsUpdate = true;
    }
  }, [g, showLowerBowl, showUpperBowl, lodTier]);

  const isFloodlit = lightingMode !== 'daylight';
  const suiteGlow =
    lightingMode === 'night' ? 1.25 : lightingMode === 'sunset' ? 0.8 : 0.16;

  return (
    <group name="NMS_Seating_Bowl">
      {/* Lower Precast Concrete Bowl, Ergonomic Seats, VIP Recliners & Hospitality Ring */}
      {showLowerBowl && (
        <group
          onClick={(e) => {
            e.stopPropagation();
            onSelectZone('seating_bowl');
          }}
        >
          <mesh receiveShadow castShadow geometry={geometries.lowerBowlGeom}>
            <meshStandardMaterial
              color="#7b8494"
              bumpMap={textures.concreteBumpTexture ?? undefined}
              bumpScale={0.04}
              roughness={0.88}
              metalness={0.06}
              emissive={isBowlHighlighted ? '#10b981' : '#000000'}
              emissiveIntensity={isBowlHighlighted ? 0.16 : 0}
            />
          </mesh>

          <mesh geometry={geometries.concreteFrontWallGeom} receiveShadow>
            <meshStandardMaterial
              color="#64748b"
              bumpMap={textures.concreteBumpTexture ?? undefined}
              bumpScale={0.035}
              roughness={0.86}
            />
          </mesh>

          <mesh geometry={geometries.balustradeGeom}>
            <meshStandardMaterial
              color="#93c5fd"
              transparent
              opacity={0.34}
              roughness={0.18}
              metalness={0.52}
              side={THREE.DoubleSide}
            />
          </mesh>

          {/* 48 Lower Bowl Galvanized Tubular Stair Handrails & Section Boundary Divider Curbs */}
          <instancedMesh ref={lowerStairRailsRef} args={[undefined, undefined, g.structuralBayCount]}>
            <cylinderGeometry args={[0.045, 0.045, 1, 6]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.78} roughness={0.34} />
          </instancedMesh>
          {lodTier <= 2 && (
            <instancedMesh ref={lowerRailPostRef} args={[undefined, undefined, g.structuralBayCount * 4]}>
              <cylinderGeometry args={[0.036, 0.036, 0.9, 6]} />
              <meshStandardMaterial color="#94a3b8" metalness={0.76} roughness={0.36} />
            </instancedMesh>
          )}
          <instancedMesh ref={lowerSectionDividerRef} args={[undefined, undefined, g.structuralBayCount]}>
            <boxGeometry args={[0.32, 0.45, 0.25]} />
            <meshStandardMaterial color="#475569" roughness={0.84} />
          </instancedMesh>

          {/* 24 Lower Bowl Vomitory Tunnels & Dark Throats */}
          <instancedMesh
            ref={lowerVomitoryRef}
            args={[undefined, undefined, g.structuralBayCount / 2]}
            castShadow
          >
            <boxGeometry args={[4.4, 2.8, 3.2]} />
            <meshStandardMaterial color="#cbd5e1" roughness={0.74} />
          </instancedMesh>
          <instancedMesh
            ref={lowerVomThroatRef}
            args={[undefined, undefined, g.structuralBayCount / 2]}
          >
            <boxGeometry args={[3.4, 2.2, 2.8]} />
            <meshStandardMaterial
              color="#0b111b"
              emissive="#34d399"
              emissiveIntensity={isFloodlit ? 0.35 : 0.08}
            />
          </instancedMesh>

          {/* Lower Tier Frustum-Culled Quadrant Spectator Chairs & Local LOD 1 Riser Brackets */}
          {NMS_QUADRANT_IDS.map((qId) => {
            const qLod = effectiveQuadrantLods[qId];
            return (
              <QuadrantSeatBatch
                key={`lower-quad-${qId}`}
                seats={lowerSeatsByQuadrant[qId]}
                quadrantLod={qLod}
                seatProto={getProtoForLod(qLod)}
                pickingProxyGeom={geometries.seatProtoLod3}
                bracketProto={geometries.seatBracketProto}
                seatMaterial={materials.seatMaterial}
                bracketMaterial={materials.bracketMaterial}
                selectedSector={selectedSector}
                selectionEnabled={selectionEnabled}
                hoverPickingEnabled={hoverPickingEnabled}
                isOrbitDragging={isOrbitDragging}
                onPointerDown={handleSeatPointerDown}
                onPointerMove={handleSeatPointerMove}
                onPointerOut={handleSeatPointerOut}
                onClick={handleSeatClick}
              />
            );
          })}

          {/* Mid-Tier Hospitality / Corporate Boxes, VIP Recliners & Adani South Pavilion */}
          <group
            onClick={(e) => {
              e.stopPropagation();
              onSelectZone('pavilion_suites');
            }}
          >
            <mesh receiveShadow castShadow geometry={geometries.midConcourseGeom}>
              <meshStandardMaterial
                color="#475569"
                bumpMap={textures.concreteBumpTexture ?? undefined}
                bumpScale={0.03}
                roughness={0.84}
                metalness={0.12}
              />
            </mesh>

            {/* VIP Plush Club Recliners Front Balcony */}
            <instancedMesh
              ref={vipSeatsRef}
              args={[geometries.vipProto, undefined, vipSeatCount]}
              receiveShadow
            >
              <meshStandardMaterial color="#1e3a8a" roughness={0.55} metalness={0.12} />
            </instancedMesh>

            <mesh geometry={geometries.accessibleRailGeom}>
              <meshStandardMaterial
                color="#e2e8f0"
                metalness={0.75}
                roughness={0.28}
                transparent
                opacity={0.75}
                side={THREE.DoubleSide}
              />
            </mesh>
            <instancedMesh ref={wheelchairBayRef} args={[undefined, undefined, 24]} receiveShadow>
              <boxGeometry args={[2.2, 0.35, 3.4]} />
              <meshStandardMaterial
                color="#1e40af"
                emissive="#38bdf8"
                emissiveIntensity={0.22}
                roughness={0.65}
              />
            </instancedMesh>

            <instancedMesh
              ref={suiteInteriorPodRef}
              args={[undefined, undefined, g.structuralBayCount]}
            >
              <boxGeometry args={[4.5, 1.8, 9.5]} />
              <meshStandardMaterial
                color="#f8fafc"
                emissive="#fde68a"
                emissiveIntensity={suiteGlow * 0.8}
                roughness={0.4}
              />
            </instancedMesh>

            {/* LOD 1 Close-Up Hospitality Bistro Tables Inside Suites */}
            {lodTier === 1 && (
              <instancedMesh
                ref={suiteDiningTableRef}
                args={[undefined, undefined, g.structuralBayCount]}
              >
                <cylinderGeometry args={[0.95, 0.35, 0.9, 10]} />
                <meshStandardMaterial color="#e2e8f0" roughness={0.35} metalness={0.35} />
              </instancedMesh>
            )}

            <mesh geometry={geometries.corporateGlassGeom}>
              <meshPhysicalMaterial
                color="#0f172a"
                transparent
                opacity={0.54}
                roughness={0.12}
                metalness={0.82}
                emissive={isSuiteHighlighted ? '#34d399' : '#f59e0b'}
                emissiveIntensity={isSuiteHighlighted ? 0.55 : suiteGlow * 0.55}
              />
            </mesh>

            <instancedMesh ref={mullionRef} args={[undefined, undefined, 96]}>
              <boxGeometry args={[0.38, g.corporateBoxTopY - g.corporateBoxBottomY + 0.3, 0.7]} />
              <meshStandardMaterial
                color="#cbd5e1"
                bumpMap={textures.brushedSteelBumpTexture ?? undefined}
                bumpScale={0.02}
                metalness={0.78}
                roughness={0.28}
              />
            </instancedMesh>

            {/* South End Adani Players & Members Pavilion Complex (+Z) */}
            <group position={[0, 22.0, g.lowerBowlOuterRadiusX * g.bowlAspectZ + 6]}>
              <mesh castShadow receiveShadow>
                <boxGeometry args={[52, 9.0, 16]} />
                <meshStandardMaterial color="#334155" metalness={0.58} roughness={0.36} />
              </mesh>
              <mesh castShadow position={[0, -2.8, -8.5]}>
                <boxGeometry args={[48, 0.65, 4.2]} />
                <meshStandardMaterial color="#94a3b8" metalness={0.7} roughness={0.3} />
              </mesh>
              <mesh position={[0, 0.5, -8.1]}>
                <planeGeometry args={[47, 6.8]} />
                <meshStandardMaterial
                  color="#0f172a"
                  emissive="#fcd34d"
                  emissiveIntensity={suiteGlow * 1.15}
                  roughness={0.14}
                  metalness={0.85}
                />
              </mesh>
            </group>
          </group>
        </group>
      )}

      {/* Upper Precast Concrete Bowl, Vomitories, Dual Jumbo Video Screens & LED Fascia */}
      {showUpperBowl && (
        <group
          onClick={(e) => {
            e.stopPropagation();
            onSelectZone('seating_bowl');
          }}
        >
          <mesh receiveShadow castShadow geometry={geometries.upperBowlGeom}>
            <meshStandardMaterial
              color="#687283"
              bumpMap={textures.concreteBumpTexture ?? undefined}
              bumpScale={0.04}
              roughness={0.88}
              metalness={0.06}
              emissive={isBowlHighlighted ? '#10b981' : '#000000'}
              emissiveIntensity={isBowlHighlighted ? 0.16 : 0}
            />
          </mesh>

          <instancedMesh ref={upperStairRailsRef} args={[undefined, undefined, g.structuralBayCount]}>
            <cylinderGeometry args={[0.045, 0.045, 1, 6]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.78} roughness={0.34} />
          </instancedMesh>
          {lodTier <= 2 && (
            <instancedMesh ref={upperRailPostRef} args={[undefined, undefined, g.structuralBayCount * 4]}>
              <cylinderGeometry args={[0.036, 0.036, 0.9, 6]} />
              <meshStandardMaterial color="#94a3b8" metalness={0.76} roughness={0.36} />
            </instancedMesh>
          )}
          <instancedMesh ref={upperSectionDividerRef} args={[undefined, undefined, g.structuralBayCount]}>
            <boxGeometry args={[0.32, 0.45, 0.25]} />
            <meshStandardMaterial color="#475569" roughness={0.84} />
          </instancedMesh>

          <instancedMesh
            ref={upperVomitoryRef}
            args={[undefined, undefined, g.structuralBayCount / 2]}
            castShadow
          >
            <boxGeometry args={[4.4, 2.8, 3.2]} />
            <meshStandardMaterial color="#cbd5e1" roughness={0.74} />
          </instancedMesh>
          <instancedMesh
            ref={upperVomThroatRef}
            args={[undefined, undefined, g.structuralBayCount / 2]}
          >
            <boxGeometry args={[3.4, 2.2, 2.8]} />
            <meshStandardMaterial
              color="#0b111b"
              emissive="#34d399"
              emissiveIntensity={isFloodlit ? 0.35 : 0.08}
            />
          </instancedMesh>

          <mesh geometry={geometries.ledFasciaGeom}>
            <meshStandardMaterial
              map={textures.perimeterLedTexture ?? undefined}
              color="#e2e8f0"
              emissive="#34d399"
              emissiveMap={textures.perimeterLedTexture ?? undefined}
              emissiveIntensity={isFloodlit ? 1.25 : 0.48}
              roughness={0.3}
            />
          </mesh>

          {[
            { z: -(g.upperBowlOuterRadiusX * g.bowlAspectZ - 14), rotY: 0 },
            { z: g.upperBowlOuterRadiusX * g.bowlAspectZ - 14, rotY: Math.PI },
          ].map((board, idx) => (
            <group key={`jumbo-${idx}`} position={[0, 41.0, board.z]} rotation={[0, board.rotY, 0]}>
              <mesh castShadow>
                <boxGeometry args={[28, 10.5, 1.4]} />
                <meshStandardMaterial color="#0f172a" metalness={0.78} roughness={0.28} />
              </mesh>
              <mesh position={[0, 0, 0.78]}>
                <planeGeometry args={[26.2, 9.0]} />
                <meshStandardMaterial
                  map={textures.scoreboardDisplayTexture ?? undefined}
                  color="#ffffff"
                  emissive="#ffffff"
                  emissiveMap={textures.scoreboardDisplayTexture ?? undefined}
                  emissiveIntensity={isFloodlit ? 0.95 : 0.52}
                  roughness={0.25}
                />
              </mesh>
            </group>
          ))}

          <instancedMesh
            ref={rakerFinsRef}
            args={[undefined, undefined, g.structuralBayCount]}
            receiveShadow
          >
            <boxGeometry args={[1.6, 34, 4.2]} />
            <meshStandardMaterial
              color="#94a3b8"
              bumpMap={textures.concreteBumpTexture ?? undefined}
              bumpScale={0.03}
              roughness={0.8}
              metalness={0.14}
            />
          </instancedMesh>

          {/* Upper Tier Frustum-Culled Quadrant Spectator Chairs & Local LOD 1 Riser Brackets */}
          {NMS_QUADRANT_IDS.map((qId) => {
            const qLod = effectiveQuadrantLods[qId];
            return (
              <QuadrantSeatBatch
                key={`upper-quad-${qId}`}
                seats={upperSeatsByQuadrant[qId]}
                quadrantLod={qLod}
                seatProto={getProtoForLod(qLod)}
                pickingProxyGeom={geometries.seatProtoLod3}
                bracketProto={geometries.seatBracketProto}
                seatMaterial={materials.seatMaterial}
                bracketMaterial={materials.bracketMaterial}
                selectedSector={selectedSector}
                selectionEnabled={selectionEnabled}
                hoverPickingEnabled={hoverPickingEnabled}
                isOrbitDragging={isOrbitDragging}
                onPointerDown={handleSeatPointerDown}
                onPointerMove={handleSeatPointerMove}
                onPointerOut={handleSeatPointerOut}
                onClick={handleSeatClick}
              />
            );
          })}

          <mesh geometry={geometries.upperTierRetainingGeom} receiveShadow>
            <meshStandardMaterial
              color="#475569"
              bumpMap={textures.concreteBumpTexture ?? undefined}
              bumpScale={0.035}
              roughness={0.86}
            />
          </mesh>
        </group>
      )}

      {/* 48 Vomitory Tunnel Cheek Retaining Walls, Illuminated Overhead Signs & Access Steps */}
      {(showLowerBowl || showUpperBowl) && (
        <group>
          <instancedMesh ref={vomPortalSignRef} args={[undefined, undefined, g.structuralBayCount]}>
            <boxGeometry args={[3.8, 0.72, 0.24]} />
            <meshStandardMaterial
              map={textures.vomitoryPortalSignTexture ?? undefined}
              color="#ffffff"
              emissive="#10b981"
              emissiveMap={textures.vomitoryPortalSignTexture ?? undefined}
              emissiveIntensity={isFloodlit ? 1.05 : 0.48}
            />
          </instancedMesh>
          <instancedMesh ref={vomCheekWallRef} args={[undefined, undefined, g.structuralBayCount * 2]}>
            <boxGeometry args={[0.38, 2.2, 4.2]} />
            <meshStandardMaterial
              color="#64748b"
              bumpMap={textures.concreteBumpTexture ?? undefined}
              bumpScale={0.03}
              roughness={0.84}
            />
          </instancedMesh>
          <instancedMesh ref={vomAccessStairsRef} args={[undefined, undefined, g.structuralBayCount]} receiveShadow>
            <boxGeometry args={[3.2, 0.35, 2.6]} />
            <meshStandardMaterial color="#475569" roughness={0.88} />
          </instancedMesh>
        </group>
      )}

      {/* Single-Instance Interactive Hover & Selection Highlights (LOD-Safe, Zero Neighbor Interference) */}
      {hoveredSeat && hoveredSeat.seatId !== selectedSeat?.seatId && (
        <mesh
          raycast={() => null}
          geometry={hoveredSeatProto}
          position={[...hoveredSeat.worldPosition]}
          rotation={[0, hoveredSeat.rotY, 0]}
          scale={[1.05, 1.05, 1.05]}
        >
          <meshStandardMaterial
            color="#38bdf8"
            emissive="#38bdf8"
            emissiveIntensity={0.85}
            transparent
            opacity={0.78}
            roughness={0.32}
          />
        </mesh>
      )}

      {selectedSeat && (
        <group>
          <mesh
            raycast={() => null}
            geometry={selectedSeatProto}
            position={[...selectedSeat.worldPosition]}
            rotation={[0, selectedSeat.rotY, 0]}
            scale={[1.08, 1.08, 1.08]}
          >
            <meshStandardMaterial
              color="#10b981"
              emissive="#34d399"
              emissiveIntensity={1.15}
              roughness={0.28}
            />
          </mesh>
          <mesh
            raycast={() => null}
            position={[
              selectedSeat.worldPosition[0],
              selectedSeat.worldPosition[1] + 0.04,
              selectedSeat.worldPosition[2],
            ]}
            rotation={[-Math.PI / 2, 0, 0]}
          >
            <ringGeometry args={[0.38, 0.52, 24]} />
            <meshStandardMaterial
              color="#34d399"
              emissive="#10b981"
              emissiveIntensity={1.2}
              side={THREE.DoubleSide}
            />
          </mesh>
        </group>
      )}
    </group>
  );
}

export const SeatingBowl = memo(SeatingBowlComponent);
