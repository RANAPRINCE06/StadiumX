import { memo, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import {
  LIGHTING_PRESET_CONFIG,
  NMS_ARCHITECTURAL_SPEC,
  type NmsArchitecturalZoneId,
  type NmsLightingPresetId,
} from '../nmsArchitectData';
import type { NmsProceduralTextureSet } from '../utils/proceduralTextures';
import type { NmsLodTier } from '../utils/lodUtils';

interface RoofAndFacadeProps {
  showFacade: boolean;
  showRoof: boolean;
  lightingMode: NmsLightingPresetId;
  lodTier: NmsLodTier;
  textures: NmsProceduralTextureSet;
  selectedZoneId: NmsArchitecturalZoneId | null;
  onSelectZone: (zone: NmsArchitecturalZoneId) => void;
}

/**
 * Generates an elliptical structural steel ring tube along a fixed radiusX, aspectZ, and elevationY.
 */
function buildEllipticalRingTube(params: {
  radiusX: number;
  aspectZ: number;
  y: number;
  tubeRadius: number;
  radialSegments?: number;
}): THREE.TubeGeometry {
  const { radiusX, aspectZ, y, tubeRadius, radialSegments = 128 } = params;
  const points: THREE.Vector3[] = [];
  for (let i = 0; i < radialSegments; i++) {
    const theta = (i / radialSegments) * Math.PI * 2;
    points.push(
      new THREE.Vector3(Math.cos(theta) * radiusX, y, Math.sin(theta) * radiusX * aspectZ),
    );
  }
  const curve = new THREE.CatmullRomCurve3(points, true);
  return new THREE.TubeGeometry(curve, radialSegments * 2, tubeRadius, 10, true);
}

/**
 * Generates Walter P Moore's lightweight 48-bay anticlastic scalloped PTFE membrane mesh:
 * radial ridges align with the 48 primary truss ribs while valley troughs tension downward
 * between columns, capturing dramatic daylight & floodlit subsurface highlights.
 */
function buildScallopedPtfeMembraneGeometry(params: {
  innerRadiusX: number;
  outerRadiusX: number;
  aspectZ: number;
  innerY: number;
  outerY: number;
  bays: number;
}): THREE.BufferGeometry {
  const { innerRadiusX, outerRadiusX, aspectZ, innerY, outerY, bays } = params;
  const subPerBay = 6;
  const angularSegs = bays * subPerBay;
  const radialRings = 16;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let a = 0; a <= angularSegs; a++) {
    const bayPhase = ((a % subPerBay) / subPerBay) * Math.PI * 2;
    const valleyDip = Math.sin(bayPhase * 0.5);
    const theta = (a / angularSegs) * Math.PI * 2;
    const cos = Math.cos(theta);
    const sin = Math.sin(theta);

    for (let r = 0; r <= radialRings; r++) {
      const rt = r / radialRings;
      const rx = outerRadiusX + (innerRadiusX - outerRadiusX) * rt;
      const edgeScallop =
        rt > 0.68 ? Math.pow((rt - 0.68) / 0.32, 1.35) * valleyDip * 2.4 : 0;
      const effectiveRx = rx + edgeScallop;
      const archCurve = Math.sin(rt * Math.PI) * 2.55;
      const baseHeight = outerY + (innerY - outerY) * rt + archCurve;
      const saddleDipY = valleyDip * (1.65 * Math.sin(rt * Math.PI) + 0.72);
      const y = baseHeight - saddleDipY;

      positions.push(cos * effectiveRx, y, sin * effectiveRx * aspectZ);
      uvs.push((a / angularSegs) * bays, rt);
    }
  }

  const ringStride = radialRings + 1;
  for (let a = 0; a < angularSegs; a++) {
    for (let r = 0; r < radialRings; r++) {
      const i0 = a * ringStride + r;
      const i1 = (a + 1) * ringStride + r;
      const i2 = (a + 1) * ringStride + (r + 1);
      const i3 = a * ringStride + (r + 1);
      indices.push(i0, i1, i3, i1, i2, i3);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Renders Narendra Modi Stadium's articulated exterior structure & roof engineering:
 * - 48 Y-columns with tapered concrete plinth shoes, cast bifurcation collars, and top clevis joints
 * - 3-tier segmented facade aluminum cassette panels + cardinal cantilevered entrance canopies
 * - Double-chord compression & inner tension ring trusses + visible underside purlins & tie struts
 * - 48-bay anticlastic translucent PTFE membrane canopy + recessed multi-emitter LED floodlight halo
 */
function RoofAndFacadeComponent({
  showFacade,
  showRoof,
  lightingMode,
  lodTier,
  textures,
  selectedZoneId,
  onSelectZone,
}: RoofAndFacadeProps) {
  const g = NMS_ARCHITECTURAL_SPEC.geometry;
  const lightCfg = LIGHTING_PRESET_CONFIG[lightingMode];

  // Exterior facade & Y-column joint InstancedMeshes
  const yPlinthShoeRef = useRef<THREE.InstancedMesh | null>(null);
  const yStemRef = useRef<THREE.InstancedMesh | null>(null);
  const yForkCollarRef = useRef<THREE.InstancedMesh | null>(null);
  const yArmLeftRef = useRef<THREE.InstancedMesh | null>(null);
  const yArmRightRef = useRef<THREE.InstancedMesh | null>(null);
  const yClevisCapRef = useRef<THREE.InstancedMesh | null>(null);
  const louverLowerRef = useRef<THREE.InstancedMesh | null>(null);
  const louverUpperRef = useRef<THREE.InstancedMesh | null>(null);
  const curtainWallSpandrelRef = useRef<THREE.InstancedMesh | null>(null);
  const verticalMullionFinRef = useRef<THREE.InstancedMesh | null>(null);
  const downspoutRef = useRef<THREE.InstancedMesh | null>(null);
  const anchorBoltRef = useRef<THREE.InstancedMesh | null>(null);

  // Roof structure & LED halo InstancedMeshes
  const radialTrussRef = useRef<THREE.InstancedMesh | null>(null);
  const underChordStrutRef = useRef<THREE.InstancedMesh | null>(null);
  const trussWebTieRef = useRef<THREE.InstancedMesh | null>(null);
  const ptfeBattenRef = useRef<THREE.InstancedMesh | null>(null);
  const valleyCableRef = useRef<THREE.InstancedMesh | null>(null);
  const ledHoodRef = useRef<THREE.InstancedMesh | null>(null);
  const ledPodRef = useRef<THREE.InstancedMesh | null>(null);
  const gussetPlateRef = useRef<THREE.InstancedMesh | null>(null);
  const ledOpticLensRef = useRef<THREE.InstancedMesh | null>(null);

  const ptfeGeometry = useMemo(
    () =>
      buildScallopedPtfeMembraneGeometry({
        innerRadiusX: g.roofInnerRadiusX,
        outerRadiusX: g.roofOuterRadiusX,
        aspectZ: g.bowlAspectZ,
        innerY: g.roofInnerRingY,
        outerY: g.roofOuterEdgeY,
        bays: g.structuralBayCount,
      }),
    [g],
  );

  // Double-chord outer compression rings & inner tension rings + underside purlins
  const outerTopRingGeom = useMemo(
    () =>
      buildEllipticalRingTube({
        radiusX: g.roofOuterRadiusX,
        aspectZ: g.bowlAspectZ,
        y: g.roofOuterEdgeY,
        tubeRadius: 0.92,
      }),
    [g],
  );

  const outerBottomRingGeom = useMemo(
    () =>
      buildEllipticalRingTube({
        radiusX: g.roofOuterRadiusX - 0.8,
        aspectZ: g.bowlAspectZ,
        y: g.roofOuterEdgeY - 2.3,
        tubeRadius: 0.62,
      }),
    [g],
  );

  const midPurlinRingGeom1 = useMemo(
    () =>
      buildEllipticalRingTube({
        radiusX: g.roofOuterRadiusX * 0.6 + g.roofInnerRadiusX * 0.4,
        aspectZ: g.bowlAspectZ,
        y: g.roofOuterEdgeY - 0.25,
        tubeRadius: 0.34,
      }),
    [g],
  );

  const midPurlinRingGeom2 = useMemo(
    () =>
      buildEllipticalRingTube({
        radiusX: g.roofOuterRadiusX * 0.3 + g.roofInnerRadiusX * 0.7,
        aspectZ: g.bowlAspectZ,
        y: g.roofInnerRingY + 0.55,
        tubeRadius: 0.32,
      }),
    [g],
  );

  const innerTensionRingGeom = useMemo(
    () =>
      buildEllipticalRingTube({
        radiusX: g.roofInnerRadiusX,
        aspectZ: g.bowlAspectZ,
        y: g.roofInnerRingY,
        tubeRadius: 0.84,
      }),
    [g],
  );

  const catwalkHaloGeom = useMemo(
    () =>
      buildEllipticalRingTube({
        radiusX: g.roofInnerRadiusX + 1.35,
        aspectZ: g.bowlAspectZ,
        y: g.roofInnerRingY - 1.25,
        tubeRadius: 0.52,
      }),
    [g],
  );

  const facadeSpandrelRingGeom = useMemo(
    () =>
      buildEllipticalRingTube({
        radiusX: g.upperBowlOuterRadiusX + 1.9,
        aspectZ: g.bowlAspectZ,
        y: g.podiumDeckY + 18.2,
        tubeRadius: 0.58,
      }),
    [g],
  );

  const siphonicGutterRingGeom = useMemo(
    () =>
      buildEllipticalRingTube({
        radiusX: g.roofOuterRadiusX + 0.65,
        aspectZ: g.bowlAspectZ,
        y: g.roofOuterEdgeY - 0.55,
        tubeRadius: 0.44,
      }),
    [g],
  );

  useEffect(() => {
    return () => {
      ptfeGeometry.dispose();
      outerTopRingGeom.dispose();
      outerBottomRingGeom.dispose();
      midPurlinRingGeom1.dispose();
      midPurlinRingGeom2.dispose();
      innerTensionRingGeom.dispose();
      catwalkHaloGeom.dispose();
      facadeSpandrelRingGeom.dispose();
      siphonicGutterRingGeom.dispose();
    };
  }, [
    ptfeGeometry,
    outerTopRingGeom,
    outerBottomRingGeom,
    midPurlinRingGeom1,
    midPurlinRingGeom2,
    innerTensionRingGeom,
    catwalkHaloGeom,
    facadeSpandrelRingGeom,
    siphonicGutterRingGeom,
  ]);

  // Populate 48 articulated Y-Columns, concrete pedestals, collars, clevis caps & multi-band cladding
  useEffect(() => {
    if (!showFacade) return;
    const bays = g.structuralBayCount;
    const dummy = new THREE.Object3D();

    const orientSegment = (start: THREE.Vector3, end: THREE.Vector3, sx = 1, sz = 1) => {
      const mid = start.clone().add(end).multiplyScalar(0.5);
      const dir = end.clone().sub(start);
      const len = dir.length();
      dummy.position.copy(mid);
      dummy.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
      dummy.scale.set(sx, len, sz);
      dummy.updateMatrix();
    };

    for (let i = 0; i < bays; i++) {
      const theta = (i / bays) * Math.PI * 2;
      const thetaPrev = ((i - 0.34) / bays) * Math.PI * 2;
      const thetaNext = ((i + 0.34) / bays) * Math.PI * 2;

      const basePt = new THREE.Vector3(
        Math.cos(theta) * (g.yColumnBaseRadiusX + 4.5),
        g.podiumDeckY,
        Math.sin(theta) * (g.yColumnBaseRadiusX + 4.5) * g.bowlAspectZ,
      );
      const forkPt = new THREE.Vector3(
        Math.cos(theta) * (g.yColumnBaseRadiusX + 1.0),
        g.podiumDeckY + 15.8,
        Math.sin(theta) * (g.yColumnBaseRadiusX + 1.0) * g.bowlAspectZ,
      );
      const topLeft = new THREE.Vector3(
        Math.cos(thetaPrev) * g.roofOuterRadiusX,
        g.roofOuterEdgeY - 0.3,
        Math.sin(thetaPrev) * g.roofOuterRadiusX * g.bowlAspectZ,
      );
      const topRight = new THREE.Vector3(
        Math.cos(thetaNext) * g.roofOuterRadiusX,
        g.roofOuterEdgeY - 0.3,
        Math.sin(thetaNext) * g.roofOuterRadiusX * g.bowlAspectZ,
      );

      if (yPlinthShoeRef.current) {
        dummy.position.set(basePt.x, g.podiumDeckY + 1.15, basePt.z);
        dummy.rotation.set(0, -theta, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        yPlinthShoeRef.current.setMatrixAt(i, dummy.matrix);
      }

      if (yStemRef.current) {
        orientSegment(basePt, forkPt);
        yStemRef.current.setMatrixAt(i, dummy.matrix);
      }

      if (yForkCollarRef.current) {
        dummy.position.copy(forkPt);
        dummy.rotation.set(0, -theta, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        yForkCollarRef.current.setMatrixAt(i, dummy.matrix);
      }

      if (yArmLeftRef.current) {
        orientSegment(forkPt, topLeft);
        yArmLeftRef.current.setMatrixAt(i, dummy.matrix);
      }
      if (yArmRightRef.current) {
        orientSegment(forkPt, topRight);
        yArmRightRef.current.setMatrixAt(i, dummy.matrix);
      }

      if (yClevisCapRef.current) {
        dummy.position.set(
          Math.cos(theta) * g.roofOuterRadiusX,
          g.roofOuterEdgeY - 1.1,
          Math.sin(theta) * g.roofOuterRadiusX * g.bowlAspectZ,
        );
        dummy.rotation.set(0, -theta, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        yClevisCapRef.current.setMatrixAt(i, dummy.matrix);
      }

      const lTheta = ((i + 0.5) / bays) * Math.PI * 2;
      const rMid = g.upperBowlOuterRadiusX + 1.4;
      const cosM = Math.cos(lTheta);
      const sinM = Math.sin(lTheta);

      if (louverLowerRef.current) {
        dummy.position.set(cosM * rMid, g.podiumDeckY + 11.4, sinM * rMid * g.bowlAspectZ);
        dummy.rotation.set(0, -lTheta, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        louverLowerRef.current.setMatrixAt(i, dummy.matrix);
      }
      if (louverUpperRef.current) {
        dummy.position.set(cosM * rMid, g.podiumDeckY + 25.4, sinM * rMid * g.bowlAspectZ);
        dummy.rotation.set(0, -lTheta, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        louverUpperRef.current.setMatrixAt(i, dummy.matrix);
      }
      if (verticalMullionFinRef.current) {
        dummy.position.set(
          Math.cos(theta) * (rMid + 1.1),
          g.podiumDeckY + 18.2,
          Math.sin(theta) * (rMid + 1.1) * g.bowlAspectZ,
        );
        dummy.rotation.set(0, -theta, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        verticalMullionFinRef.current.setMatrixAt(i, dummy.matrix);
      }

      if (curtainWallSpandrelRef.current) {
        dummy.position.set(cosM * (rMid - 0.55), g.podiumDeckY + 18.2, sinM * (rMid - 0.55) * g.bowlAspectZ);
        dummy.rotation.set(0, -lTheta, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        curtainWallSpandrelRef.current.setMatrixAt(i, dummy.matrix);
      }

      if (downspoutRef.current && i % 2 === 0) {
        const pipeRx = g.upperBowlOuterRadiusX + 2.4;
        const topPipe = new THREE.Vector3(
          cosM * (g.roofOuterRadiusX + 0.5),
          g.roofOuterEdgeY - 0.6,
          sinM * (g.roofOuterRadiusX + 0.5) * g.bowlAspectZ,
        );
        const botPipe = new THREE.Vector3(
          cosM * pipeRx,
          g.podiumDeckY + 0.5,
          sinM * pipeRx * g.bowlAspectZ,
        );
        orientSegment(botPipe, topPipe);
        downspoutRef.current.setMatrixAt(i / 2, dummy.matrix);
      }

      if (lodTier === 1 && anchorBoltRef.current) {
        const offsets = [
          [-1.35, -1.35],
          [1.35, -1.35],
          [-1.35, 1.35],
          [1.35, 1.35],
        ];
        const cosT = Math.cos(theta);
        const sinT = Math.sin(theta);
        offsets.forEach(([lx, lz], bIdx) => {
          const wx = basePt.x + lx * cosT - lz * sinT;
          const wz = basePt.z + lx * sinT + lz * cosT;
          dummy.position.set(wx, g.podiumDeckY + 2.38, wz);
          dummy.rotation.set(0, -theta, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          anchorBoltRef.current!.setMatrixAt(i * 4 + bIdx, dummy.matrix);
        });
      }
    }

    [
      yPlinthShoeRef,
      yStemRef,
      yForkCollarRef,
      yArmLeftRef,
      yArmRightRef,
      yClevisCapRef,
      louverLowerRef,
      louverUpperRef,
      curtainWallSpandrelRef,
      verticalMullionFinRef,
      downspoutRef,
      anchorBoltRef,
    ].forEach((ref) => {
      if (ref.current) ref.current.instanceMatrix.needsUpdate = true;
    });
  }, [g, lodTier, showFacade]);

  // Populate 48 double-chord trusses, truss web diagonals, valley cables & LED luminaire pods
  useEffect(() => {
    if (!showRoof) return;
    const bays = g.structuralBayCount;
    const dummy = new THREE.Object3D();

    const orient = (a: THREE.Vector3, b: THREE.Vector3) => {
      const mid = a.clone().add(b).multiplyScalar(0.5);
      const dir = b.clone().sub(a);
      const len = dir.length();
      dummy.position.copy(mid);
      dummy.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
      dummy.scale.set(1, len, 1);
      dummy.updateMatrix();
    };

    for (let i = 0; i < bays; i++) {
      const theta = (i / bays) * Math.PI * 2;
      const cos = Math.cos(theta);
      const sin = Math.sin(theta);

      const pOutTop = new THREE.Vector3(cos * g.roofOuterRadiusX, g.roofOuterEdgeY, sin * g.roofOuterRadiusX * g.bowlAspectZ);
      const pInTop = new THREE.Vector3(cos * g.roofInnerRadiusX, g.roofInnerRingY, sin * g.roofInnerRadiusX * g.bowlAspectZ);
      const pOutBot = new THREE.Vector3(cos * (g.roofOuterRadiusX - 0.8), g.roofOuterEdgeY - 2.3, sin * (g.roofOuterRadiusX - 0.8) * g.bowlAspectZ);
      const pInBot = new THREE.Vector3(cos * (g.roofInnerRadiusX + 1.3), g.roofInnerRingY - 1.3, sin * (g.roofInnerRadiusX + 1.3) * g.bowlAspectZ);

      if (radialTrussRef.current) {
        orient(pOutTop, pInTop);
        radialTrussRef.current.setMatrixAt(i, dummy.matrix);
      }

      if (underChordStrutRef.current) {
        orient(pOutBot, pInBot);
        underChordStrutRef.current.setMatrixAt(i, dummy.matrix);
      }

      if (trussWebTieRef.current) {
        const midTop = pOutTop.clone().lerp(pInTop, 0.52);
        orient(pOutBot, midTop);
        trussWebTieRef.current.setMatrixAt(i, dummy.matrix);
      }

      if (ptfeBattenRef.current) {
        const battenOut = pOutTop.clone().add(new THREE.Vector3(0, 0.42, 0));
        const battenIn = pInTop.clone().add(new THREE.Vector3(0, 0.36, 0));
        orient(battenOut, battenIn);
        ptfeBattenRef.current.setMatrixAt(i, dummy.matrix);
      }

      if (valleyCableRef.current) {
        const vTheta = ((i + 0.5) / bays) * Math.PI * 2;
        const vOut = new THREE.Vector3(
          Math.cos(vTheta) * g.roofOuterRadiusX,
          g.roofOuterEdgeY - 0.9,
          Math.sin(vTheta) * g.roofOuterRadiusX * g.bowlAspectZ,
        );
        const vIn = new THREE.Vector3(
          Math.cos(vTheta) * (g.roofInnerRadiusX + 2.0),
          g.roofInnerRingY - 1.35,
          Math.sin(vTheta) * (g.roofInnerRadiusX + 2.0) * g.bowlAspectZ,
        );
        orient(vOut, vIn);
        valleyCableRef.current.setMatrixAt(i, dummy.matrix);
      }

      if (ledHoodRef.current && ledPodRef.current) {
        const podRx = g.roofInnerRadiusX + 1.15;
        const px = cos * podRx;
        const pz = sin * podRx * g.bowlAspectZ;
        dummy.position.set(px, g.roofInnerRingY - 1.5, pz);
        dummy.lookAt(0, 1.5, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        ledHoodRef.current.setMatrixAt(i, dummy.matrix);

        dummy.position.set(
          cos * (podRx - 0.25),
          g.roofInnerRingY - 1.65,
          sin * (podRx - 0.25) * g.bowlAspectZ,
        );
        dummy.lookAt(0, 1.5, 0);
        dummy.updateMatrix();
        ledPodRef.current.setMatrixAt(i, dummy.matrix);

        if (lodTier === 1 && ledOpticLensRef.current) {
          for (let l = 0; l < 6; l++) {
            const latShift = (l - 2.5) * 0.68;
            const lx = px - sin * latShift - cos * 0.34;
            const lz = pz + cos * latShift - sin * 0.34;
            dummy.position.set(lx, g.roofInnerRingY - 1.72, lz);
            dummy.lookAt(0, 1.5, 0);
            dummy.scale.set(1, 1, 1);
            dummy.updateMatrix();
            ledOpticLensRef.current.setMatrixAt(i * 6 + l, dummy.matrix);
          }
        }
      }

      if (lodTier === 1 && gussetPlateRef.current) {
        const gOuter = pOutTop.clone().lerp(pOutBot, 0.45);
        dummy.position.copy(gOuter);
        dummy.rotation.set(0, -theta, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        gussetPlateRef.current.setMatrixAt(i * 2, dummy.matrix);

        const gInner = pInTop.clone().lerp(pInBot, 0.48);
        dummy.position.copy(gInner);
        dummy.rotation.set(0, -theta, 0);
        dummy.scale.set(0.82, 0.82, 0.82);
        dummy.updateMatrix();
        gussetPlateRef.current.setMatrixAt(i * 2 + 1, dummy.matrix);
      }
    }

    [
      radialTrussRef,
      underChordStrutRef,
      trussWebTieRef,
      ptfeBattenRef,
      valleyCableRef,
      ledHoodRef,
      ledPodRef,
      gussetPlateRef,
      ledOpticLensRef,
    ].forEach((ref) => {
      if (ref.current) ref.current.instanceMatrix.needsUpdate = true;
    });
  }, [g, lodTier, showRoof]);

  const yColHighlighted = selectedZoneId === 'y_columns';
  const roofHighlighted = selectedZoneId === 'ptfe_canopy';
  const ledHighlighted = selectedZoneId === 'led_ring';

  // 4 Cardinal cantilevered architectural entry canopies anchored to perimeter columns
  const entranceCanopies = useMemo(
    () => [
      { label: 'North Gate Canopy', pos: [0, g.podiumDeckY + 5.6, -(g.yColumnBaseRadiusX * g.bowlAspectZ + 10)] as const, rotY: 0 },
      { label: 'South Gate Canopy', pos: [0, g.podiumDeckY + 5.6, g.yColumnBaseRadiusX * g.bowlAspectZ + 10] as const, rotY: Math.PI },
      { label: 'East Gate Canopy', pos: [g.yColumnBaseRadiusX + 10, g.podiumDeckY + 5.6, 0] as const, rotY: -Math.PI / 2 },
      { label: 'West Gate Canopy', pos: [-(g.yColumnBaseRadiusX + 10), g.podiumDeckY + 5.6, 0] as const, rotY: Math.PI / 2 },
    ],
    [g],
  );

  return (
    <group name="NMS_Roof_And_Facade">
      {/* Perimeter Y-Column Colonnade, Joints & Multi-Tier Cladding Envelope */}
      {showFacade && (
        <group
          onClick={(e) => {
            e.stopPropagation();
            onSelectZone('y_columns');
          }}
        >
          {/* Tapered Concrete Base Plinth Pedestals */}
          <instancedMesh
            ref={yPlinthShoeRef}
            args={[undefined, undefined, g.structuralBayCount]}
            castShadow
            receiveShadow
          >
            <cylinderGeometry args={[1.55, 2.25, 2.3, 12]} />
            <meshStandardMaterial
              color="#64748b"
              bumpMap={textures.concreteBumpTexture ?? undefined}
              bumpScale={0.04}
              roughness={0.82}
              metalness={0.12}
            />
          </instancedMesh>

          {/* LOD 1 Plinth Anchor-Bolt Studs & Washer Plates */}
          {lodTier === 1 && (
            <instancedMesh
              ref={anchorBoltRef}
              args={[undefined, undefined, g.structuralBayCount * 4]}
            >
              <cylinderGeometry args={[0.14, 0.16, 0.42, 6]} />
              <meshStandardMaterial color="#cbd5e1" metalness={0.88} roughness={0.22} />
            </instancedMesh>
          )}

          {/* Main Y-Column Lower Steel Trunks */}
          <instancedMesh
            ref={yStemRef}
            args={[undefined, undefined, g.structuralBayCount]}
            castShadow
            receiveShadow
          >
            <cylinderGeometry args={[0.92, 1.22, 1, 14]} />
            <meshStandardMaterial
              color="#dce4ee"
              bumpMap={textures.brushedSteelBumpTexture ?? undefined}
              bumpScale={0.025}
              metalness={0.66}
              roughness={0.28}
              emissive={yColHighlighted ? '#10b981' : '#000000'}
              emissiveIntensity={yColHighlighted ? 0.35 : 0}
            />
          </instancedMesh>

          {/* Cast-Steel Y-Bifurcation Saddle Nodes */}
          <instancedMesh
            ref={yForkCollarRef}
            args={[undefined, undefined, g.structuralBayCount]}
          >
            <cylinderGeometry args={[1.45, 1.35, 1.85, 12]} />
            <meshStandardMaterial
              color="#475569"
              bumpMap={textures.brushedSteelBumpTexture ?? undefined}
              bumpScale={0.02}
              metalness={0.82}
              roughness={0.26}
            />
          </instancedMesh>

          {/* Left Y-Column Bifurcated Compression Arms */}
          <instancedMesh
            ref={yArmLeftRef}
            args={[undefined, undefined, g.structuralBayCount]}
            castShadow
          >
            <cylinderGeometry args={[0.68, 0.86, 1, 12]} />
            <meshStandardMaterial
              color="#e2e8f0"
              bumpMap={textures.brushedSteelBumpTexture ?? undefined}
              bumpScale={0.025}
              metalness={0.66}
              roughness={0.28}
              emissive={yColHighlighted ? '#10b981' : '#000000'}
              emissiveIntensity={yColHighlighted ? 0.35 : 0}
            />
          </instancedMesh>

          {/* Right Y-Column Bifurcated Compression Arms */}
          <instancedMesh
            ref={yArmRightRef}
            args={[undefined, undefined, g.structuralBayCount]}
            castShadow
          >
            <cylinderGeometry args={[0.68, 0.86, 1, 12]} />
            <meshStandardMaterial
              color="#e2e8f0"
              bumpMap={textures.brushedSteelBumpTexture ?? undefined}
              bumpScale={0.025}
              metalness={0.66}
              roughness={0.28}
              emissive={yColHighlighted ? '#10b981' : '#000000'}
              emissiveIntensity={yColHighlighted ? 0.35 : 0}
            />
          </instancedMesh>

          {/* Top Ring Clevis Connection Caps */}
          <instancedMesh
            ref={yClevisCapRef}
            args={[undefined, undefined, g.structuralBayCount]}
          >
            <boxGeometry args={[2.1, 2.1, 2.6]} />
            <meshStandardMaterial
              color="#334155"
              bumpMap={textures.brushedSteelBumpTexture ?? undefined}
              bumpScale={0.02}
              metalness={0.84}
              roughness={0.25}
            />
          </instancedMesh>

          {/* Lower & Upper Segmented Architectural Louver Cassette Bands */}
          <instancedMesh
            ref={louverLowerRef}
            args={[undefined, undefined, g.structuralBayCount]}
            castShadow
            receiveShadow
          >
            <boxGeometry args={[0.52, 5.2, 16.5]} />
            <meshStandardMaterial
              color="#475569"
              map={textures.louverCladdingTexture ?? undefined}
              metalness={0.68}
              roughness={0.36}
            />
          </instancedMesh>

          <instancedMesh
            ref={louverUpperRef}
            args={[undefined, undefined, g.structuralBayCount]}
            castShadow
            receiveShadow
          >
            <boxGeometry args={[0.52, 8.8, 17.2]} />
            <meshStandardMaterial
              color="#384454"
              map={textures.louverCladdingTexture ?? undefined}
              metalness={0.7}
              roughness={0.38}
            />
          </instancedMesh>

          {/* Recessed Dark Glass Curtain-Wall Spandrel Between Louver Tiers */}
          <instancedMesh
            ref={curtainWallSpandrelRef}
            args={[undefined, undefined, g.structuralBayCount]}
          >
            <boxGeometry args={[0.28, 7.6, 17.0]} />
            <meshStandardMaterial color="#0f2336" metalness={0.55} roughness={0.14} />
          </instancedMesh>

          {/* Vertical Facade Structural Fins + Mid-Height Spandrel Ring Beam */}
          <instancedMesh
            ref={verticalMullionFinRef}
            args={[undefined, undefined, g.structuralBayCount]}
            castShadow
          >
            <boxGeometry args={[2.4, 30.5, 0.55]} />
            <meshStandardMaterial
              color="#94a3b8"
              bumpMap={textures.brushedSteelBumpTexture ?? undefined}
              bumpScale={0.02}
              metalness={0.74}
              roughness={0.3}
            />
          </instancedMesh>
          <mesh geometry={facadeSpandrelRingGeom} castShadow>
            <meshStandardMaterial
              color="#94a3b8"
              bumpMap={textures.brushedSteelBumpTexture ?? undefined}
              bumpScale={0.02}
              metalness={0.75}
              roughness={0.3}
            />
          </mesh>

          {/* 24 Vertical Roof Drainage Downspouts */}
          <instancedMesh
            ref={downspoutRef}
            args={[undefined, undefined, g.structuralBayCount / 2]}
          >
            <cylinderGeometry args={[0.22, 0.22, 1, 8]} />
            <meshStandardMaterial color="#475569" metalness={0.78} roughness={0.28} />
          </instancedMesh>

          {/* 4 Cardinal Architectural Portal Entrance Canopies */}
          {entranceCanopies.map((canopy) => (
            <group
              key={canopy.label}
              name={canopy.label}
              position={[...canopy.pos]}
              rotation={[0, canopy.rotY, 0]}
            >
              <mesh castShadow receiveShadow>
                <boxGeometry args={[46, 0.9, 14]} />
                <meshStandardMaterial color="#e2e8f0" metalness={0.65} roughness={0.28} />
              </mesh>
              <mesh position={[0, -0.55, 0]}>
                <boxGeometry args={[44, 0.2, 12.6]} />
                <meshStandardMaterial
                  color="#0f172a"
                  emissive="#fbbf24"
                  emissiveIntensity={lightingMode === 'daylight' ? 0.15 : 0.72}
                />
              </mesh>
            </group>
          ))}
        </group>
      )}

      {/* Walter P Moore Cantilevered PTFE Membrane Canopy & Integrated LED Halo */}
      {showRoof && (
        <group>
          {/* Scalloped Anticlastic Translucent PTFE Membrane */}
          <mesh
            geometry={ptfeGeometry}
            castShadow
            receiveShadow
            onClick={(e) => {
              e.stopPropagation();
              onSelectZone('ptfe_canopy');
            }}
          >
            <meshPhysicalMaterial
              map={textures.ptfeMembraneTexture ?? undefined}
              color="#f8fafc"
              roughness={0.38}
              metalness={0.04}
              transparent
              opacity={0.94}
              clearcoat={0.22}
              clearcoatRoughness={0.35}
              sheen={0.35}
              sheenColor="#fff8ed"
              emissive={roofHighlighted ? '#10b981' : '#fff8ed'}
              emissiveIntensity={
                roofHighlighted ? 0.35 : lightCfg.membraneEmissiveIntensity
              }
              side={THREE.DoubleSide}
            />
          </mesh>

          {/* Double-Chord Outer Compression Rings & Siphonic Drainage Gutter */}
          <mesh geometry={outerTopRingGeom} castShadow>
            <meshStandardMaterial
              color="#cbd5e1"
              bumpMap={textures.brushedSteelBumpTexture ?? undefined}
              bumpScale={0.02}
              metalness={0.82}
              roughness={0.26}
            />
          </mesh>
          <mesh geometry={outerBottomRingGeom} castShadow>
            <meshStandardMaterial
              color="#94a3b8"
              bumpMap={textures.brushedSteelBumpTexture ?? undefined}
              bumpScale={0.02}
              metalness={0.82}
              roughness={0.28}
            />
          </mesh>
          <mesh geometry={siphonicGutterRingGeom}>
            <meshStandardMaterial color="#475569" metalness={0.76} roughness={0.32} />
          </mesh>

          {/* Underside Circumferential Structural Purlins (Visible in Spectator View) */}
          <mesh geometry={midPurlinRingGeom1}>
            <meshStandardMaterial color="#94a3b8" metalness={0.82} roughness={0.28} />
          </mesh>
          <mesh geometry={midPurlinRingGeom2}>
            <meshStandardMaterial color="#94a3b8" metalness={0.82} roughness={0.28} />
          </mesh>

          {/* Inner Tension Ring + Integrated Catwalk Structural Halo */}
          <mesh geometry={innerTensionRingGeom} castShadow>
            <meshStandardMaterial
              color="#e2e8f0"
              bumpMap={textures.brushedSteelBumpTexture ?? undefined}
              bumpScale={0.02}
              metalness={0.84}
              roughness={0.24}
            />
          </mesh>
          <mesh
            geometry={catwalkHaloGeom}
            onClick={(e) => {
              e.stopPropagation();
              onSelectZone('led_ring');
            }}
          >
            <meshStandardMaterial
              color="#1e293b"
              metalness={0.72}
              roughness={0.32}
              emissive={ledHighlighted ? '#34d399' : '#e0f2fe'}
              emissiveIntensity={ledHighlighted ? 0.9 : lightCfg.floodlightIntensity * 0.28}
            />
          </mesh>

          {/* 48 Radial Upper Truss Chords + Lower Underside Chords + Diagonal Web Struts + Clamp Battens */}
          <instancedMesh
            ref={radialTrussRef}
            args={[undefined, undefined, g.structuralBayCount]}
            castShadow
          >
            <cylinderGeometry args={[0.42, 0.58, 1, 8]} />
            <meshStandardMaterial
              color="#94a3b8"
              bumpMap={textures.brushedSteelBumpTexture ?? undefined}
              bumpScale={0.02}
              metalness={0.8}
              roughness={0.26}
            />
          </instancedMesh>
          <instancedMesh
            ref={underChordStrutRef}
            args={[undefined, undefined, g.structuralBayCount]}
          >
            <cylinderGeometry args={[0.28, 0.36, 1, 8]} />
            <meshStandardMaterial
              color="#64748b"
              bumpMap={textures.brushedSteelBumpTexture ?? undefined}
              bumpScale={0.02}
              metalness={0.82}
              roughness={0.28}
            />
          </instancedMesh>
          <instancedMesh
            ref={trussWebTieRef}
            args={[undefined, undefined, g.structuralBayCount]}
          >
            <cylinderGeometry args={[0.16, 0.16, 1, 6]} />
            <meshStandardMaterial color="#94a3b8" metalness={0.84} roughness={0.25} />
          </instancedMesh>
          <instancedMesh
            ref={ptfeBattenRef}
            args={[undefined, undefined, g.structuralBayCount]}
          >
            <boxGeometry args={[0.38, 1, 0.18]} />
            <meshStandardMaterial color="#e2e8f0" metalness={0.78} roughness={0.26} />
          </instancedMesh>

          {/* LOD 1 Truss Steel Gusset Connection Plates */}
          {lodTier === 1 && (
            <instancedMesh
              ref={gussetPlateRef}
              args={[undefined, undefined, g.structuralBayCount * 2]}
            >
              <boxGeometry args={[0.42, 1.9, 1.35]} />
              <meshStandardMaterial color="#334155" metalness={0.86} roughness={0.22} />
            </instancedMesh>
          )}

          {/* 48 Valley Tension Cables */}
          <instancedMesh
            ref={valleyCableRef}
            args={[undefined, undefined, g.structuralBayCount]}
          >
            <cylinderGeometry args={[0.15, 0.15, 1, 6]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.86} roughness={0.2} />
          </instancedMesh>

          {/* 48 Anodized Luminaire Mount Hoods & Inner-Ring LED Arrays */}
          <instancedMesh
            ref={ledHoodRef}
            args={[undefined, undefined, g.structuralBayCount]}
            onClick={(e) => {
              e.stopPropagation();
              onSelectZone('led_ring');
            }}
          >
            <boxGeometry args={[5.1, 1.85, 1.4]} />
            <meshStandardMaterial color="#0f172a" metalness={0.78} roughness={0.32} />
          </instancedMesh>
          <instancedMesh
            ref={ledPodRef}
            args={[undefined, undefined, g.structuralBayCount]}
            onClick={(e) => {
              e.stopPropagation();
              onSelectZone('led_ring');
            }}
          >
            <boxGeometry args={[4.4, 1.35, 0.65]} />
            <meshStandardMaterial
              color="#ffffff"
              emissive={ledHighlighted ? '#34d399' : '#f0f9ff'}
              emissiveIntensity={Math.max(0.7, lightCfg.floodlightIntensity * 1.5)}
              roughness={0.18}
            />
          </instancedMesh>

          {/* LOD 1 Recessed Floodlight Projector Optical Lenses */}
          {lodTier === 1 && (
            <instancedMesh
              ref={ledOpticLensRef}
              args={[undefined, undefined, g.structuralBayCount * 6]}
            >
              <boxGeometry args={[0.42, 0.86, 0.25]} />
              <meshStandardMaterial
                color="#e0f2fe"
                emissive="#bae6fd"
                emissiveIntensity={Math.max(0.95, lightCfg.floodlightIntensity * 1.8)}
                roughness={0.12}
              />
            </instancedMesh>
          )}
        </group>
      )}
    </group>
  );
}

export const RoofAndFacade = memo(RoofAndFacadeComponent);
