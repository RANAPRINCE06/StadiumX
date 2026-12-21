import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  NMS_ARCHITECTURAL_SPEC,
  NMS_STAND_SECTORS,
  resolveNmsSeatColorHex,
  type NmsArchitecturalZoneId,
  type NmsLightingPresetId,
} from '../nmsArchitectData';
import type { NmsLodTier } from '../utils/lodUtils';
import type { NmsProceduralTextureSet } from '../utils/proceduralTextures';

interface SeatingBowlProps {
  showLowerBowl: boolean;
  showUpperBowl: boolean;
  lightingMode: NmsLightingPresetId;
  lodTier: NmsLodTier;
  textures: NmsProceduralTextureSet;
  selectedZoneId: NmsArchitecturalZoneId | null;
  selectedSectorId?: string | null;
  onSelectZone: (zone: NmsArchitecturalZoneId) => void;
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
 * modeled directly from Narendra Modi Stadium interior seating photographs:
 * - LOD 1: Beveled petal/shield backrest with concave forward wrap, rear stiffening rib,
 *   hinge knuckle bar, and dished waterfall seat pan (0.48m width x 0.35m depth).
 * - LOD 2: Optimized curved shell without bevels or rear rib for mid-range views.
 * - LOD 3: Lightweight low-poly L-wedge silhouette for high-FPS aerial & plan orbit.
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
  const curveSegments = lod === 1 ? 3 : 2;
  const bevelEnabled = lod === 1;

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
    depth: 0.028,
    bevelEnabled,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 1,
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
    depth: 0.03,
    bevelEnabled,
    bevelThickness: 0.007,
    bevelSize: 0.007,
    bevelSegments: 1,
    curveSegments,
  });
  // Rotate +90° around X so shape +Y (pd = 0.33) maps directly onto +Z (toward pitch)
  seatPan.rotateX(Math.PI / 2);
  const panPos = seatPan.attributes.position;
  for (let i = 0; i < panPos.count; i++) {
    const vx = panPos.getX(i);
    const vy = panPos.getY(i);
    const dish = Math.max(0, 0.015 - vx * vx * 0.28);
    panPos.setY(i, vy - dish);
  }
  seatPan.rotateX(-0.04); // Slight upward front knee-lip pitch
  seatPan.translate(0, 0.225, -0.02);
  seatPan.computeVertexNormals();
  parts.push(seatPan);

  if (lod === 1) {
    // Molded rear structural spine rib & lower hinge pivot bar
    const spine = new THREE.BoxGeometry(0.055, 0.27, 0.024);
    spine.rotateX(-0.19);
    spine.translate(0, 0.41, -0.142);
    parts.push(spine);

    const hingeBar = new THREE.CylinderGeometry(0.016, 0.016, 0.28, 6);
    hingeBar.rotateZ(Math.PI / 2);
    hingeBar.translate(0, 0.205, -0.075);
    parts.push(hingeBar);
  }

  return mergeNormalizedParts(parts, [0.46, 0.64, 0.38]);
}

/**
 * Separate powder-coated galvanized steel riser mounting bracket & leg assembly (LOD 1)
 * so every spectator chair rests physically on twin metal stanchions bolted to the concrete step.
 */
export function buildSeatRiserBracketGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  [-0.14, 0.14].forEach((lx) => {
    // Vertical steel stanchion leg from concrete step tread (y=0) to seat cradle
    const leg = new THREE.BoxGeometry(0.034, 0.205, 0.044);
    leg.translate(lx, 0.102, -0.075);
    parts.push(leg);

    // Concrete riser floor anchor footplate bolted to terrace step
    const foot = new THREE.BoxGeometry(0.072, 0.022, 0.1);
    foot.translate(lx, 0.011, -0.09);
    parts.push(foot);

    // Under-seat cantilevered steel support cradle arm
    const arm = new THREE.BoxGeometry(0.03, 0.028, 0.25);
    arm.translate(lx, 0.185, 0.05);
    parts.push(arm);
  });

  // Cross-tie structural steel tube linking both legs
  const tie = new THREE.CylinderGeometry(0.015, 0.015, 0.28, 6);
  tie.rotateZ(Math.PI / 2);
  tie.translate(0, 0.155, -0.075);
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

/**
 * Renders Narendra Modi Stadium's massive 2-tier precast concrete bowl with:
 * - Sculpted 6-part ergonomic bucket seats & VIP Club Hospitality Recliners
 * - 48 radial staircase handrails & block section boundary curbs
 * - 48 recessed vomitory spectator entry tunnels + illuminated section signage lintels
 * - Accessible wheelchair promenade & glazed corporate suite lounges with interior tables
 * - Adani South Pavilion complex + twin upper-bowl HD Jumbo LED Video Walls
 */
export function SeatingBowl({
  showLowerBowl,
  showUpperBowl,
  lightingMode,
  lodTier,
  textures,
  selectedZoneId,
  selectedSectorId = null,
  onSelectZone,
}: SeatingBowlProps) {
  const g = NMS_ARCHITECTURAL_SPEC.geometry;

  const lowerSeatsRef = useRef<THREE.InstancedMesh | null>(null);
  const lowerSeatBracketsRef = useRef<THREE.InstancedMesh | null>(null);
  const upperSeatsRef = useRef<THREE.InstancedMesh | null>(null);
  const upperSeatBracketsRef = useRef<THREE.InstancedMesh | null>(null);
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
  const wheelchairBayRef = useRef<THREE.InstancedMesh | null>(null);
  const suiteInteriorPodRef = useRef<THREE.InstancedMesh | null>(null);
  const suiteDiningTableRef = useRef<THREE.InstancedMesh | null>(null);
  const rakerFinsRef = useRef<THREE.InstancedMesh | null>(null);
  const mullionRef = useRef<THREE.InstancedMesh | null>(null);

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

  const activeSeatProto =
    lodTier === 1
      ? geometries.seatProtoLod1
      : lodTier === 2
        ? geometries.seatProtoLod2
        : geometries.seatProtoLod3;

  const lowerSeatTransforms = useMemo(() => {
    const items: Array<{
      x: number;
      y: number;
      z: number;
      theta: number;
      rotY: number;
      colorHex: number;
    }> = [];
    const bays = g.structuralBayCount;
    const steps = g.lowerBowlStepCount;
    const firstRowStep = 1;
    const lastRowStep = steps - 3; // 19 dense rows flush on steps 1..19
    const totalRows = lastRowStep - firstRowStep + 1;

    for (let s = firstRowStep; s <= lastRowStep; s++) {
      const tCenter = (s + 0.5) / steps;
      const rx = g.lowerBowlInnerRadiusX + (g.lowerBowlOuterRadiusX - g.lowerBowlInnerRadiusX) * tCenter;
      const y = g.lowerBowlStartY + (g.lowerBowlEndY - g.lowerBowlStartY) * ((s + 1) / steps);
      const arcPerBay = (Math.PI * rx * (1 + g.bowlAspectZ)) / bays;
      const aisleMargin = Math.min(0.18, 0.64 / arcPerBay);
      const usableArc = arcPerBay * (1 - 2 * aisleMargin);
      const colsInBay = Math.max(10, Math.round(usableArc / 0.62));
      const rowIdx = s - firstRowStep;

      for (let b = 0; b < bays; b++) {
        const hasVomitoryHere = b % 2 === 0 && s >= 14 && s <= 16;
        for (let c = 0; c < colsInBay; c++) {
          const colFrac = aisleMargin + ((c + 0.5) / colsInBay) * (1 - 2 * aisleMargin);
          if (hasVomitoryHere && Math.abs(colFrac - 0.5) < 0.14) continue;
          const theta = ((b + colFrac) / bays) * Math.PI * 2;
          const x = Math.cos(theta) * rx;
          const z = Math.sin(theta) * rx * g.bowlAspectZ;
          const deg = ((theta * 180) / Math.PI + 360) % 360;
          // Axial North/South sight-screen concrete concourse cutout
          if (s < 14 && ((deg > 83 && deg < 97) || (deg > 263 && deg < 277))) {
            continue;
          }
          items.push({
            x,
            y,
            z,
            theta,
            rotY: Math.atan2(-x * g.bowlAspectZ, -z / g.bowlAspectZ),
            colorHex: resolveNmsSeatColorHex(b, rowIdx, false, colFrac, totalRows),
          });
        }
      }
    }
    return items;
  }, [g]);

  const upperSeatTransforms = useMemo(() => {
    const items: Array<{
      x: number;
      y: number;
      z: number;
      theta: number;
      rotY: number;
      colorHex: number;
    }> = [];
    const bays = g.structuralBayCount;
    const steps = g.upperBowlStepCount;
    const firstRowStep = 1;
    const lastRowStep = steps - 4; // 24 dense rows flush on steps 1..24
    const totalRows = lastRowStep - firstRowStep + 1;

    for (let s = firstRowStep; s <= lastRowStep; s++) {
      const tCenter = (s + 0.5) / steps;
      const rx = g.upperBowlInnerRadiusX + (g.upperBowlOuterRadiusX - g.upperBowlInnerRadiusX) * tCenter;
      const y = g.upperBowlStartY + (g.upperBowlEndY - g.upperBowlStartY) * ((s + 1) / steps);
      const arcPerBay = (Math.PI * rx * (1 + g.bowlAspectZ)) / bays;
      const aisleMargin = Math.min(0.18, 0.66 / arcPerBay);
      const usableArc = arcPerBay * (1 - 2 * aisleMargin);
      const colsInBay = Math.max(12, Math.round(usableArc / 0.62));
      const rowIdx = s - firstRowStep;

      for (let b = 0; b < bays; b++) {
        const hasVomitoryHere = b % 2 === 1 && s >= 7 && s <= 9;
        for (let c = 0; c < colsInBay; c++) {
          const colFrac = aisleMargin + ((c + 0.5) / colsInBay) * (1 - 2 * aisleMargin);
          if (hasVomitoryHere && Math.abs(colFrac - 0.5) < 0.12) continue;
          const theta = ((b + colFrac) / bays) * Math.PI * 2;
          const x = Math.cos(theta) * rx;
          const z = Math.sin(theta) * rx * g.bowlAspectZ;
          items.push({
            x,
            y,
            z,
            theta,
            rotY: Math.atan2(-x * g.bowlAspectZ, -z / g.bowlAspectZ),
            colorHex: resolveNmsSeatColorHex(b, rowIdx, true, colFrac, totalRows),
          });
        }
      }
    }
    return items;
  }, [g]);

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
  }, [g, showLowerBowl]);

  useEffect(() => {
    const populate = (
      mesh: THREE.InstancedMesh | null,
      bracketsMesh: THREE.InstancedMesh | null,
      items: readonly {
        x: number;
        y: number;
        z: number;
        theta: number;
        rotY: number;
        colorHex: number;
      }[],
    ) => {
      if (!mesh) return;
      const dummy = new THREE.Object3D();
      const color = new THREE.Color();
      const highlightColor = new THREE.Color('#34d399');

      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        dummy.position.set(item.x, item.y, item.z);
        dummy.rotation.set(0, item.rotY, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        if (bracketsMesh && lodTier === 1) {
          bracketsMesh.setMatrixAt(i, dummy.matrix);
        }

        const inSelectedSector =
          selectedSector !== null && angularDiffDeg(item.theta, selectedSector.angleDeg) <= 22;
        if (inSelectedSector) {
          mesh.setColorAt(i, highlightColor);
        } else {
          color.setHex(item.colorHex);
          mesh.setColorAt(i, color);
        }
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      if (bracketsMesh && lodTier === 1) {
        bracketsMesh.instanceMatrix.needsUpdate = true;
      }
    };

    populate(lowerSeatsRef.current, lowerSeatBracketsRef.current, lowerSeatTransforms);
    populate(upperSeatsRef.current, upperSeatBracketsRef.current, upperSeatTransforms);
  }, [
    lowerSeatTransforms,
    upperSeatTransforms,
    showLowerBowl,
    showUpperBowl,
    selectedSector,
    lodTier,
  ]);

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

    // 24 Lower + 24 Upper Vomitory Tunnels & Dark Throats
    const vomCount = bays / 2;
    if (lowerVomitoryRef.current && lowerVomThroatRef.current && showLowerBowl) {
      for (let i = 0; i < vomCount; i++) {
        const b = i * 2;
        const theta = ((b + 0.5) / bays) * Math.PI * 2;
        const rx = g.lowerBowlInnerRadiusX + (g.lowerBowlOuterRadiusX - g.lowerBowlInnerRadiusX) * 0.72;
        const y = g.lowerBowlStartY + (g.lowerBowlEndY - g.lowerBowlStartY) * 0.72;
        dummy.position.set(Math.cos(theta) * rx, y + 1.4, Math.sin(theta) * rx * g.bowlAspectZ);
        dummy.rotation.set(0, -theta + Math.PI / 2, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        lowerVomitoryRef.current.setMatrixAt(i, dummy.matrix);

        dummy.position.set(
          Math.cos(theta) * (rx + 0.6),
          y + 1.1,
          Math.sin(theta) * (rx + 0.6) * g.bowlAspectZ,
        );
        dummy.updateMatrix();
        lowerVomThroatRef.current.setMatrixAt(i, dummy.matrix);
      }
      lowerVomitoryRef.current.instanceMatrix.needsUpdate = true;
      lowerVomThroatRef.current.instanceMatrix.needsUpdate = true;
    }

    if (upperVomitoryRef.current && upperVomThroatRef.current && showUpperBowl) {
      for (let i = 0; i < vomCount; i++) {
        const b = i * 2 + 1;
        const theta = ((b + 0.5) / bays) * Math.PI * 2;
        const rx = g.upperBowlInnerRadiusX + (g.upperBowlOuterRadiusX - g.upperBowlInnerRadiusX) * 0.36;
        const y = g.upperBowlStartY + (g.upperBowlEndY - g.upperBowlStartY) * 0.36;
        dummy.position.set(Math.cos(theta) * rx, y + 1.5, Math.sin(theta) * rx * g.bowlAspectZ);
        dummy.rotation.set(0, -theta + Math.PI / 2, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        upperVomitoryRef.current.setMatrixAt(i, dummy.matrix);

        dummy.position.set(
          Math.cos(theta) * (rx + 0.6),
          y + 1.2,
          Math.sin(theta) * (rx + 0.6) * g.bowlAspectZ,
        );
        dummy.updateMatrix();
        upperVomThroatRef.current.setMatrixAt(i, dummy.matrix);
      }
      upperVomitoryRef.current.instanceMatrix.needsUpdate = true;
      upperVomThroatRef.current.instanceMatrix.needsUpdate = true;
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

          {/* Lower Tier Armless Molded Polypropylene Spectator Chairs & LOD 1 Riser Brackets */}
          <instancedMesh
            key={`lower-seats-${lodTier}`}
            ref={lowerSeatsRef}
            args={[activeSeatProto, undefined, lowerSeatTransforms.length]}
            castShadow
            receiveShadow
          >
            <meshStandardMaterial roughness={0.44} metalness={0.04} />
          </instancedMesh>
          {lodTier === 1 && (
            <instancedMesh
              ref={lowerSeatBracketsRef}
              args={[geometries.seatBracketProto, undefined, lowerSeatTransforms.length]}
              castShadow
            >
              <meshStandardMaterial
                color="#263140"
                bumpMap={textures.brushedSteelBumpTexture ?? undefined}
                bumpScale={0.015}
                metalness={0.74}
                roughness={0.34}
              />
            </instancedMesh>
          )}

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
              castShadow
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

            <instancedMesh ref={mullionRef} args={[undefined, undefined, 96]} castShadow>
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
            castShadow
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

          {/* Upper Tier Armless Molded Polypropylene Spectator Chairs & LOD 1 Riser Brackets */}
          <instancedMesh
            key={`upper-seats-${lodTier}`}
            ref={upperSeatsRef}
            args={[activeSeatProto, undefined, upperSeatTransforms.length]}
            castShadow
            receiveShadow
          >
            <meshStandardMaterial roughness={0.44} metalness={0.04} />
          </instancedMesh>
          {lodTier === 1 && (
            <instancedMesh
              ref={upperSeatBracketsRef}
              args={[geometries.seatBracketProto, undefined, upperSeatTransforms.length]}
              castShadow
            >
              <meshStandardMaterial
                color="#263140"
                bumpMap={textures.brushedSteelBumpTexture ?? undefined}
                bumpScale={0.015}
                metalness={0.74}
                roughness={0.34}
              />
            </instancedMesh>
          )}
        </group>
      )}
    </group>
  );
}
