import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import {
  LIGHTING_PRESET_CONFIG,
  NMS_ARCHITECTURAL_SPEC,
  type NmsArchitecturalZoneId,
  type NmsLightingPresetId,
} from '../nmsArchitectData';
import type { NmsProceduralTextureSet } from '../utils/proceduralTextures';

interface RoofAndFacadeProps {
  showFacade: boolean;
  showRoof: boolean;
  lightingMode: NmsLightingPresetId;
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
  const radialRings = 14;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let a = 0; a <= angularSegs; a++) {
    const bayPhase = ((a % subPerBay) / subPerBay) * Math.PI * 2;
    // Scalloped ridge-valley displacement: peaks along radial ribs (phase=0), dips smoothly in bay midspan
    const valleyDip = Math.sin(bayPhase * 0.5);
    const theta = (a / angularSegs) * Math.PI * 2;
    const cos = Math.cos(theta);
    const sin = Math.sin(theta);

    for (let r = 0; r <= radialRings; r++) {
      const rt = r / radialRings; // 0 = outer compression ring, 1 = inner tension ring
      const rx = outerRadiusX + (innerRadiusX - outerRadiusX) * rt;
      // Scalloped inner edge scallop inset subtly pulls inward between cables like real tension fabric
      const edgeScallop = rt > 0.7 ? Math.pow((rt - 0.7) / 0.3, 1.4) * valleyDip * 2.2 : 0;
      const effectiveRx = rx + edgeScallop;
      // Arch profile + mid-bay anticlastic tension dip
      const archCurve = Math.sin(rt * Math.PI) * 2.4;
      const baseHeight = outerY + (innerY - outerY) * rt + archCurve;
      const saddleDipY = valleyDip * (1.55 * Math.sin(rt * Math.PI) + 0.65);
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
 * Renders the Narendra Modi Stadium exterior Y-column colonnade, facade louvers,
 * radial cantilever steel trusses, 48-bay translucent PTFE membrane canopy,
 * and inner tension-ring LED lighting halo (authentic zero-mast floodlights).
 */
export function RoofAndFacade({
  showFacade,
  showRoof,
  lightingMode,
  textures,
  selectedZoneId,
  onSelectZone,
}: RoofAndFacadeProps) {
  const g = NMS_ARCHITECTURAL_SPEC.geometry;
  const lightCfg = LIGHTING_PRESET_CONFIG[lightingMode];

  const yStemRef = useRef<THREE.InstancedMesh | null>(null);
  const yArmLeftRef = useRef<THREE.InstancedMesh | null>(null);
  const yArmRightRef = useRef<THREE.InstancedMesh | null>(null);
  const louverPanelRef = useRef<THREE.InstancedMesh | null>(null);
  const radialTrussRef = useRef<THREE.InstancedMesh | null>(null);
  const ledPodRef = useRef<THREE.InstancedMesh | null>(null);
  const valleyCableRef = useRef<THREE.InstancedMesh | null>(null);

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

  const outerRingGeom = useMemo(
    () =>
      buildEllipticalRingTube({
        radiusX: g.roofOuterRadiusX,
        aspectZ: g.bowlAspectZ,
        y: g.roofOuterEdgeY,
        tubeRadius: 0.95,
      }),
    [g],
  );

  const innerTensionRingGeom = useMemo(
    () =>
      buildEllipticalRingTube({
        radiusX: g.roofInnerRadiusX,
        aspectZ: g.bowlAspectZ,
        y: g.roofInnerRingY,
        tubeRadius: 0.85,
      }),
    [g],
  );

  const catwalkHaloGeom = useMemo(
    () =>
      buildEllipticalRingTube({
        radiusX: g.roofInnerRadiusX + 1.2,
        aspectZ: g.bowlAspectZ,
        y: g.roofInnerRingY - 1.15,
        tubeRadius: 0.48,
      }),
    [g],
  );

  useEffect(() => {
    return () => {
      ptfeGeometry.dispose();
      outerRingGeom.dispose();
      innerTensionRingGeom.dispose();
      catwalkHaloGeom.dispose();
    };
  }, [ptfeGeometry, outerRingGeom, innerTensionRingGeom, catwalkHaloGeom]);

  // Populate 48 perimeter Y-Columns (stem + left Y-arm + right Y-arm) & facade mullions
  useEffect(() => {
    const bays = g.structuralBayCount;
    const dummy = new THREE.Object3D();

    const orientSegment = (
      start: THREE.Vector3,
      end: THREE.Vector3,
      thicknessX = 1,
      thicknessZ = 1,
    ) => {
      const mid = start.clone().add(end).multiplyScalar(0.5);
      const dir = end.clone().sub(start);
      const len = dir.length();
      dummy.position.copy(mid);
      dummy.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
      dummy.scale.set(thicknessX, len, thicknessZ);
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
        g.podiumDeckY + 15.5,
        Math.sin(theta) * (g.yColumnBaseRadiusX + 1.0) * g.bowlAspectZ,
      );
      const topLeft = new THREE.Vector3(
        Math.cos(thetaPrev) * g.roofOuterRadiusX,
        g.roofOuterEdgeY,
        Math.sin(thetaPrev) * g.roofOuterRadiusX * g.bowlAspectZ,
      );
      const topRight = new THREE.Vector3(
        Math.cos(thetaNext) * g.roofOuterRadiusX,
        g.roofOuterEdgeY,
        Math.sin(thetaNext) * g.roofOuterRadiusX * g.bowlAspectZ,
      );

      if (yStemRef.current) {
        orientSegment(basePt, forkPt);
        yStemRef.current.setMatrixAt(i, dummy.matrix);
      }
      if (yArmLeftRef.current) {
        orientSegment(forkPt, topLeft);
        yArmLeftRef.current.setMatrixAt(i, dummy.matrix);
      }
      if (yArmRightRef.current) {
        orientSegment(forkPt, topRight);
        yArmRightRef.current.setMatrixAt(i, dummy.matrix);
      }

      if (louverPanelRef.current) {
        const lTheta = ((i + 0.5) / bays) * Math.PI * 2;
        const rMid = g.upperBowlOuterRadiusX + 1.6;
        dummy.position.set(
          Math.cos(lTheta) * rMid,
          g.podiumDeckY + 18,
          Math.sin(lTheta) * rMid * g.bowlAspectZ,
        );
        dummy.rotation.set(0, -lTheta, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        louverPanelRef.current.setMatrixAt(i, dummy.matrix);
      }
    }

    if (yStemRef.current) yStemRef.current.instanceMatrix.needsUpdate = true;
    if (yArmLeftRef.current) yArmLeftRef.current.instanceMatrix.needsUpdate = true;
    if (yArmRightRef.current) yArmRightRef.current.instanceMatrix.needsUpdate = true;
    if (louverPanelRef.current) louverPanelRef.current.instanceMatrix.needsUpdate = true;
  }, [g, showFacade]);

  // Populate 48 Radial Roof Trusses + Valley Cables + Inner Tension Ring LED Floodlight Pods
  useEffect(() => {
    const bays = g.structuralBayCount;
    const dummy = new THREE.Object3D();

    for (let i = 0; i < bays; i++) {
      const theta = (i / bays) * Math.PI * 2;
      const cos = Math.cos(theta);
      const sin = Math.sin(theta);

      if (radialTrussRef.current) {
        const pOut = new THREE.Vector3(cos * g.roofOuterRadiusX, g.roofOuterEdgeY, sin * g.roofOuterRadiusX * g.bowlAspectZ);
        const pIn = new THREE.Vector3(cos * g.roofInnerRadiusX, g.roofInnerRingY, sin * g.roofInnerRadiusX * g.bowlAspectZ);
        const mid = pOut.clone().add(pIn).multiplyScalar(0.5);
        const dir = pIn.clone().sub(pOut);
        const len = dir.length();
        dummy.position.copy(mid);
        dummy.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
        dummy.scale.set(1, len, 1);
        dummy.updateMatrix();
        radialTrussRef.current.setMatrixAt(i, dummy.matrix);
      }

      if (valleyCableRef.current) {
        const vTheta = ((i + 0.5) / bays) * Math.PI * 2;
        const pOut = new THREE.Vector3(
          Math.cos(vTheta) * g.roofOuterRadiusX,
          g.roofOuterEdgeY - 0.8,
          Math.sin(vTheta) * g.roofOuterRadiusX * g.bowlAspectZ,
        );
        const pIn = new THREE.Vector3(
          Math.cos(vTheta) * (g.roofInnerRadiusX + 1.8),
          g.roofInnerRingY - 1.2,
          Math.sin(vTheta) * (g.roofInnerRadiusX + 1.8) * g.bowlAspectZ,
        );
        const mid = pOut.clone().add(pIn).multiplyScalar(0.5);
        const dir = pIn.clone().sub(pOut);
        const len = dir.length();
        dummy.position.copy(mid);
        dummy.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
        dummy.scale.set(1, len, 1);
        dummy.updateMatrix();
        valleyCableRef.current.setMatrixAt(i, dummy.matrix);
      }

      if (ledPodRef.current) {
        const podRx = g.roofInnerRadiusX + 1.1;
        const px = cos * podRx;
        const pz = sin * podRx * g.bowlAspectZ;
        dummy.position.set(px, g.roofInnerRingY - 1.45, pz);
        dummy.lookAt(0, 1.5, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        ledPodRef.current.setMatrixAt(i, dummy.matrix);
      }
    }

    if (radialTrussRef.current) radialTrussRef.current.instanceMatrix.needsUpdate = true;
    if (valleyCableRef.current) valleyCableRef.current.instanceMatrix.needsUpdate = true;
    if (ledPodRef.current) ledPodRef.current.instanceMatrix.needsUpdate = true;
  }, [g, showRoof]);

  const yColHighlighted = selectedZoneId === 'y_columns';
  const roofHighlighted = selectedZoneId === 'ptfe_canopy';
  const ledHighlighted = selectedZoneId === 'led_ring';

  return (
    <group name="NMS_Roof_And_Facade">
      {/* Perimeter Y-Column Colonnade & Exterior Louver Envelope */}
      {showFacade && (
        <group
          onClick={(e) => {
            e.stopPropagation();
            onSelectZone('y_columns');
          }}
        >
          {/* Main Y-Column Lower Trunks */}
          <instancedMesh
            ref={yStemRef}
            args={[undefined, undefined, g.structuralBayCount]}
            castShadow
            receiveShadow
          >
            <cylinderGeometry args={[0.92, 1.18, 1, 12]} />
            <meshStandardMaterial
              color="#dce3ec"
              metalness={0.55}
              roughness={0.34}
              emissive={yColHighlighted ? '#10b981' : '#000000'}
              emissiveIntensity={yColHighlighted ? 0.35 : 0}
            />
          </instancedMesh>

          {/* Left Y-Column Bifurcated Compression Arms */}
          <instancedMesh
            ref={yArmLeftRef}
            args={[undefined, undefined, g.structuralBayCount]}
            castShadow
          >
            <cylinderGeometry args={[0.68, 0.85, 1, 10]} />
            <meshStandardMaterial
              color="#e2e8f0"
              metalness={0.58}
              roughness={0.32}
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
            <cylinderGeometry args={[0.68, 0.85, 1, 10]} />
            <meshStandardMaterial
              color="#e2e8f0"
              metalness={0.58}
              roughness={0.32}
              emissive={yColHighlighted ? '#10b981' : '#000000'}
              emissiveIntensity={yColHighlighted ? 0.35 : 0}
            />
          </instancedMesh>

          {/* Exterior Perforated Architectural Facade Fins */}
          <instancedMesh
            ref={louverPanelRef}
            args={[undefined, undefined, g.structuralBayCount]}
            castShadow
            receiveShadow
          >
            <boxGeometry args={[0.45, 29.5, 13.5]} />
            <meshStandardMaterial
              color="#334155"
              metalness={0.62}
              roughness={0.44}
            />
          </instancedMesh>
        </group>
      )}

      {/* Walter P Moore Cantilevered PTFE Membrane Canopy & Integrated LED Lighting Ring */}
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
              transmission={0.22}
              thickness={0.8}
              emissive={roofHighlighted ? '#10b981' : '#fff8ed'}
              emissiveIntensity={
                roofHighlighted ? 0.35 : lightCfg.membraneEmissiveIntensity
              }
              side={THREE.DoubleSide}
            />
          </mesh>

          {/* Outer Steel Compression Ring */}
          <mesh geometry={outerRingGeom} castShadow>
            <meshStandardMaterial color="#cbd5e1" metalness={0.78} roughness={0.28} />
          </mesh>

          {/* Inner Tension Ring + Integrated Catwalk Structural Halo */}
          <mesh geometry={innerTensionRingGeom} castShadow>
            <meshStandardMaterial color="#e2e8f0" metalness={0.82} roughness={0.25} />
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
              metalness={0.7}
              roughness={0.32}
              emissive={ledHighlighted ? '#34d399' : '#e0f2fe'}
              emissiveIntensity={ledHighlighted ? 0.9 : lightCfg.floodlightIntensity * 0.25}
            />
          </mesh>

          {/* 48 Radial Primary Truss Ribs */}
          <instancedMesh
            ref={radialTrussRef}
            args={[undefined, undefined, g.structuralBayCount]}
            castShadow
          >
            <cylinderGeometry args={[0.42, 0.56, 1, 8]} />
            <meshStandardMaterial color="#94a3b8" metalness={0.78} roughness={0.28} />
          </instancedMesh>

          {/* 48 Valley Tension Cables */}
          <instancedMesh
            ref={valleyCableRef}
            args={[undefined, undefined, g.structuralBayCount]}
          >
            <cylinderGeometry args={[0.14, 0.14, 1, 6]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.85} roughness={0.2} />
          </instancedMesh>

          {/* 48 Embedded Canopy Inner-Ring LED Floodlight Luminaires (No Floodlight Masts) */}
          <instancedMesh
            ref={ledPodRef}
            args={[undefined, undefined, g.structuralBayCount]}
            onClick={(e) => {
              e.stopPropagation();
              onSelectZone('led_ring');
            }}
          >
            <boxGeometry args={[4.4, 1.35, 1.1]} />
            <meshStandardMaterial
              color="#ffffff"
              emissive={ledHighlighted ? '#34d399' : '#f0f9ff'}
              emissiveIntensity={Math.max(0.65, lightCfg.floodlightIntensity * 1.45)}
              roughness={0.18}
            />
          </instancedMesh>
        </group>
      )}
    </group>
  );
}
