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
import type { NmsProceduralTextureSet } from '../utils/proceduralTextures';

interface SeatingBowlProps {
  showLowerBowl: boolean;
  showUpperBowl: boolean;
  lightingMode: NmsLightingPresetId;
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
  const indices: number[] = [];
  const pLen = profile.length;

  for (let i = 0; i <= radialSegments; i++) {
    const theta = (i / radialSegments) * Math.PI * 2;
    const cos = Math.cos(theta);
    const sin = Math.sin(theta);
    for (let j = 0; j < pLen; j++) {
      const [r, y] = profile[j];
      positions.push(cos * r, y, sin * r * aspectZ);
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
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

function buildErgonomicSeatPrototype(): THREE.BufferGeometry {
  const pan = new THREE.BoxGeometry(0.68, 0.14, 0.56);
  pan.translate(0, 0.12, 0.08);
  const back = new THREE.BoxGeometry(0.68, 0.56, 0.14);
  back.rotateX(-0.14);
  back.translate(0, 0.42, -0.18);
  const merged = mergeGeometries([pan, back], false);
  pan.dispose();
  back.dispose();
  return merged ?? new THREE.BoxGeometry(0.68, 0.58, 0.56);
}

/**
 * Computes smallest circular angular difference (0..180 deg) between thetaRad and targetDeg.
 */
function angularDiffDeg(thetaRad: number, targetDeg: number): number {
  const deg = ((thetaRad * 180) / Math.PI + 360) % 360;
  const t = ((targetDeg % 360) + 360) % 360;
  const diff = Math.abs(deg - t);
  return Math.min(diff, 360 - diff);
}

/**
 * Renders Narendra Modi Stadium's massive 2-tier precast bowl, radial staircases & handrails,
 * 48 recessed vomitory entry tunnels with gate plaques, 76 glazed hospitality boxes with interior
 * lounge depth & accessible wheelchair promenade, Adani South Pavilion complex, twin jumbo screens,
 * 360° mid-tier LED fascia, and 28,000+ GPU-instanced contoured seats.
 */
export function SeatingBowl({
  showLowerBowl,
  showUpperBowl,
  lightingMode,
  textures,
  selectedZoneId,
  selectedSectorId = null,
  onSelectZone,
}: SeatingBowlProps) {
  const g = NMS_ARCHITECTURAL_SPEC.geometry;

  const lowerSeatsRef = useRef<THREE.InstancedMesh | null>(null);
  const upperSeatsRef = useRef<THREE.InstancedMesh | null>(null);
  const lowerStairRailsRef = useRef<THREE.InstancedMesh | null>(null);
  const upperStairRailsRef = useRef<THREE.InstancedMesh | null>(null);
  const lowerVomitoryRef = useRef<THREE.InstancedMesh | null>(null);
  const upperVomitoryRef = useRef<THREE.InstancedMesh | null>(null);
  const lowerVomThroatRef = useRef<THREE.InstancedMesh | null>(null);
  const upperVomThroatRef = useRef<THREE.InstancedMesh | null>(null);
  const wheelchairBayRef = useRef<THREE.InstancedMesh | null>(null);
  const suiteInteriorPodRef = useRef<THREE.InstancedMesh | null>(null);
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

    // Accessible promenade & hospitality upper balustrade ring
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

    const seatProto = buildErgonomicSeatPrototype();

    return {
      lowerBowlGeom,
      upperBowlGeom,
      midConcourseGeom,
      corporateGlassGeom,
      accessibleRailGeom,
      ledFasciaGeom,
      balustradeGeom,
      seatProto,
    };
  }, [g]);

  useEffect(() => {
    return () => {
      Object.values(geometries).forEach((geom) => geom.dispose());
    };
  }, [geometries]);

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
    const rows = 14;
    for (let r = 0; r < rows; r++) {
      const t = (r + 0.5) / rows;
      const rx =
        g.lowerBowlInnerRadiusX +
        2.0 +
        (g.lowerBowlOuterRadiusX - g.lowerBowlInnerRadiusX - 3.5) * t;
      const y = g.lowerBowlStartY + 0.3 + (g.lowerBowlEndY - g.lowerBowlStartY - 0.3) * t;
      const colsPerBay = Math.max(8, Math.round((rx * Math.PI * 2) / bays / 1.45));

      for (let b = 0; b < bays; b++) {
        // Leave vomitory portal break in rows 9-12 on every second bay
        const hasVomitoryHere = b % 2 === 0 && r >= 9 && r <= 11;
        for (let c = 1; c < colsPerBay - 1; c++) {
          if (hasVomitoryHere && Math.abs(c - colsPerBay / 2) < 1.6) continue;
          const theta = ((b + c / colsPerBay) / bays) * Math.PI * 2;
          const x = Math.cos(theta) * rx;
          const z = Math.sin(theta) * rx * g.bowlAspectZ;
          const deg = ((theta * 180) / Math.PI + 360) % 360;
          if (r < 5 && ((deg > 84 && deg < 96) || (deg > 264 && deg < 276))) {
            continue;
          }
          items.push({
            x,
            y,
            z,
            theta,
            rotY: Math.atan2(-x, -z),
            colorHex: resolveNmsSeatColorHex(b, r, false),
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
    const rows = 16;
    for (let r = 0; r < rows; r++) {
      const t = (r + 0.5) / rows;
      const rx =
        g.upperBowlInnerRadiusX +
        2.2 +
        (g.upperBowlOuterRadiusX - g.upperBowlInnerRadiusX - 4.0) * t;
      const y = g.upperBowlStartY + 0.3 + (g.upperBowlEndY - g.upperBowlStartY - 0.4) * t;
      const colsPerBay = Math.max(10, Math.round((rx * Math.PI * 2) / bays / 1.55));

      for (let b = 0; b < bays; b++) {
        const hasVomitoryHere = b % 2 === 1 && r >= 5 && r <= 7;
        for (let c = 1; c < colsPerBay - 1; c++) {
          if (hasVomitoryHere && Math.abs(c - colsPerBay / 2) < 1.6) continue;
          const theta = ((b + c / colsPerBay) / bays) * Math.PI * 2;
          const x = Math.cos(theta) * rx;
          const z = Math.sin(theta) * rx * g.bowlAspectZ;
          items.push({
            x,
            y,
            z,
            theta,
            rotY: Math.atan2(-x, -z),
            colorHex: resolveNmsSeatColorHex(b, r, true),
          });
        }
      }
    }
    return items;
  }, [g]);

  // Populate seats cleanly & highlight selected stand sector when picked
  useEffect(() => {
    const populate = (
      mesh: THREE.InstancedMesh | null,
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
        dummy.scale.set(1.18, 1.18, 1.18);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);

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
    };

    populate(lowerSeatsRef.current, lowerSeatTransforms);
    populate(upperSeatsRef.current, upperSeatTransforms);
  }, [
    lowerSeatTransforms,
    upperSeatTransforms,
    showLowerBowl,
    showUpperBowl,
    selectedSector,
  ]);

  // Populate 48 radial staircase handrails, 24+24 recessed vomitories, 24 accessible bays,
  // 48 corporate interior lounge counter pods, 48 exterior concrete raker fins, and 96 suite mullions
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

    // Lower & upper stair handrails along bay aisles
    if (lowerStairRailsRef.current && showLowerBowl) {
      for (let i = 0; i < bays; i++) {
        const theta = (i / bays) * Math.PI * 2;
        const pIn = new THREE.Vector3(
          Math.cos(theta) * (g.lowerBowlInnerRadiusX + 1.5),
          g.lowerBowlStartY + 1.0,
          Math.sin(theta) * (g.lowerBowlInnerRadiusX + 1.5) * g.bowlAspectZ,
        );
        const pOut = new THREE.Vector3(
          Math.cos(theta) * (g.lowerBowlOuterRadiusX - 1.5),
          g.lowerBowlEndY + 1.0,
          Math.sin(theta) * (g.lowerBowlOuterRadiusX - 1.5) * g.bowlAspectZ,
        );
        orientSegment(pIn, pOut);
        lowerStairRailsRef.current.setMatrixAt(i, dummy.matrix);
      }
      lowerStairRailsRef.current.instanceMatrix.needsUpdate = true;
    }

    if (upperStairRailsRef.current && showUpperBowl) {
      for (let i = 0; i < bays; i++) {
        const theta = (i / bays) * Math.PI * 2;
        const pIn = new THREE.Vector3(
          Math.cos(theta) * (g.upperBowlInnerRadiusX + 1.8),
          g.upperBowlStartY + 1.1,
          Math.sin(theta) * (g.upperBowlInnerRadiusX + 1.8) * g.bowlAspectZ,
        );
        const pOut = new THREE.Vector3(
          Math.cos(theta) * (g.upperBowlOuterRadiusX - 1.8),
          g.upperBowlEndY + 1.0,
          Math.sin(theta) * (g.upperBowlOuterRadiusX - 1.8) * g.bowlAspectZ,
        );
        orientSegment(pIn, pOut);
        upperStairRailsRef.current.setMatrixAt(i, dummy.matrix);
      }
      upperStairRailsRef.current.instanceMatrix.needsUpdate = true;
    }

    // 24 Lower + 24 Upper Vomitory Spectator Tunnels & Dark Interior Throats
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

    // 24 Accessible Wheelchair Promenade Viewing Platforms along mid concourse edge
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

    // 48 Interior Corporate Hospitality Lounge Counter/Sofa Pods visible behind glazing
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

    // 48 exterior concrete raker beams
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

    // 96 Corporate Box Steel Mullions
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
  }, [g, showLowerBowl, showUpperBowl]);

  const isFloodlit = lightingMode !== 'daylight';
  const suiteGlow =
    lightingMode === 'night' ? 1.25 : lightingMode === 'sunset' ? 0.8 : 0.16;

  return (
    <group name="NMS_Seating_Bowl">
      {/* Lower Precast Concrete Bowl, Stairs, Vomitories & Corporate Hospitality Ring */}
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
              roughness={0.86}
              metalness={0.08}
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

          {/* 48 Lower Bowl Stair Handrails */}
          <instancedMesh ref={lowerStairRailsRef} args={[undefined, undefined, g.structuralBayCount]}>
            <cylinderGeometry args={[0.07, 0.07, 1, 6]} />
            <meshStandardMaterial
              color="#fbbf24"
              emissive="#f59e0b"
              emissiveIntensity={isFloodlit ? 0.45 : 0.1}
              metalness={0.75}
              roughness={0.3}
            />
          </instancedMesh>

          {/* 24 Lower Bowl Vomitory Tunnel Portals & Dark Entry Throats */}
          <instancedMesh
            ref={lowerVomitoryRef}
            args={[undefined, undefined, g.structuralBayCount / 2]}
            castShadow
          >
            <boxGeometry args={[4.4, 2.8, 3.2]} />
            <meshStandardMaterial color="#cbd5e1" roughness={0.7} />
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

          {/* Lower Tier Instanced Contoured Seats */}
          <instancedMesh
            ref={lowerSeatsRef}
            args={[geometries.seatProto, undefined, lowerSeatTransforms.length]}
            castShadow
            receiveShadow
          >
            <meshStandardMaterial roughness={0.48} metalness={0.08} />
          </instancedMesh>

          {/* Mid-Tier Hospitality / Corporate Boxes, Wheelchair Promenade & Adani South Pavilion */}
          <group
            onClick={(e) => {
              e.stopPropagation();
              onSelectZone('pavilion_suites');
            }}
          >
            <mesh receiveShadow castShadow geometry={geometries.midConcourseGeom}>
              <meshStandardMaterial color="#475569" roughness={0.82} metalness={0.14} />
            </mesh>

            {/* Accessible Mid-Tier Wheelchair Guardrail & 24 Dedicated Viewing Platforms */}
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

            {/* Interior Corporate Lounge Slabs / Bar Counters (visible through glazed boxes) */}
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

            {/* 76 Corporate Boxes Architectural Glass Curtain Ribbon */}
            <mesh geometry={geometries.corporateGlassGeom}>
              <meshPhysicalMaterial
                color="#0f172a"
                transparent
                opacity={0.56}
                roughness={0.12}
                metalness={0.82}
                emissive={isSuiteHighlighted ? '#34d399' : '#f59e0b'}
                emissiveIntensity={isSuiteHighlighted ? 0.55 : suiteGlow * 0.55}
              />
            </mesh>

            {/* Suite Vertical Steel Mullions */}
            <instancedMesh ref={mullionRef} args={[undefined, undefined, 96]} castShadow>
              <boxGeometry args={[0.38, g.corporateBoxTopY - g.corporateBoxBottomY + 0.3, 0.7]} />
              <meshStandardMaterial color="#cbd5e1" metalness={0.78} roughness={0.28} />
            </instancedMesh>

            {/* South End Adani Players & Members Pavilion Complex (+Z) */}
            <group position={[0, 22.0, g.lowerBowlOuterRadiusX * g.bowlAspectZ + 6]}>
              <mesh castShadow receiveShadow>
                <boxGeometry args={[52, 9.0, 16]} />
                <meshStandardMaterial color="#334155" metalness={0.58} roughness={0.36} />
              </mesh>
              {/* Multi-level Members Terrace Balcony */}
              <mesh castShadow position={[0, -2.8, -8.5]}>
                <boxGeometry args={[48, 0.65, 4.2]} />
                <meshStandardMaterial color="#94a3b8" metalness={0.7} roughness={0.3} />
              </mesh>
              {/* Illuminated Hospitality Lounge Glazing */}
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
              roughness={0.86}
              metalness={0.08}
              emissive={isBowlHighlighted ? '#10b981' : '#000000'}
              emissiveIntensity={isBowlHighlighted ? 0.16 : 0}
            />
          </mesh>

          {/* 48 Upper Bowl Stair Handrails */}
          <instancedMesh ref={upperStairRailsRef} args={[undefined, undefined, g.structuralBayCount]}>
            <cylinderGeometry args={[0.07, 0.07, 1, 6]} />
            <meshStandardMaterial
              color="#fbbf24"
              emissive="#f59e0b"
              emissiveIntensity={isFloodlit ? 0.45 : 0.1}
              metalness={0.75}
              roughness={0.3}
            />
          </instancedMesh>

          {/* 24 Upper Bowl Vomitory Tunnels & Dark Throats */}
          <instancedMesh
            ref={upperVomitoryRef}
            args={[undefined, undefined, g.structuralBayCount / 2]}
            castShadow
          >
            <boxGeometry args={[4.4, 2.8, 3.2]} />
            <meshStandardMaterial color="#cbd5e1" roughness={0.7} />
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

          {/* Mid-Tier 360° LED Scoreboard/Fascia Ring */}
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

          {/* Twin Upper-Bowl HD Jumbo Video Scoreboards (North Reliance & South Adani Ends) */}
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

          {/* Exterior Sculptural Precast Raker Fins Supporting Upper Bowl */}
          <instancedMesh
            ref={rakerFinsRef}
            args={[undefined, undefined, g.structuralBayCount]}
            castShadow
            receiveShadow
          >
            <boxGeometry args={[1.6, 34, 4.2]} />
            <meshStandardMaterial color="#94a3b8" roughness={0.76} metalness={0.18} />
          </instancedMesh>

          {/* Upper Tier Instanced Contoured Seats */}
          <instancedMesh
            ref={upperSeatsRef}
            args={[geometries.seatProto, undefined, upperSeatTransforms.length]}
            castShadow
            receiveShadow
          >
            <meshStandardMaterial roughness={0.48} metalness={0.08} />
          </instancedMesh>
        </group>
      )}
    </group>
  );
}
